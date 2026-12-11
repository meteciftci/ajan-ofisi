// Sunucu dolabı panosu için salt okunur Git özeti.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { GitInfo } from '../shared/types.ts';

const run = promisify(execFile);

export async function gitInfo(dir: string): Promise<GitInfo | null> {
  const git = async (...args: string[]) =>
    (
      await run('git', ['-C', dir, '-c', 'core.fsmonitor=false', ...args], {
        env: { ...process.env, GIT_OPTIONAL_LOCKS: '0' },
        timeout: 4000,
      })
    ).stdout;
  try {
    const [head = '', ...files] = (await git('status', '--porcelain', '-b')).trimEnd().split('\n');
    const log = await git('log', '-5', '--pretty=%h%x09%s%x09%cr').catch(() => '');
    return {
      branch: head.replace(/^## (No commits yet on )?/, '').split('...')[0]!,
      count: files.length,
      files: files.slice(0, 8),
      commits: log.trim().split('\n').filter(Boolean).map((l) => l.split('\t')),
    };
  } catch {
    return null;
  }
}
