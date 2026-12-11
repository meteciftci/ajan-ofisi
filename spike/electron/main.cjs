// Meowdesk denemesi: gömülü terminalde Claude, Codex, agy; durum ve onay kancalardan.
const { app, BrowserWindow, ipcMain } = require('electron');
const { execFileSync } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const { mkdirSync } = require('node:fs');
const { createServer } = require('node:http');
const path = require('node:path');
const pty = require('node-pty');
const { WAIT_SECONDS, writeHookFiles, describe, needsAnswer, reply } = require('./hooks.cjs');

const TOKEN = randomBytes(24).toString('hex');
const terminals = new Map(); // ajan -> pty
const pending = new Map(); // kart id -> { agent, done }
let win;
let url;
let workspace;
let claudeSettings;
let gateAgy = true;

const send = (channel, data) => win && !win.isDestroyed() && win.webContents.send(channel, data);

const server = createServer((req, res) => {
  const agent = req.headers['x-agent'];
  if (req.method !== 'POST' || req.headers['x-token'] !== TOKEN || !['claude', 'codex', 'agy'].includes(agent)) {
    return res.writeHead(403).end();
  }
  let body = '';
  req.on('data', (c) => {
    body += c;
    if (body.length > 5_000_000) req.destroy();
  });
  req.on('end', () => {
    let payload = {};
    try {
      payload = JSON.parse(body);
    } catch {}
    const event = req.url.slice(1);
    const info = describe(agent, event, payload);
    const wait = needsAnswer(agent, event, info.tool, gateAgy);
    send('hook', { agent, event, ...info, status: wait ? 'onay bekliyor' : info.status });
    if (!wait) return res.end(reply(agent, event));

    const id = randomBytes(8).toString('hex');
    const done = (decision) => {
      if (!pending.delete(id)) return;
      clearTimeout(timer);
      send('closed', { id, agent });
      if (!res.destroyed) res.end(reply(agent, event, decision));
    };
    const timer = setTimeout(done, WAIT_SECONDS * 1000);
    pending.set(id, { agent, done });
    res.on('close', () => done()); // araç kancayı kendisi kapattıysa kart kalmasın
    send('approval', { id, agent, tool: info.tool, detail: info.detail });
  });
});

// Masaüstü oturumundan miras kalan Claude kimlik değişkenleri ajana geçmesin.
const cleanEnv = () =>
  Object.fromEntries(Object.entries(process.env).filter(([k]) => k === 'CLAUDE_CONFIG_DIR' || !/^(CLAUDE|ANTHROPIC)/.test(k)));

function stop(agent) {
  for (const p of [...pending.values()]) if (p.agent === agent) p.done();
  terminals.get(agent)?.kill();
  terminals.delete(agent);
}

ipcMain.handle('start', (_e, agent, cols, rows) => {
  // Denemede onay sorusu kesin çıksın diye iki araç sıkı izin modunda açılır.
  const commands = {
    claude: ['claude', ['--settings', claudeSettings, '--permission-mode', 'default']],
    codex: ['codex', ['--sandbox', 'read-only', '--ask-for-approval', 'on-request']],
    agy: ['agy', []],
  };
  if (!Object.hasOwn(commands, agent)) return;
  stop(agent);
  const [file, args] = commands[agent];
  const term = pty.spawn(file, args, {
    name: 'xterm-256color',
    cols,
    rows,
    cwd: workspace,
    env: { ...cleanEnv(), MEOW_URL: url, MEOW_TOKEN: TOKEN, MEOW_AGENT: agent },
  });
  terminals.set(agent, term);
  term.onData((data) => send('data', { agent, data }));
  term.onExit(({ exitCode }) => {
    if (terminals.get(agent) !== term) return;
    stop(agent);
    send('exit', { agent, exitCode });
  });
});
ipcMain.on('input', (_e, agent, data) => terminals.get(agent)?.write(data));
ipcMain.on('resize', (_e, agent, cols, rows) => cols > 0 && rows > 0 && terminals.get(agent)?.resize(cols, rows));
ipcMain.on('stop', (_e, agent) => {
  stop(agent);
  send('exit', { agent, exitCode: null });
});
ipcMain.on('answer', (_e, id, decision) => pending.get(id)?.done(['allow', 'deny'].includes(decision) ? decision : undefined));
ipcMain.on('gate', (_e, on) => (gateAgy = !!on));

app.whenReady().then(() => {
  // Projeden bağımsız, uygulamaya ait boş bir git klasörü.
  workspace = path.join(app.getPath('userData'), 'workspace');
  mkdirSync(workspace, { recursive: true });
  execFileSync('git', ['init', '-q'], { cwd: workspace });
  claudeSettings = writeHookFiles(workspace, path.join(__dirname, 'hook.sh')).claude;

  server.listen(0, '127.0.0.1', () => {
    url = `http://127.0.0.1:${server.address().port}`;
    win = new BrowserWindow({
      width: 1400,
      height: 850,
      title: 'Meowdesk denemesi',
      webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true },
    });
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.on('will-navigate', (e) => e.preventDefault());
    win.loadFile(path.join(__dirname, 'index.html'), { query: { workspace } });
  });
});

app.on('window-all-closed', () => app.quit());
app.on('before-quit', () => {
  for (const agent of [...terminals.keys()]) stop(agent);
});
