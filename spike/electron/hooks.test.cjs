const { test } = require('node:test');
const assert = require('node:assert');
const { execFile } = require('node:child_process');
const { mkdtempSync, readFileSync, rmSync } = require('node:fs');
const { createServer } = require('node:http');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { writeHookFiles, describe, needsAnswer, reply } = require('./hooks.cjs');

test('onay yalnız doğru olayda beklenir', () => {
  assert.ok(needsAnswer('claude', 'PermissionRequest', 'Bash', false));
  assert.ok(!needsAnswer('codex', 'PreToolUse', 'shell', true));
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
  assert.deepStrictEqual(info, { tool: 'run_command', detail: 'ls', status: 'çalışıyor' });
});

test('yazılan kanca komutu olayı sunucuya iletir ve cevabı geri verir', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'meow boşluk-'));
  const server = createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => res.end(`${req.url} ${req.headers['x-agent']} ${req.headers['x-token']} ${body}`));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  try {
    const { claude } = writeHookFiles(dir, path.join(__dirname, 'hook.sh'));
    const hook = JSON.parse(readFileSync(claude, 'utf8')).hooks.Stop[0].hooks[0].command;
    const env = { ...process.env, MEOW_URL: `http://127.0.0.1:${server.address().port}`, MEOW_TOKEN: 't', MEOW_AGENT: 'claude' };
    const out = await new Promise((resolve, reject) => {
      const child = execFile('sh', ['-c', hook], { env }, (e, stdout) => (e ? reject(e) : resolve(stdout)));
      child.stdin.end('{"a":1}');
    });
    assert.strictEqual(out, '/Stop claude t {"a":1}');
  } finally {
    server.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
