import assert from 'node:assert';
import { test } from 'node:test';
import { record } from '../../main/hooks.ts';
import type { Session } from '../../shared/types.ts';
import { officeData } from './actors.ts';

const session = (id: string, number: number, kind: Session['kind'] = 'claude'): Session => ({
  id, kind, number, name: { claude: 'Claude', codex: 'Codex', agy: 'agy', shell: '', custom: 'X' }[kind], project: '/p', status: 'ready', activity: '', since: 0, tools: 0, timeline: [], todos: [], subagents: [],
});

test('kanca olayları akışa, yapılacaklara ve alt ajanlara işlenir', () => {
  const s = session('a', 1);
  record(s, 'UserPromptSubmit', { prompt: 'düzelt' }, false, 100);
  record(s, 'PreToolUse', { tool_name: 'TodoWrite', tool_input: { todos: [{ content: 'x', status: 'pending' }] } });
  record(s, 'SubagentStart', { agent_id: 'h', agent_type: 'test' });
  record(s, 'PreToolUse', { tool_name: 'Bash', tool_input: { command: 'ls' }, agent_id: 'h' });
  record(s, 'SubagentStop', { agent_id: 'h' });
  record(s, 'Stop', { last_assistant_message: 'bitti' });
  assert.strictEqual(s.status, 'done');
  assert.strictEqual(s.since, 100);
  assert.strictEqual(s.todos.length, 1);
  assert.deepStrictEqual(s.subagents.map((a) => [a.type, a.status, a.tools]), [['test', 'completed', 1]]);
  assert.deepStrictEqual(s.timeline.map((e) => e.kind), ['prompt', 'tool', 'reply']);
});

test('ilk ajan müdür olur, düz terminal ofise girmez', () => {
  const boss = session('a', 2, 'codex');
  const worker = session('b', 3);
  worker.status = 'waiting';
  const data = officeData('/p', [session('s', 1, 'shell'), boss, worker], [{ id: 'k', session: 'b', tool: 'Bash', detail: 'ls' }], null, { manager: 'Müdür', subagent: 'alt ajan', openAgent: 'Ajan' }, 'tr');
  assert.deepStrictEqual(data.actors.map((a) => [a.kind, a.name, a.status]), [
    ['lead', 'Müdür', 'idle'],
    ['agent', 'Claude #3', 'waiting'],
  ]);
  assert.strictEqual(data.actors[1]!.approvals[0]!.id, 'k');
});

test('alt ajanın izni kendi kedisinin kartında görünür', () => {
  const boss = session('a', 1);
  record(boss, 'SubagentStart', { agent_id: 'h', agent_type: 'Explore' });
  boss.status = 'waiting';
  const data = officeData('/p', [boss], [{ id: 'k', session: 'a', subagent: 'h', tool: 'Bash', detail: 'ls' }], null, { manager: 'Müdür', subagent: 'alt ajan', openAgent: 'Ajan' }, 'tr');
  assert.deepStrictEqual(data.actors.map((a) => [a.status, a.approvals.length]), [['running', 0], ['waiting', 1]]);
});
