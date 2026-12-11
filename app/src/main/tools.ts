// Gerekli araçlar kurulu mu, giriş yapılmış mı? Kurulum ve giriş komutları sabittir
// ve yalnız kullanıcı düğmeye basınca görünür bir terminalde çalışır.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { Settings, ToolId, ToolStatus } from '../shared/types.ts';

const exec = promisify(execFile);
const WIN = process.platform === 'win32';

// Resmi kurulum sayfalarından (2026-12).
const INSTALL: Record<ToolId, string> = {
  claude: WIN ? 'irm https://claude.ai/install.ps1 | iex' : 'curl -fsSL https://claude.ai/install.sh | bash',
  codex: WIN
    ? 'powershell -ExecutionPolicy ByPass -c "irm https://chatgpt.com/codex/install.ps1 | iex"'
    : 'curl -fsSL https://chatgpt.com/codex/install.sh | sh',
  agy: WIN ? 'irm https://antigravity.google/cli/install.ps1 | iex' : 'curl -fsSL https://antigravity.google/cli/install.sh | bash',
  git: WIN ? 'winget install --id Git.Git -e' : 'xcode-select --install',
};
const LOGIN: Partial<Record<ToolId, string[]>> = { claude: ['auth', 'login'], codex: ['login'], agy: [] };

export const TOOL_IDS: ToolId[] = ['claude', 'codex', 'agy', 'git'];

export const binary = (id: ToolId, paths: Settings['paths']) => (id !== 'git' && paths[id]) || id;

const quote = (s: string) => (/^[\w./-]+$/.test(s) ? s : WIN ? `"${s}"` : `'${s.replaceAll("'", "'\\''")}'`);

export function setupCommand(id: ToolId, action: 'install' | 'login', paths: Settings['paths']) {
  if (action === 'install') return INSTALL[id];
  const args = LOGIN[id];
  return args && [quote(binary(id, paths)), ...args].join(' ');
}

async function run(file: string, args: string[]) {
  try {
    // Windows'ta .cmd dosyaları için kabuk gerekir.
    const { stdout } = await exec(file, args, { timeout: 30_000, shell: WIN });
    return { ok: true, out: stdout };
  } catch {
    return { ok: false, out: '' };
  }
}

async function check(id: ToolId, paths: Settings['paths']): Promise<ToolStatus> {
  const file = binary(id, paths);
  const version = await run(file, ['--version']);
  let loggedIn: boolean | null = null;
  if (version.ok && id === 'claude') {
    try {
      loggedIn = JSON.parse((await run(file, ['auth', 'status'])).out).loggedIn === true;
    } catch {
      loggedIn = false;
    }
  }
  if (version.ok && id === 'codex') loggedIn = (await run(file, ['login', 'status'])).ok;
  if (version.ok && id === 'agy') loggedIn = (await run(file, ['-p', '/usage', '--output-format', 'json'])).out.includes('"groups"');
  return {
    id,
    installed: version.ok,
    version: version.out.trim().split('\n')[0]?.slice(0, 60) ?? '',
    loggedIn,
    install: INSTALL[id],
    login: setupCommand(id, 'login', paths) ?? null,
  };
}

export const checkTools = (paths: Settings['paths']) => Promise.all(TOOL_IDS.map((id) => check(id, paths)));
