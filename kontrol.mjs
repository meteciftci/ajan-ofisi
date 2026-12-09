// Ofisin kullandığı uygulamalar kurulu mu, giriş yapılmış mı? Hiçbir şey kurmaz, değiştirmez.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';

const WIN = process.platform === 'win32';

// Komutlar sabittir; kabuk, Windows'taki .cmd dosyaları için gerekli.
const run = (command) => {
  const r = spawnSync(command, { shell: true, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 30_000 });
  return { ok: r.status === 0, out: r.stdout ?? '' };
};

function claudeCommand() {
  if (run('claude --version').ok) return 'claude';
  const local = path.join(homedir(), '.local', 'bin', WIN ? 'claude.exe' : 'claude');
  return existsSync(local) ? `"${local}"` : null;
}

export function kontrol() {
  const rows = [];
  // required: eksikse ofis iş göremez. state: ok | eksik
  const add = (name, ok, note, required = false) => rows.push({ name, ok, note, required });

  const claude = claudeCommand();
  add('Claude Code', !!claude, claude ? 'kurulu' : `kur: ${WIN ? 'irm https://claude.ai/install.ps1 | iex  (PowerShell)' : 'curl -fsSL https://claude.ai/install.sh | bash'}`, true);
  let loggedIn = false;
  if (claude) {
    try {
      loggedIn = JSON.parse(run(`${claude} auth status`).out).loggedIn === true;
    } catch {}
  }
  add('Claude girişi', loggedIn, loggedIn ? 'giriş yapılmış' : 'çalıştır: claude auth login', true);

  const git = run('git --version').ok;
  add('git', git, git ? 'kurulu' : 'Git kutusu boş kalır: https://git-scm.com');

  // Buradan aşağısı yalnız Codex / Gemini kedileri ve limitleri içindir.
  const codex = run('codex --version').ok;
  const codexIn = codex && run('codex login status').ok;
  add('Codex', codexIn, !codex ? 'isteğe bağlı: npm install -g @openai/codex' : codexIn ? 'giriş yapılmış' : 'çalıştır: codex login');

  const agy = run('agy --version').ok;
  const agyIn = agy && run('agy -p /usage --output-format json').out.includes('"groups"');
  add('Antigravity (agy)', agyIn, !agy ? 'isteğe bağlı: https://antigravity.google' : agyIn ? 'giriş yapılmış' : 'giriş için bir kez çalıştır: agy');

  if (claude && (codex || agy)) {
    const sidekicks = /sidekicks@/.test(run(`${claude} plugin list`).out);
    add('sidekicks eklentisi', sidekicks, sidekicks ? 'kurulu' : 'Codex/agy kedileri için: claude plugin marketplace add meteciftci/claude-desktop-mods && claude plugin install sidekicks@desktop-mods');
  }
  return rows;
}

export function yazdir(rows = kontrol()) {
  for (const r of rows) console.log(`  ${r.ok ? '✔' : r.required ? '✖' : '–'} ${r.name.padEnd(20)} ${r.note}`);
  const missing = rows.filter((r) => r.required && !r.ok);
  if (missing.length) console.log(`\n  ! Ofis, şunlar tamamlanmadan iş yapamaz: ${missing.map((r) => r.name).join(', ')}`);
  return !missing.length;
}
