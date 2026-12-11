// Finder'dan açılan uygulama terminalin PATH'ini görmez: giriş kabuğundan alınır.
import { execFile } from 'node:child_process';
import { homedir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);

export async function fixPath() {
  if (process.platform === 'win32') return;
  let fromShell = '';
  try {
    // İşaret satırları, kabuk açılışında yazılan başka çıktıyı ayıklar.
    const { stdout } = await run(process.env.SHELL || '/bin/zsh', ['-ilc', 'printf "\\n__MEOW__%s__MEOW__" "$PATH"'], { timeout: 8000 });
    fromShell = stdout.split('__MEOW__')[1] ?? '';
  } catch {}
  const extra = [path.join(homedir(), '.local', 'bin'), '/opt/homebrew/bin', '/usr/local/bin'];
  process.env.PATH = [...new Set([...fromShell.split(':'), ...(process.env.PATH ?? '').split(':'), ...extra])].filter(Boolean).join(':');
}
