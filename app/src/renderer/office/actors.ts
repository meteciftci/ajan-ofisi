// Oturumları sahnenin beklediği oyunculara çevirir.
import type { Approval, GitInfo, Session } from '../../shared/types.ts';

const NAMES = { claude: 'Claude', codex: 'Codex', agy: 'agy', shell: '' };
const DESKS = ['backend', 'frontend', 'test'];

const asks = (approvals: Approval[]) => approvals.map((a) => ({ id: a.id, text: `${a.tool} ${a.detail}`.slice(0, 160) }));

export function officeData(project: string | null, sessions: Session[], approvals: Approval[], git: GitInfo | null, manager: string) {
  const agents = sessions.filter((s) => s.kind !== 'shell' && s.status !== 'exited');
  // Müdür: projede en önce açılmış, hâlâ çalışan ajan.
  const boss = agents[0];

  const actors = agents.flatMap((s) => {
    const lead = s === boss;
    const name = lead ? manager : `${NAMES[s.kind]} #${s.number}`;
    const mine = approvals.filter((a) => a.session === s.id);
    const own = mine.filter((a) => !a.subagent);
    const working = s.status === 'working' || (s.status === 'waiting' && !own.length && mine.length > 0);
    const status = working ? 'running' : s.status === 'waiting' ? 'waiting' : s.status === 'done' && !lead ? 'completed' : 'idle';
    const main = {
      id: lead ? `lead:${s.id}` : s.id,
      session: s.id,
      kind: lead ? 'lead' : 'agent',
      role: lead ? 'lead' : s.kind === 'claude' ? DESKS[s.number % DESKS.length]! : s.kind,
      name,
      status,
      since: status === 'running' ? s.since : 0,
      tools: s.tools,
      lines: [`${NAMES[s.kind]} #${s.number}`, s.timeline.findLast((e) => e.kind === 'prompt')?.text.slice(0, 160), s.activity],
      approvals: asks(own),
      report: s.timeline.length > 0,
    };
    const helpers = s.subagents.map((a) => ({
      id: `${s.id}:${a.id}`,
      session: s.id,
      kind: 'agent',
      role: DESKS.includes(a.type) ? a.type : 'other',
      name: a.type || 'alt ajan',
      status: mine.some((x) => x.subagent === a.id) ? 'waiting' : a.status === 'completed' ? 'completed' : 'running',
      since: 0,
      tools: a.tools,
      lines: [`${NAMES[s.kind]} #${s.number}`, a.activity],
      approvals: asks(mine.filter((x) => x.subagent === a.id)),
      report: false,
    }));
    return [main, ...helpers];
  });

  return {
    project,
    actors,
    boards: {
      todos: boss?.todos ?? [],
      tasks: actors.filter((a) => a.kind === 'agent').map((a) => ({ name: a.name, desc: a.lines[1] ?? '', status: a.status })),
      git: git && { branch: git.branch, count: git.count, files: git.files },
    },
  };
}
