// Teknik deneme: faturalama kaynağı, onay isteği, alt ajan takibi, resume.
// Geçici bir klasörde çalışır; yalnız o klasöre dosya yazılmasına izin verir.
import { query } from '@anthropic-ai/claude-agent-sdk';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const sandbox = realpathSync(mkdtempSync(path.join(tmpdir(), 'ajan-ofisi-')));
const claude = execFileSync('which', ['claude'], { encoding: 'utf8' }).trim();
// Masaüstü uygulamasından miras kalan kimlik değişkenleri kullanılmasın.
const env = { HOME: process.env.HOME, PATH: process.env.PATH, USER: process.env.USER };

const seen = { apiKeySource: null, approvals: [], hooks: [], fromSubagent: 0, tasks: [], costUsd: 0 };
const log = (...a) => console.log(...a);

async function canUseTool(toolName, input, options) {
  const target = input.file_path ? path.resolve(sandbox, input.file_path) : null;
  const allow = toolName === 'Agent' || (toolName === 'Write' && target?.startsWith(sandbox + path.sep));
  seen.approvals.push({ toolName, allow, agentID: options.agentID ?? null });
  log(`[onay] ${toolName} -> ${allow ? 'izin' : 'ret'}${options.agentID ? ' (alt ajan)' : ''}`);
  return allow
    ? { behavior: 'allow', updatedInput: input }
    : { behavior: 'deny', message: 'Bu denemede izin yok.' };
}

const hook = async (event) => {
  seen.hooks.push(event.hook_event_name);
  log(`[hook] ${event.hook_event_name} ${event.agent_type ?? ''}`);
  return {};
};

const base = {
  cwd: sandbox,
  env,
  pathToClaudeCodeExecutable: claude,
  model: 'haiku',
  settingSources: [],
  maxTurns: 8,
  canUseTool,
  hooks: { SubagentStart: [{ hooks: [hook] }], SubagentStop: [{ hooks: [hook] }] },
  agents: {
    yazici: {
      description: 'Verilen metni dosyaya yazar.',
      prompt: 'Yalnız istenen dosyayı Write aracıyla yaz ve bitir.',
      tools: ['Write'],
      model: 'haiku',
      background: false,
    },
  },
};

async function run(prompt, extra = {}) {
  let sessionId = null;
  let text = '';
  for await (const m of query({ prompt, options: { ...base, ...extra } })) {
    if (m.type === 'system' && m.subtype === 'init') {
      sessionId = m.session_id;
      seen.apiKeySource = m.apiKeySource;
    }
    if (m.type === 'system' && m.subtype?.startsWith('task_')) seen.tasks.push(m.subtype);
    if (m.parent_tool_use_id) seen.fromSubagent += 1;
    if (m.type === 'result') {
      text = m.result ?? m.subtype;
      seen.costUsd += m.total_cost_usd ?? 0;
    }
  }
  return { sessionId, text };
}

const first = await run(
  'Parolamız "mavi fener". Sonra yazici alt ajanına deneme.txt dosyasına "merhaba" yazdır.',
);
const second = await run('Parolamız neydi? Yalnız parolayı yaz.', { resume: first.sessionId });

log('\n=== SONUÇ ===');
log('kimlik kaynağı (apiKeySource):', seen.apiKeySource);
log('onay istekleri:', JSON.stringify(seen.approvals));
log('alt ajan hookları:', seen.hooks.join(', ') || 'yok');
log('alt ajandan gelen mesaj:', seen.fromSubagent, '| görev olayları:', seen.tasks.join(', ') || 'yok');
log('dosya yazıldı mı:', existsSync(path.join(sandbox, 'deneme.txt')));
log('resume cevabı:', second.text);
log('tahmini maliyet (USD):', seen.costUsd.toFixed(4));
log('geçici klasör:', sandbox);
