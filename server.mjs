// Ajan Ofisi: yalnız bu bilgisayarda çalışan lead yönetim arayüzü.
import { createSdkMcpServer, getSessionMessages, listSessions, query, tool } from '@anthropic-ai/claude-agent-sdk';
import { execFile, spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { z } from 'zod';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = process.env.OFIS_ROOT ?? path.join(homedir(), 'Projects');
const PORT = Number(process.env.OFIS_PORT ?? 7420);
const DATA = path.join(HERE, 'data');
const TOKEN = randomBytes(24).toString('base64url');
// Kurulu claude yoksa (ya da Windows'ta yalnız .cmd ise) SDK'nın kendi programı kullanılır.
const CLAUDE = [...(process.env.PATH ?? process.env.Path ?? '').split(path.delimiter), path.join(homedir(), '.local', 'bin')]
  .filter(Boolean)
  .map((d) => path.join(d, process.platform === 'win32' ? 'claude.exe' : 'claude'))
  .find((file) => existsSync(file));
const MODELS = ['sonnet', 'opus', 'haiku'];

// Masaüstü uygulamasından miras kalan kimlik değişkenleri lead'e geçmesin.
const childEnv = Object.fromEntries(
  Object.entries(process.env).filter(
    ([k]) => k === 'CLAUDE_CONFIG_DIR' || !/^(CLAUDE|ANTHROPIC)/.test(k),
  ),
);

const LEAD_PROMPT = `Bu oturum Ajan Ofisi arayüzünden yönetiliyor ve sen lead ajansın; arayüzde sana "Müdür" deniyor.
Kullanıcı yalnız seninle konuşur. Küçük işleri kendin yap. Ayrı yürütülebilecek işleri
backend, frontend ya da test alt ajanlarına ver; gereksiz ajan açma, abonelik limiti sınırlı.
Birden çok adımlı işte tahta aracına adımları yaz ve durum değiştikçe listenin tamamını
yeniden gönder: kullanıcı ilerlemeyi ofisteki beyaz tahtadan izliyor.
Türkçe, kısa ve net cevap ver.`;

// Bilerek bypassPermissions yok.
const MODES = { default: 'Her işlemde sor', acceptEdits: 'Dosya düzenlemelerini onayla', auto: 'Otomatik' };

const ROLES = {
  backend: {
    description: 'Sunucu, veri modeli ve iş mantığı işleri.',
    prompt: 'Backend geliştiricisisin. Yalnız verilen işi yap, değişiklikleri ve doğrulamayı kısa raporla.',
    model: 'sonnet',
  },
  frontend: {
    description: 'Arayüz, stil ve istemci tarafı işleri.',
    prompt: 'Frontend geliştiricisisin. Mevcut tasarım düzenine uy, yaptığını kısa raporla.',
    model: 'sonnet',
  },
  test: {
    description: 'Test yazma, test çalıştırma ve hata ayıklama.',
    prompt: 'Test mühendisisin. Testleri yaz veya çalıştır; testleri gevşetmeden sonucu aynen raporla.',
    model: 'sonnet',
  },
};

// ---------- kalıcı durum ----------
mkdirSync(DATA, { recursive: true });
const leads = new Map(); // proje adı -> durum

// ---------- klasörler ----------
const FOLDERS = path.join(DATA, 'folders.json');
const HOME = realpathSync(homedir());

const added = () => {
  try {
    return JSON.parse(readFileSync(FOLDERS, 'utf8'));
  } catch {
    return [];
  }
};

// Varsayılan kökün alt klasörleri ve elle eklenenler; anahtar tam yoldur.
function projects() {
  const rooted = dirs(ROOT)
    .filter((n) => !n.startsWith('.'))
    .map((n) => path.join(ROOT, n));
  return [...new Set([...rooted, ...added().filter((d) => existsSync(d))])].sort((a, b) =>
    path.basename(a).localeCompare(path.basename(b), 'tr'),
  );
}

// Klasör gezgini yalnız ev klasörünün (ve varsayılan kökün) içini gösterir.
function allowed(dir) {
  const real = realpathSync(path.resolve(dir));
  const inside = (base) => real === base || real.startsWith(base + path.sep);
  if (!inside(HOME) && !(existsSync(ROOT) && inside(realpathSync(ROOT)))) throw new Error('Bu klasöre izin yok.');
  return real;
}

function browse(dir) {
  const real = allowed(dir || HOME);
  let parent = null;
  try {
    if (real !== HOME) parent = allowed(path.dirname(real));
  } catch {}
  return {
    path: real,
    parent,
    dirs: dirs(real)
      .filter((n) => !n.startsWith('.') && n !== 'node_modules')
      .sort((a, b) => a.localeCompare(b, 'tr')),
  };
}

// ---------- kayıt ----------
const dataFile = (dir) => path.join(DATA, `${createHash('sha1').update(dir).digest('hex').slice(0, 16)}.json`);

function lead(dir) {
  if (!leads.has(dir)) {
    // İlk sürüm kayıtları klasör adıyla tutuyordu.
    const legacy = path.dirname(dir) === ROOT ? path.join(DATA, `${path.basename(dir)}.json`) : null;
    let saved = {};
    for (const file of [dataFile(dir), legacy]) {
      try {
        saved = JSON.parse(readFileSync(file, 'utf8'));
        break;
      } catch {}
    }
    leads.set(dir, {
      dir,
      sessionId: saved.sessionId ?? null,
      log: saved.log ?? [],
      events: [],
      q: null,
      push: null,
      busy: false,
      startedAt: 0,
      model: saved.model ?? 'sonnet',
      mode: saved.mode ?? 'default',
      agents: new Map(),
      todos: [],
      approvals: new Map(),
      error: null,
    });
  }
  return leads.get(dir);
}

function save(s) {
  writeFileSync(
    dataFile(s.dir),
    JSON.stringify({ dir: s.dir, sessionId: s.sessionId, model: s.model, mode: s.mode, log: s.log.slice(-200) }),
    { mode: 0o600 },
  );
}

// ---------- yan kutular: oturumlar ve Git ----------
const run = promisify(execFile);
const panels = new Map();

async function gitInfo(dir) {
  const git = async (...args) =>
    (
      await run('git', ['-C', dir, '-c', 'core.fsmonitor=false', ...args], {
        env: { ...process.env, GIT_OPTIONAL_LOCKS: '0' },
        timeout: 4000,
      })
    ).stdout;
  try {
    const [head, ...files] = (await git('status', '--porcelain', '-b')).trimEnd().split('\n');
    const log = await git('log', '-5', '--pretty=%h%x09%s%x09%cr').catch(() => '');
    return {
      branch: head.replace(/^## (No commits yet on )?/, '').split('...')[0],
      count: files.length,
      files: files.slice(0, 8),
      commits: log.trim().split('\n').filter(Boolean).map((l) => l.split('\t')),
    };
  } catch {
    return null;
  }
}

async function sessionList(dir) {
  try {
    const list = await listSessions({ dir, limit: 15, includeWorktrees: false });
    return list.map((x) => ({ id: x.sessionId, title: (x.customTitle || x.summary || x.firstPrompt || 'adsız').slice(0, 90), at: x.lastModified }));
  } catch {
    return [];
  }
}

// Son bilinen değeri hemen döner, bayatladıysa arkada yeniler.
function panel(dir) {
  const p = panels.get(dir) ?? { sessions: [], git: null, at: 0 };
  panels.set(dir, p);
  if (Date.now() - p.at > 8000) {
    p.at = Date.now();
    Promise.all([sessionList(dir), gitInfo(dir)]).then(([sessions, git]) => {
      const differs = JSON.stringify([sessions, git]) !== JSON.stringify([p.sessions, p.git]);
      Object.assign(p, { sessions, git });
      if (differs) changed();
    });
  }
  return p;
}

async function history(dir, sessionId) {
  const log = [];
  for (const m of await getSessionMessages(sessionId, { dir })) {
    if (m.parent_tool_use_id) continue;
    const content = m.message?.content;
    const blocks = typeof content === 'string' ? [{ type: 'text', text: content }] : (content ?? []);
    for (const b of blocks) {
      if (b.type === 'text' && b.text.trim() && !b.text.startsWith('<'))
        log.push({ who: m.type === 'user' ? 'mete' : 'lead', text: b.text, at: log.length });
      if (b.type === 'tool_use') log.push({ who: 'tool', text: describeTool(b.name, b.input), at: log.length });
    }
  }
  return log.slice(-200);
}

function event(s, text) {
  s.events.push({ text, at: Date.now() });
  if (s.events.length > 100) s.events.shift();
}

function say(s, who, text) {
  s.log.push({ who, text, at: Date.now() });
  if (s.log.length > 300) s.log.splice(0, s.log.length - 300);
}

// ---------- lead oturumu ----------
function inputQueue() {
  const items = [];
  let wake = null;
  let closed = false;
  return {
    push(text) {
      items.push({ type: 'user', message: { role: 'user', content: text }, parent_tool_use_id: null });
      wake?.();
    },
    close() {
      closed = true;
      wake?.();
    },
    async *[Symbol.asyncIterator]() {
      while (!closed) {
        if (items.length) yield items.shift();
        else await new Promise((r) => (wake = r));
      }
    },
  };
}

const describeTool = (name, input = {}) =>
  `${name} ${input.file_path ?? input.command ?? input.description ?? input.pattern ?? input.skill ?? ''}`
    .trim()
    .slice(0, 160);

// Beyaz tahta: lead'in yapılacaklar listesi. Yalnız bellekte tutulur, dosyaya ya da komuta dokunmaz.
const BOARD_TOOL = 'mcp__ofis__tahta';
const boardServer = (s) =>
  createSdkMcpServer({
    name: 'ofis',
    tools: [
      tool(
        'tahta',
        'Ofisteki beyaz tahtaya yapılacaklar listesini yazar. Her çağrıda listenin tamamını gönder.',
        { items: z.array(z.object({ content: z.string(), status: z.enum(['pending', 'in_progress', 'completed']) })).max(30) },
        async ({ items }) => {
          s.todos = items;
          changed();
          return { content: [{ type: 'text', text: 'Tahta güncellendi.' }] };
        },
        { alwaysLoad: true },
      ),
    ],
  });

function start(s, { resume, model, mode }) {
  if (s.q) return;
  const queue = inputQueue();
  s.model = MODELS.includes(model) ? model : 'sonnet';
  s.mode = Object.hasOwn(MODES, mode) ? mode : 'default';
  s.push = queue;
  s.startedAt = Date.now();
  s.agents.clear();
  s.todos = [];
  s.events = [];
  s.error = null;
  if (!resume) {
    s.sessionId = null;
    s.log = [];
  }
  const q = query({
    prompt: queue,
    options: {
      cwd: s.dir,
      env: childEnv,
      pathToClaudeCodeExecutable: CLAUDE,
      model: s.model,
      resume: resume && s.sessionId ? s.sessionId : undefined,
      settingSources: ['user', 'project', 'local'],
      systemPrompt: { type: 'preset', preset: 'claude_code', append: LEAD_PROMPT },
      permissionMode: s.mode,
      agents: ROLES,
      mcpServers: { ofis: boardServer(s) },
      allowedTools: [BOARD_TOOL],
      // Alt ajanın yazdığı metin de gelsin: kedinin raporu buradan okunur.
      forwardSubagentText: true,
      canUseTool: (toolName, input, opts) => askUser(s, toolName, input, opts),
    },
  });
  s.q = q;
  consume(s, q);
}

// "Bu oturumda sorma": SDK'nın önerisi yalnız oturuma yazılır, ayar dosyaları değişmez.
const sessionRules = (suggestions = []) =>
  suggestions
    .filter(
      (u) =>
        (u.type === 'addRules' && u.behavior === 'allow') ||
        u.type === 'addDirectories' ||
        (u.type === 'setMode' && u.mode === 'acceptEdits'),
    )
    .map((u) => ({ ...u, destination: 'session' }));

function askUser(s, toolName, input, { agentID, signal, suggestions }) {
  const id = randomBytes(8).toString('hex');
  return new Promise((resolve) => {
    const done = (result) => {
      if (!s.approvals.delete(id)) return;
      resolve(result);
      changed();
    };
    s.approvals.set(id, { id, toolName, input, agentID: agentID ?? null, remember: sessionRules(suggestions), done });
    event(s, `cevap bekliyor: ${toolName}`);
    signal?.addEventListener('abort', () => done({ behavior: 'deny', message: 'İptal edildi.' }));
    changed();
  });
}

async function consume(s, q) {
  try {
    for await (const m of q) {
      if (s.q !== q) break;
      handle(s, m);
      changed();
    }
  } catch (e) {
    if (s.q === q) s.error = String(e?.message ?? e).slice(0, 500);
  }
  if (s.q === q) close(s);
}

function handle(s, m) {
  if (m.type === 'system') {
    if (m.subtype === 'init') {
      s.sessionId = m.session_id;
      s.info = { model: m.model, auth: m.apiKeySource, plugins: (m.plugins ?? []).map((p) => p.name) };
      save(s);
    } else if (m.subtype === 'task_started' && m.subagent_type) {
      event(s, `${m.subagent_type} açıldı`);
      s.agents.set(m.task_id, {
        id: m.task_id,
        toolUseId: m.tool_use_id,
        type: m.subagent_type,
        description: m.description,
        status: 'running',
        startedAt: Date.now(),
        activity: 'başladı',
        tools: 0,
        tokens: 0,
        report: '',
        steps: [],
      });
    } else if (s.agents.has(m.task_id)) {
      const a = s.agents.get(m.task_id);
      if (m.subtype === 'task_progress') {
        a.status = 'running';
        a.activity = m.description;
        a.tools = m.usage?.tool_uses ?? a.tools;
        a.tokens = m.usage?.total_tokens ?? a.tokens;
      }
      if (m.subtype === 'task_updated' && m.patch?.status) a.status = m.patch.status;
      if (m.subtype === 'task_notification') {
        a.status = m.status;
        a.activity = m.summary?.slice(0, 300) ?? a.activity;
        a.endedAt = Date.now();
        event(s, `${a.type} ${m.status === 'completed' ? 'işini bitirdi' : 'durdu'}`);
      }
    }
  } else if (m.type === 'assistant') {
    const agent = [...s.agents.values()].find((a) => a.toolUseId === m.parent_tool_use_id);
    for (const b of m.message.content) {
      if (m.parent_tool_use_id) {
        if (agent && b.type === 'text' && b.text.trim()) agent.report = b.text.slice(0, 6000);
        if (agent && b.type === 'tool_use') {
          agent.activity = describeTool(b.name, b.input);
          agent.steps = [...agent.steps, agent.activity].slice(-8);
          event(s, `${agent.type}: ${agent.activity}`);
        }
        continue;
      }
      if (!s.busy) s.busySince = Date.now();
      s.busy = true;
      if (b.type === 'text' && b.text.trim()) say(s, 'lead', b.text);
      if (b.type === 'tool_use') {
        if (b.name === BOARD_TOOL) continue;
        say(s, 'tool', describeTool(b.name, b.input));
        event(s, `müdür: ${describeTool(b.name, b.input)}`);
      }
    }
  } else if (m.type === 'result') {
    s.busy = false;
    if (m.subtype !== 'success') say(s, 'tool', `tur bitti: ${m.subtype}`);
    save(s);
  } else if (m.type === 'rate_limit_event') {
    s.rateLimit = m.rate_limit_info;
  }
}

function close(s) {
  const q = s.q;
  s.q = null;
  s.busy = false;
  for (const a of [...s.approvals.values()]) a.done({ behavior: 'deny', message: 'Oturum kapatıldı.' });
  for (const a of s.agents.values()) if (a.status === 'running') a.status = 'stopped';
  s.push?.close();
  q?.close();
  save(s);
  changed();
}

// ---------- sidekicks (Codex / agy) ve limitler ----------
const read = (file) => {
  try {
    return readFileSync(file, 'utf8').trim();
  } catch {
    return null;
  }
};
const dirs = (dir) => {
  try {
    return readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
  } catch {
    return [];
  }
};

function sidekicks(base) {
  const roots = [base, ...dirs(path.join(base, '.claude/worktrees')).map((w) => path.join(base, '.claude/worktrees', w))];
  const out = [];
  for (const root of roots) {
    for (const run of dirs(path.join(root, '.sidekicks-runs'))) {
      const dir = path.join(root, '.sidekicks-runs', run);
      const done = read(path.join(dir, 'done'));
      const pid = Number(read(path.join(dir, 'pid')));
      let alive = false;
      if (!done && pid > 0) {
        try {
          process.kill(pid, 0);
          alive = true;
        } catch {}
      }
      let endedAt = 0;
      if (done) endedAt = statSync(path.join(dir, 'done')).mtimeMs;
      if (!alive && !(endedAt > Date.now() - 15 * 60_000)) continue;
      const models = readdirSync(dir).filter((f) => /^model\d+$/.test(f)).sort();
      const reports = readdirSync(dir).filter((f) => /^out\d+\.md$/.test(f)).sort((a, b) => parseInt(a.slice(3)) - parseInt(b.slice(3)));
      out.push({
        report: reports.length ? (read(path.join(dir, reports.at(-1))) ?? '').slice(0, 6000) : '',
        name: run,
        agent: read(path.join(dir, 'agent')) ?? '?',
        model: /model=(\S+)/.exec(read(path.join(dir, models.at(-1) ?? 'model0')) ?? '')?.[1] ?? '',
        status: alive ? 'running' : /^exit=0\b/.test(done ?? '') ? 'completed' : 'failed',
      });
    }
  }
  return out;
}

// ai-limits eklentisinin kaydı (Claude, Codex, Gemini kullanım yüzdeleri).
function limits() {
  const dir = path.join(process.env.CLAUDE_CONFIG_DIR ?? path.join(homedir(), '.claude'), 'plugins/store');
  try {
    const files = readdirSync(dir)
      .filter((f) => /^ai-limits_.*\.json$/.test(f))
      .map((f) => path.join(dir, f))
      .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);
    const data = JSON.parse(readFileSync(files[0], 'utf8'));
    return {
      updatedAt: statSync(files[0]).mtimeMs,
      providers: ['claude', 'codex', 'gemini'].filter((p) => data[p]).map((p) => ({ name: p, ...data[p] })),
    };
  } catch {
    return null;
  }
}

// ---------- HTTP ----------
const clients = new Map(); // res -> proje

function snapshot(dir) {
  const list = projects();
  const extra = new Set(added());
  const base = {
    projects: list.map((p) => ({
      path: p,
      name: path.basename(p),
      added: extra.has(p),
      running: !!leads.get(p)?.q,
      waiting: !!leads.get(p)?.approvals.size,
    })),
    models: MODELS,
    modes: MODES,
    limits: limits(),
  };
  if (!list.includes(dir)) return base;
  const s = lead(dir);
  const { sessions, git } = panel(dir);
  return {
    ...base,
    lead: {
      name: dir,
      running: !!s.q,
      busy: s.busy,
      busySince: s.busySince ?? 0,
      model: s.model,
      mode: s.mode,
      sessionId: s.sessionId,
      canResume: !!s.sessionId,
      info: s.info ?? null,
      rateLimit: s.rateLimit ?? null,
      error: s.error,
      log: s.log.slice(-200),
      events: s.events.slice(-60),
      sessions,
      git,
      agents: [...s.agents.values()],
      todos: s.todos,
      sidekicks: sidekicks(dir),
      approvals: [...s.approvals.values()].map(({ done, ...rest }) => rest),
    },
  };
}

const send = (res, name) => res.write(`data: ${JSON.stringify(snapshot(name))}\n\n`);
let pending = null;
function changed() {
  pending ??= setTimeout(() => {
    pending = null;
    for (const [res, name] of clients) send(res, name);
  }, 150);
}
setInterval(() => clients.size && changed(), 3000);

const STATIC = {
  '/': ['index.html', 'text/html'],
  '/app.js': ['app.js', 'text/javascript'],
  '/style.css': ['style.css', 'text/css'],
  '/scene.js': ['scene.js', 'text/javascript'],
  '/three.module.js': ['../node_modules/three/build/three.module.js', 'text/javascript'],
  '/three.core.js': ['../node_modules/three/build/three.core.js', 'text/javascript'],
};

const body = (req) =>
  new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (c) => {
      data += c;
      if (data.length > 200_000) req.destroy();
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(data || '{}'));
      } catch (e) {
        reject(e);
      }
    });
  });

