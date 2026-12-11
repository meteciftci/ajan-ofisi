// Üç aracın kanca dosyaları, olay -> durum eşlemesi ve onay cevabı biçimi.
const { mkdirSync, writeFileSync } = require('node:fs');
const path = require('node:path');

// Karttan cevap beklenen süre; kanca zaman aşımı bundan biraz uzun.
const WAIT_SECONDS = 600;

const quote = (s) => `'${s.replaceAll("'", "'\\''")}'`;
const command = (script, event) => ({ type: 'command', command: `sh ${quote(script)} ${event}`, timeout: WAIT_SECONDS + 10 });
const grouped = (script, events) =>
  Object.fromEntries(events.map((e) => [e, [{ matcher: '', hooks: [command(script, e)] }]]));

const CLAUDE_EVENTS = ['SessionStart', 'UserPromptSubmit', 'PreToolUse', 'PermissionRequest', 'PostToolUse', 'SubagentStart', 'SubagentStop', 'Stop', 'SessionEnd'];
const CODEX_EVENTS = ['SessionStart', 'UserPromptSubmit', 'PreToolUse', 'PermissionRequest', 'PostToolUse', 'SubagentStart', 'SubagentStop', 'Stop'];

// Hiçbir genel ayar dosyasına dokunmaz: Claude'a --settings, diğerlerine deneme klasörü.
function writeHookFiles(dir, script) {
  const write = (file, value) => {
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify(value, null, 2));
  };
  const claude = path.join(dir, '.meowdesk', 'claude-settings.json');
  write(claude, { hooks: grouped(script, CLAUDE_EVENTS) });
  write(path.join(dir, '.codex', 'hooks.json'), { hooks: grouped(script, CODEX_EVENTS) });
  write(path.join(dir, '.agents', 'hooks.json'), {
    meowdesk: {
      // agy: araç olayları gruplu, diğerleri düz liste.
      ...grouped(script, ['PreToolUse', 'PostToolUse']),
      ...Object.fromEntries(['SessionStart', 'PreInvocation', 'Stop'].map((e) => [e, [command(script, e)]])),
    },
  });
  return { claude };
}

const STATUS = {
  SessionStart: 'hazır',
  UserPromptSubmit: 'çalışıyor',
  PreInvocation: 'çalışıyor',
  PreToolUse: 'çalışıyor',
  PostToolUse: 'çalışıyor',
  PermissionRequest: 'onay bekliyor',
  Stop: 'bitti',
  SessionEnd: 'kapandı',
};

// agy'de izin isteği olayı yok: kart açıksa bu araçlar PreToolUse'da bekletilir.
const AGY_GATED = new Set(['run_command', 'write_to_file', 'replace_file_content', 'multi_replace_file_content']);

function describe(agent, event, payload = {}) {
  const tool = agent === 'agy' ? payload.toolCall?.name : payload.tool_name;
  const input = (agent === 'agy' ? payload.toolCall?.args : payload.tool_input) ?? {};
  const detail = String(input.command ?? input.CommandLine ?? input.file_path ?? input.TargetFile ?? input.description ?? '');
  return { tool: tool ?? '', detail: detail.slice(0, 500), status: STATUS[event] };
}

const needsAnswer = (agent, event, tool, gateAgy) =>
  agent === 'agy' ? gateAgy && event === 'PreToolUse' && AGY_GATED.has(tool) : event === 'PermissionRequest';

// Boş metin = "karar verme"; araç kendi terminal sorusunu sorar.
function reply(agent, event, decision) {
  if (agent === 'agy') {
    if (event === 'PreToolUse') {
      if (!decision) return '';
      return JSON.stringify(decision === 'allow' ? { decision: 'allow' } : { decision: 'deny', reason: 'Karttan reddedildi.' });
    }
    return event === 'Stop' ? '{"decision":""}' : '{}';
  }
  if (event !== 'PermissionRequest' || !decision) return '';
  return JSON.stringify({
    hookSpecificOutput: {
      hookEventName: 'PermissionRequest',
      decision: decision === 'allow' ? { behavior: 'allow' } : { behavior: 'deny', message: 'Karttan reddedildi.' },
    },
  });
}

module.exports = { WAIT_SECONDS, writeHookFiles, describe, needsAnswer, reply };
