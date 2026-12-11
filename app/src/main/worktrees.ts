// Paralel ajanların git worktree'leri: açma, fark, ana dala alma ve temizlik.
import { execFile } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import type { FileDiff, MergeError, Worktree } from '../shared/types.ts';

const run = promisify(execFile);
const MAX_LINES = 3000;

async function git(dir: string, args: string[], env: NodeJS.ProcessEnv = {}) {
  const { stdout } = await run('git', ['-C', dir, '-c', 'core.fsmonitor=false', '-c', 'core.quotePath=false', ...args], {
    env: { ...process.env, ...env },
    timeout: 60_000,
    maxBuffer: 32 * 1024 * 1024,
  });
  return stdout;
}
const ok = (dir: string, args: string[]) => git(dir, args).then(() => true, () => false);

export type Tree = Pick<Worktree, 'id' | 'project' | 'path' | 'branch'>;

// Git deposu değilse ya da hiç commit yoksa null: ajan ana klasörde çalışır.
export async function createWorktree(project: string, root: string, label: string): Promise<Tree | null> {
  if (!(await ok(project, ['rev-parse', '--verify', 'HEAD']))) return null;
  // Proje alt klasörse worktree deponun tamamını kopyalar; yalnız depo kökü desteklenir.
  if ((await git(project, ['rev-parse', '--show-prefix'])).trim()) return null;
  const id = randomBytes(4).toString('hex');
  const home = `${path.basename(project)}-${createHash('sha1').update(project).digest('hex').slice(0, 6)}`;
  const dir = path.join(root, home, `${label}-${id}`);
  const branch = `meow/${label}-${id}`;
  mkdirSync(path.dirname(dir), { recursive: true });
  await git(project, ['worktree', 'add', '-b', branch, dir]);
  return { id, project, path: dir, branch };
}

export const targetBranch = (project: string) => git(project, ['symbolic-ref', '--short', '-q', 'HEAD']).then((s) => s.trim(), () => '');

const dirty = async (dir: string) => (await git(dir, ['status', '--porcelain'])).trim() !== '';

// Ana dala göre commit'lenmiş, commit'lenmemiş ve yeni dosyaların tamamı.
// Worktree'nin index'inin bir kopyası kullanılır: asıl index değişmez, dosyalar baştan okunmaz.
async function patch(tree: Tree, args: string[]) {
  const temp = mkdtempSync(path.join(tmpdir(), 'meow-'));
  try {
    const env = { GIT_INDEX_FILE: path.join(temp, 'index') };
    const head = (await git(tree.project, ['rev-parse', 'HEAD'])).trim();
    const base = (await git(tree.path, ['merge-base', head, 'HEAD'])).trim();
    copyFileSync(path.resolve(tree.path, (await git(tree.path, ['rev-parse', '--git-path', 'index'])).trim()), env.GIT_INDEX_FILE);
    await git(tree.path, ['add', '-A'], env);
    return await git(tree.path, ['diff', '--cached', '--no-ext-diff', '--no-textconv', '--no-color', ...args, base], env);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

export async function changedFiles(tree: Tree) {
  return (await patch(tree, ['--name-only'])).split('\n').filter(Boolean).length;
}

export function parseDiff(text: string): FileDiff[] {
  const files: FileDiff[] = [];
  let file: FileDiff | undefined;
  let before = 0;
  let after = 0;
  let inHunk = false;
  for (const line of text.split('\n')) {
    if (line.startsWith('diff --git ')) {
      const name = line.slice(line.lastIndexOf(' b/') + 3);
      files.push((file = { path: name, added: 0, removed: 0, binary: false, truncated: false, lines: [] }));
      inHunk = false;
    } else if (!file) continue;
    else if (line.startsWith('@@')) {
      const at = /^@@ -(\d+)(?:,\d+)? \+(\d+)/.exec(line)!;
      before = Number(at[1]);
      after = Number(at[2]);
      inHunk = true;
      if (file.lines.length < MAX_LINES) file.lines.push({ type: '@', text: line });
    } else if (!inHunk) {
      if (line.startsWith('Binary files ')) file.binary = true;
    } else if (line[0] === '+' || line[0] === '-' || line[0] === ' ') {
      const type = line[0] as '+' | '-' | ' ';
      if (type === '+') file.added++;
      if (type === '-') file.removed++;
      const entry = { type, text: line.slice(1), old: type === '+' ? undefined : before++, new: type === '-' ? undefined : after++ };
      if (file.lines.length < MAX_LINES) file.lines.push(entry);
      else file.truncated = true;
    }
  }
  return files;
}

export const diffWorktree = async (tree: Tree) => parseDiff(await patch(tree, []));

// Worktree'deki her şeyi commit'leyip ana klasörün açık dalına birleştirir.
export async function mergeWorktree(tree: Tree, message: string): Promise<MergeError | null> {
  if (!(await targetBranch(tree.project))) return { code: 'detached', detail: '' };
  try {
    if (await dirty(tree.path)) {
      await git(tree.path, ['add', '-A']);
      await git(tree.path, ['commit', '-m', message.trim() || `chore: ${tree.branch}`]);
    }
    await git(tree.project, ['merge', '--no-edit', tree.branch]);
    return null;
  } catch (error: any) {
    const detail = String(error.stderr || error.stdout || error.message).trim().slice(0, 600);
    if (await ok(tree.project, ['rev-parse', '-q', '--verify', 'MERGE_HEAD'])) {
      await git(tree.project, ['merge', '--abort']);
      return { code: 'conflict', detail };
    }
    return { code: 'failed', detail };
  }
}

// Kaybedilecek bir şey yoksa: değişiklik yok ve bütün commit'ler ana dalda.
export async function disposable(tree: Tree) {
  if (!existsSync(tree.path)) return true;
  return !(await dirty(tree.path)) && (await ok(tree.project, ['merge-base', '--is-ancestor', tree.branch, 'HEAD']));
}

// force yalnız kullanıcı "At" dediğinde: commit'lenmemiş ve birleşmemiş iş silinir.
export async function removeWorktree(tree: Tree, force = false) {
  if (existsSync(tree.path)) await git(tree.project, ['worktree', 'remove', ...(force ? ['--force'] : []), tree.path]);
  else await ok(tree.project, ['worktree', 'prune']);
  await ok(tree.project, ['branch', force ? '-D' : '-d', tree.branch]);
}