const ACTIONS = {
  // Eski bir oturumu ekrana getirir; çalıştırmak için ayrıca "Devam et" gerekir.
  async open(s, b) {
    if (s.q) throw new Error('Önce açık oturumu kapat.');
    if (!(await sessionList(s.dir)).some((x) => x.id === b.sessionId)) return;
    s.log = await history(s.dir, b.sessionId);
    s.sessionId = b.sessionId;
    s.agents.clear();
    s.events = [];
    save(s);
  },
  removeFolder(s) {
    if (s.q) throw new Error('Önce açık oturumu kapat.');
    writeFileSync(FOLDERS, JSON.stringify(added().filter((d) => d !== s.dir)));
  },
  start: (s, b) => start(s, b),
  send(s, b) {
    const text = String(b.text ?? '').trim();
    if (!s.q || !text) return;
    say(s, 'mete', text);
    if (!s.busy) s.busySince = Date.now();
    s.busy = true;
    s.push.push(text);
  },
  interrupt: (s) => s.q?.interrupt(),
  close: (s) => close(s),
  answer(s, b) {
    const a = s.approvals.get(b.id);
    if (!a) return;
    if (!b.allow) return a.done({ behavior: 'deny', message: 'Kullanıcı reddetti.' });
    const updatedInput = a.toolName === 'AskUserQuestion' ? { ...a.input, answers: b.answers ?? {} } : a.input;
    event(s, `onaylandı: ${a.toolName}`);
    a.done({ behavior: 'allow', updatedInput, updatedPermissions: b.remember ? a.remember : undefined });
  },
  async mode(s, b) {
    if (!Object.hasOwn(MODES, b.mode)) return;
    await s.q?.setPermissionMode(b.mode);
    s.mode = b.mode;
    save(s);
  },
};

