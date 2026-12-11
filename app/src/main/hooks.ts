// Üç aracın oturuma özel kanca ayarı, olay -> durum eşlemesi ve onay cevabı biçimi.
// Kullanıcının projelerine ve genel ayar dosyalarına hiçbir şey yazılmaz.
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { AgentKind, Decision, Status } from '../shared/types.ts';

export const WAIT_SECONDS = 600;
const TIMEOUT = WAIT_SECONDS + 10;

const CLAUDE_EVENTS = ['SessionStart', 'UserPromptSubmit', 'PreToolUse', 'PermissionRequest', 'PostToolUse', 'Stop'];
const CODEX_EVENTS = ['SessionStart', 'UserPromptSubmit', 'PreToolUse', 'PermissionRequest', 'PostToolUse', 'Stop'];

const quote = (s: string) => `'${s.replaceAll("'", "'\\''")}'`;
const commandLine = (script: string, event: string) => `sh ${quote(script)} ${event}`;
const handler = (script: string, event: string) => ({ type: 'command', command: commandLine(script, event), timeout: TIMEOUT });
const grouped = (script: string, events: string[]) =>
  Object.fromEntries(events.map((e) => [e, [{ matcher: '', hooks: [handler(script, e)] }]]));

// Uygulamanın veri klasörüne yazar ve her aracın komut satırı eklerini döner.
// Yol sabit kalmalı: Codex kancaya verilen güveni komut metnine göre saklar.
export function prepareHooks(dir: string, source: string): Record<AgentKind, string[]> {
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

  return { claude: ['--settings', claude], codex, agy: ['--add-dir', dir], shell: [] };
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
