// Ajan Ofisi kurulumu (macOS, Linux, Windows): bağımlılıklar ve `ofisi-baslat` komutu.
// Çalıştırma: ./kur.sh  (Windows: kur.cmd)
import { execSync, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const WIN = process.platform === 'win32';
const step = (text) => console.log(`\n▸ ${text}`);
const fail = (text) => {
  console.error(`\n✖ ${text}`);
  process.exit(1);
};
const output = (command) => {
  try {
    return execSync(command, { cwd: HERE, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {
    return null;
  }
};
const npm = (args) => spawnSync(`npm ${args}`, { cwd: HERE, stdio: 'inherit', shell: true }).status === 0;

if (Number(process.versions.node.split('.')[0]) < 20) fail(`Node.js 20 veya üstü gerekli (kurulu: ${process.version}). https://nodejs.org`);
if (!output('npm --version')) fail('npm bulunamadı. Node.js kurulumunu onar: https://nodejs.org');

step('Bağımlılıklar kuruluyor');
if (!npm('install --omit=dev --no-audit --no-fund')) fail('Bağımlılıklar kurulamadı. İnternet bağlantısını kontrol edip yeniden dene.');

step('ofisi-baslat komutu ekleniyor');
if (!npm('link --omit=dev --no-audit --no-fund')) {
  fail(`Komut eklenemedi. Yönetici izni istiyorsa npm'in genel klasörünü ev dizinine al ve yeniden dene:
  npm config set prefix "${path.join(homedir(), '.local')}"`);
}

const prefix = output('npm prefix -g');
const binDir = prefix && (WIN ? prefix : path.join(prefix, 'bin'));
const same = (a, b) => (WIN ? a.toLowerCase() === b.toLowerCase() : a === b);
const onPath = binDir && (process.env.PATH ?? process.env.Path ?? '').split(path.delimiter).some((d) => d && same(path.resolve(d), path.resolve(binDir)));

const warnings = [];
if (binDir && !onPath) warnings.push(`Komut klasörü PATH'te değil, ekle: ${binDir}`);
if (!output('git --version')) warnings.push('git bulunamadı: Git kutusu boş kalır. https://git-scm.com');
if (!output('claude --version') && !existsSync(path.join(homedir(), '.local', 'bin', WIN ? 'claude.exe' : 'claude'))) {
  warnings.push('Claude Code bulunamadı. Kur ve giriş yap (claude auth login): https://code.claude.com/docs');
}

console.log('\n✔ Kurulum tamam.');
for (const w of warnings) console.log(`  ! ${w}`);
console.log(`
Başlatmak için herhangi bir terminalde:  ofisi-baslat
Claude'a ilk kez giriş için:             claude auth login
Bu klasörü taşırsan kurulumu yeniden çalıştır. Kaldırmak için: npm unlink -g ajan-ofisi`);