const server = createServer(async (req, res) => {
  // Yalnız bu adresten gelen istekler (DNS rebinding ve başka sitelere karşı).
  const hosts = [`127.0.0.1:${PORT}`, `localhost:${PORT}`];
  if (!hosts.includes(req.headers.host)) return res.writeHead(403).end();
  const url = new URL(req.url, `http://${req.headers.host}`);
  const cookie = `ofis_${PORT}=${TOKEN}`;

  if (url.searchParams.get('t') === TOKEN) {
    return res
      .writeHead(302, { 'Set-Cookie': `${cookie}; HttpOnly; SameSite=Strict; Path=/`, Location: '/' })
      .end();
  }
  if (!(req.headers.cookie ?? '').split(/;\s*/).includes(cookie)) {
    return res.writeHead(401, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Terminaldeki bağlantıyla aç.');
  }

  if (req.method === 'GET' && url.pathname === '/events') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' });
    const name = url.searchParams.get('project') ?? '';
    clients.set(res, name);
    req.on('close', () => clients.delete(res));
    return send(res, name);
  }

  if (req.method === 'GET' && url.pathname === '/dirs') {
    try {
      const list = browse(url.searchParams.get('path'));
      return res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end(JSON.stringify(list));
    } catch (e) {
      return res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' }).end(String(e.message ?? e));
    }
  }

  if (req.method === 'POST') {
    const origin = req.headers.origin;
    if (!hosts.some((h) => origin === `http://${h}`) || req.headers['content-type'] !== 'application/json') {
      return res.writeHead(403).end();
    }
    const action = ACTIONS[url.pathname.slice(1)];
    try {
      const b = await body(req);
      if (url.pathname === '/addFolder') {
        const dir = allowed(String(b.path ?? ''));
        if (!statSync(dir).isDirectory()) throw new Error('Klasör değil.');
        if (!projects().includes(dir)) writeFileSync(FOLDERS, JSON.stringify([...added(), dir]));
        changed();
        return res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ path: dir }));
      }
      if (!action || !projects().includes(b.project)) return res.writeHead(404).end();
      await action(lead(b.project), b);
      changed();
      return res.writeHead(204).end();
    } catch (e) {
      return res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' }).end(String(e.message ?? e));
    }
  }

  const file = STATIC[url.pathname];
  if (!file || !existsSync(path.join(HERE, 'public', file[0]))) return res.writeHead(404).end();
  res.writeHead(200, {
    'Content-Type': `${file[1]}; charset=utf-8`,
    'Content-Security-Policy': "default-src 'self'",
    'Cache-Control': 'no-store',
  });
  res.end(readFileSync(path.join(HERE, 'public', file[0])));
});

