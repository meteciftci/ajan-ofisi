import assert from 'node:assert';
import { execFile } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { describe, needsAnswer, prepareHooks, reply } from './hooks.ts';

const SOURCE = path.join(import.meta.dirname, '../../resources/hook.sh');

test('onay yalnız doğru olayda beklenir', () => {
  assert.ok(needsAnswer('claude', 'PermissionRequest', 'Bash', false));
  assert.ok(!needsAnswer('codex', 'PreToolUse', 'Bash', true));
  assert.ok(needsAnswer('agy', 'PreToolUse', 'run_command', true));
  assert.ok(!needsAnswer('agy', 'PreToolUse', 'view_file', true));
  assert.ok(!needsAnswer('agy', 'PreToolUse', 'run_command', false));
});

test('karar yoksa araç kendi sorusunu sorar', () => {
  assert.strictEqual(reply('claude', 'PermissionRequest'), '');
  assert.strictEqual(reply('agy', 'PreToolUse'), '');
  assert.strictEqual(JSON.parse(reply('codex', 'PermissionRequest', 'allow')).hookSpecificOutput.decision.behavior, 'allow');
  assert.strictEqual(JSON.parse(reply('agy', 'PreToolUse', 'deny')).decision, 'deny');
});

test('agy araç bilgisi okunur', () => {
  const info = describe('agy', 'PreToolUse', { toolCall: { name: 'run_command', args: { CommandLine: 'ls' } } });
  assert.deepStrictEqual(info, { tool: 'run_command', detail: 'ls', status: 'working' });
});

test('kanca komutu boşluklu yoldan çalışır ve cevabı geri verir', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "meow boşluk'-"));
  const server = createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => res.end(`${req.url} ${req.headers['x-session']} ${req.headers['x-token']} ${body}`));
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  try {
    const args = prepareHooks(dir, SOURCE);
    const hook = JSON.parse(readFileSync(args.claude[1]!, 'utf8')).hooks.Stop[0].hooks[0].command;
    assert.ok(args.codex.includes('-c') && args.codex.some((a) => a.startsWith('hooks.PermissionRequest=')));
    assert.deepStrictEqual(args.agy, ['--add-dir', dir]);

    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const env = { ...process.env, MEOW_URL: url, MEOW_TOKEN: 't', MEOW_SESSION: 's1' };
    const out = await new Promise((resolve, reject) => {
      const child = execFile('sh', ['-c', hook], { env }, (e, stdout) => (e ? reject(e) : resolve(stdout)));
      child.stdin!.end('{"a":1}');
    });
    assert.strictEqual(out, '/Stop s1 t {"a":1}');
  } finally {
    server.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
