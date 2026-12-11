// Üç aracın oturuma özel kanca ayarı, olay -> durum eşlemesi ve onay cevabı biçimi.
// Kullanıcının projelerine ve genel ayar dosyalarına hiçbir şey yazılmaz.
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { AgentKind, Decision, Entry, Session, Status } from '../shared/types.ts';

export const WAIT_SECONDS = 600;
const TIMEOUT = WAIT_SECONDS + 10;

const CLAUDE_EVENTS = ['SessionStart', 'UserPromptSubmit', 'PreToolUse', 'PermissionRequest', 'PostToolUse', 'SubagentStart', 'SubagentStop', 'Stop'];
const CODEX_EVENTS = CLAUDE_EVENTS;

const quote = (s: string) => `'${s.replaceAll("'", "'\\''")}'`;
const commandLine = (script: string, event: string) => `sh ${quote(script)} ${event}`;
const handler = (script: string, event: string) => ({ type: 'command', command: commandLine(script, event), timeout: TIMEOUT });
const grouped = (script: string, events: string[]) =>
  Object.fromEntries(events.map((e) => [e, [{ matcher: '', hooks: [handler(script, e)] }]]));

// Uygulamanın veri klasörüne yazar ve her aracın komut satırı eklerini döner.
// Yol sabit kalmalı: Codex kancaya verilen güveni komut metnine göre saklar.
export function prepareHooks(dir: string, source: string): Record<'claude' | 'codex' | 'agy', string[]> {
  mkdirSync(path.join(dir, '.agents'), { recursive: true });
  const script = path.join(dir, 'hook.sh');
  copyFileSync(source, script);

  const claude = path.join(dir, 'claude-settings.json');
  writeFileSync(claude, JSON.stringify({ hooks: grouped(script, CLAUDE_EVENTS) }, null, 2));

  // agy: araç olayları gruplu, diğerleri düz liste. Klasör --add-dir ile verilir.
  writeFileSync(
    path.join(dir, '.agents', 'hooks.json'),
    JSON.stringify(
      {
        meowdesk: {
          ...grouped(script, ['PreToolUse', 'PostToolUse']),
          ...Object.fromEntries(['SessionStart', 'PreInvocation', 'Stop'].map((e) => [e, [handler(script, e)]])),
        },
      },
      null,
      2,
    ),
  );

  // JSON metni TOML temel metni olarak da geçerlidir.
  const codex = CODEX_EVENTS.flatMap((e) => [
    '-c',
    `hooks.${e}=[{matcher="",hooks=[{type="command",command=${JSON.stringify(commandLine(script, e))},timeout=${TIMEOUT}}]}]`,
  ]);

  return { claude: ['--settings', claude], codex, agy: ['--add-dir', dir] };
}

const STATUS: Record<string, Status> = {
  SessionStart: 'ready',
  UserPromptSubmit: 'working',
  PreInvocation: 'working',
  PreToolUse: 'working',
  PostToolUse: 'working',
  PermissionRequest: 'waiting',
  Stop: 'done',
};

// agy'de izin isteği olayı yok: ayar açıksa bu araçlar PreToolUse'da bekletilir.
const AGY_GATED = new Set(['run_command', 'write_to_file', 'replace_file_content', 'multi_replace_file_content']);

export function describe(kind: AgentKind, event: string, payload: any = {}) {
  const tool: string = (kind === 'agy' ? payload.toolCall?.name : payload.tool_name) ?? '';
  const input = (kind === 'agy' ? payload.toolCall?.args : payload.tool_input) ?? {};
  const detail = String(input.command ?? input.CommandLine ?? input.file_path ?? input.TargetFile ?? input.description ?? '');
  return { tool, detail: detail.slice(0, 2000), status: STATUS[event] as Status | undefined };
}

export const needsAnswer = (kind: AgentKind, event: string, tool: string, gateAgy: boolean) =>
  kind === 'agy' ? gateAgy && event === 'PreToolUse' && AGY_GATED.has(tool) : event === 'PermissionRequest';

// Boş metin = "karar verme"; araç kendi terminal sorusunu sorar.
export function reply(kind: AgentKind, event: string, decision: Decision = null, reason = 'The user denied this on the Meowdesk approval card.') {
  if (kind === 'agy') {
    if (event !== 'PreToolUse') return event === 'Stop' ? '{"decision":""}' : '{}';
    if (!decision) return '';
    return JSON.stringify(decision === 'allow' ? { decision } : { decision, reason });
  }
  if (event !== 'PermissionRequest' || !decision) return '';
  return JSON.stringify({
    hookSpecificOutput: {
      hookEventName: 'PermissionRequest',
      decision: decision === 'allow' ? { behavior: 'allow' } : { behavior: 'deny', message: reason },
    },
  });
}

const clip = (text: unknown) => String(text ?? '').slice(0, 4000);

function note(session: Session, kind: Entry['kind'], text: unknown, at: number) {
  if (!String(text ?? '').trim()) return;
  session.timeline.push({ kind, text: clip(text), at });
  if (session.timeline.length > 60) session.timeline.shift();
}

// Bir kanca olayını oturumun durumuna ve akışına işler.
export function record(session: Session, event: string, payload: any = {}, wait = false, at = Date.now()) {
  const info = describe(session.kind, event, payload);
  const sub = session.subagents.find((a) => a.id === payload.agent_id);
  const line = `${info.tool} ${info.detail}`.trim().slice(0, 160);

  if (event === 'UserPromptSubmit') {
    session.subagents = [];
    note(session, 'prompt', payload.prompt, at);
  }
  if (event === 'PreInvocation' && payload.lastUserInput) {
    const last = session.timeline.findLast((e) => e.kind === 'prompt');
    if (last?.text !== clip(payload.lastUserInput)) note(session, 'prompt', payload.lastUserInput, at);
  }
  if (event === 'PreToolUse' && info.tool) {
    if (sub) {
      sub.tools++;
      sub.activity = line;
    } else {
      session.tools++;
      note(session, 'tool', line, at);
    }
    if (info.tool === 'TodoWrite' && Array.isArray(payload.tool_input?.todos)) {
      session.todos = payload.tool_input.todos.slice(0, 30).map((t: any) => ({ content: clip(t.content), status: String(t.status) }));
    }
  }
  if (event === 'SubagentStart' && payload.agent_id && !sub) {
    session.subagents.push({ id: String(payload.agent_id), type: String(payload.agent_type ?? ''), status: 'running', activity: '', tools: 0 });
    if (session.subagents.length > 6) session.subagents.shift();
  }
  if (event === 'SubagentStop' && sub) sub.status = 'completed';
  if (event === 'Stop') note(session, 'reply', payload.last_assistant_message, at);

  const status = wait ? 'waiting' : info.status;
  if (status) {
    if (status === 'working' && session.status !== 'working' && session.status !== 'waiting') session.since = at;
    session.status = status;
  }
  if (info.tool) session.activity = line;
  return info;
}