// Çalışan kopyanın adresi: ikinci `ofisi-baslat` yeni sunucu açmadan onu gösterir. Yalnız bu kullanıcı okur.
const RUNNING = path.join(DATA, `running-${PORT}.json`);

function openBrowser(url) {
  const [command, ...args] =
    process.platform === 'darwin' ? ['open', url] : process.platform === 'win32' ? ['rundll32', 'url.dll,FileProtocolHandler', url] : ['xdg-open', url];
  const child = spawn(command, args, { stdio: 'ignore', detached: true });
  child.on('error', () => console.log('Tarayıcı açılamadı; yukarıdaki bağlantıyı kendin aç.'));
  child.unref();
}

server.on('error', async (e) => {
  if (e.code !== 'EADDRINUSE') throw e;
  try {
    const { url } = JSON.parse(readFileSync(RUNNING, 'utf8'));
    const res = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(2000) });
    if (res.status !== 302) throw new Error('başka program');
    console.log(`Ajan Ofisi zaten çalışıyor: ${url}`);
    if (process.argv.includes('--open')) openBrowser(url);
    process.exit(0);
  } catch {
    console.error(`${PORT} portu kullanımda. Başka bir portla dene (OFIS_PORT=7421).`);
    process.exit(1);
  }
});

server.listen(PORT, '127.0.0.1', () => {
  const url = `http://127.0.0.1:${PORT}/?t=${TOKEN}`;
  writeFileSync(RUNNING, JSON.stringify({ url }), { mode: 0o600 });
  console.log(`Ajan Ofisi: ${url}`);
  console.log(`Projeler: ${ROOT} ve eklediğin klasörler  (durdurmak için Ctrl+C)`);
  if (process.argv.includes('--open')) openBrowser(url);
});

for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(sig, () => {
    for (const s of leads.values()) if (s.q) close(s);
    rmSync(RUNNING, { force: true });
    process.exit(0);
  });
}
