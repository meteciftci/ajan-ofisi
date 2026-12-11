import assert from 'node:assert';
import { test } from 'node:test';
import type { Session } from '../shared/types.ts';
import { createManager } from './manager.ts';
import { handle } from './mcp.ts';

const session = (id: string, over: Partial<Session> = {}): Session => ({
  id, kind: 'claude', name: 'Claude', number: 1, project: '/p', status: 'done', activity: '', since: 0, tools: 0, timeline: [], todos: [], subagents: [], ...over,
});

function setup(auto = false) {
  const lead = session('lead', { lead: true });
  const sessions = [lead];
  let answer: (allowed: boolean) => void = () => {};
  let room = true;
  const manager = createManager({
    sessions: () => sessions,
    newId: () => 'w1',
    room: () => room,
    autoApprove: () => auto,
    ask: (_s, _t, _d, done) => void (answer = done),
    open: async (project, kind, _task, id, parent) => void sessions.push(session(id, { kind, project, parent, status: 'working', number: 2 })),
    diff: async () => [],
    send: (id) => sessions.find((s) => s.id === id)!.status === 'done',
    changed: () => {},
  });
  const server = manager.server(lead);
  return { lead, sessions, server, allow: (v: boolean) => answer(v), full: () => (room = false) };
}

test('ajan açmak kullanıcı onayını bekler', async () => {
  const { sessions, server, allow } = setup();
  assert.match(await server.call('open_agent', { kind: 'codex', task: 'iş' }), /approval/);
  assert.strictEqual(sessions.length, 1);
  assert.match(await server.call('list_agents', {}), /waiting for approval/);
  allow(true);
  await new Promise((r) => setImmediate(r));
  assert.strictEqual(sessions.length, 2);
  assert.strictEqual(sessions[1]!.parent, 'lead');
  assert.match(await server.call('list_agents', {}), /w1 {2}Claude #2 {2}working/);
});

test('ret, sınır, başka projedeki ajan ve meşgul ajana mesaj engellenir', async () => {
  const { sessions, server, allow, full } = setup();
  await server.call('open_agent', { kind: 'agy', task: 'iş' });
  allow(false);
  assert.match(await server.call('wait_agents', {}), /rejected/);
  sessions.push(session('x', { project: '/baska' }), session('m', { status: 'working' }));
  await assert.rejects(server.call('read_agent', { id: 'x' }), /No running worker/);
  await assert.rejects(server.call('send_message', { id: 'm', text: 'a' }), /not waiting/);
  full();
  await assert.rejects(server.call('open_agent', { kind: 'claude', task: 'iş' }), /limit/);
  await assert.rejects(server.call('open_agent', { kind: 'bash', task: 'iş' }), /kind must/);
});

test('MCP el sıkışması, araç listesi ve yapılacaklar', async () => {
  const { lead, server } = setup();
  const init: any = await handle({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26' } }, server);
  assert.strictEqual(init.result.protocolVersion, '2025-03-26');
  assert.strictEqual(await handle({ jsonrpc: '2.0', method: 'notifications/initialized' }, server), null);
  const list: any = await handle({ jsonrpc: '2.0', id: 2, method: 'tools/list' }, server);
  assert.strictEqual(list.result.tools.length, 7);
  await handle({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'todo_write', arguments: { todos: [{ content: 'a', status: 'pending' }] } } }, server);
  assert.deepStrictEqual(lead.todos, [{ content: 'a', status: 'pending' }]);
});
