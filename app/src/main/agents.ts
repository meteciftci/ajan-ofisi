// Ajan terminalleri ve kancaların konuştuğu yerel sunucu.
import { randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import * as pty from 'node-pty';
import type { AgentKind, Approval, Decision, Session } from '../shared/types.ts';
import type { Launch } from './launch.ts';
import { WAIT_SECONDS, describe, needsAnswer, record, reply } from './hooks.ts';

interface Options {
  // Müdür'ün MCP istekleri; cevap yoksa null.
  mcp: (session: Session, message: unknown) => Promise<object | null>;
  // Terminal süreci gerçekten kapandığında.
  exited: (id: string) => void;
  finished: (session: Session) => void;
  gateAgy: () => boolean;
  changed: () => void;
  data: (id: string, data: string) => void;
  asked: (session: Session, approval: Approval) => void;
}

// Uygulamayı açan Claude oturumundan miras kalan kimlik değişkenleri ajana geçmesin.
const cleanEnv = () =>
  Object.fromEntries(Object.entries(process.env).filter(([k]) => k === 'CLAUDE_CONFIG_DIR' || !/^(CLAUDE|ANTHROPIC)/.test(k)));

export async function createAgents({ mcp, exited, finished, gateAgy, changed, data, asked }: Options) {
  const token = randomBytes(24).toString('hex');
  const sessions = new Map<string, Session>();
  const terminals = new Map<string, pty.IPty>();
  const pending = new Map<string, Approval & { done: (decision?: Decision) => void }>();
  let count = 0;

  const server = createServer((req, res) => {
    const session = sessions.get(String(req.headers['x-session']));
    if (req.headers['x-token'] !== token || !session) return void res.writeHead(403).end();
    if (req.method !== 'POST') return void res.writeHead(405).end();
    let body = '';
    req.on('data', (c) => {
      body += c;
      if (body.length > 5_000_000) req.destroy();
    });
    req.on('end', () => {
      let payload: any = {};
      try {
        payload = JSON.parse(body);
      } catch {}
      const event = req.url!.slice(1);
      if (event === 'mcp') {
        if (!session.lead) return void res.writeHead(403).end();
        return void mcp(session, payload).then((answer) =>
          answer ? res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(answer)) : res.writeHead(202).end(),
        );
      }
      const wait = needsAnswer(session.kind, event, describe(session.kind, event, payload).tool, gateAgy());
      const info = record(session, event, payload, wait);
      if (event === 'Stop') finished(session);
      if (!wait) {
        res.end(reply(session.kind, event));
        return changed();
      }

      const subagent = session.subagents.find((a) => a.id === payload.agent_id)?.id;
      const approval = { id: randomBytes(8).toString('hex'), session: session.id, subagent, tool: info.tool, detail: info.detail };
      const done = (decision: Decision = null) => {
        if (!pending.delete(approval.id)) return;
        clearTimeout(timer);
        if (!res.destroyed) res.end(reply(session.kind, event, decision));
        if (session.status === 'waiting') session.status = 'working';
        changed();
      };
      const timer = setTimeout(done, WAIT_SECONDS * 1000);
      pending.set(approval.id, { ...approval, done });
      res.on('close', () => done()); // araç kancayı kendisi kapattıysa kart kalmasın
      asked(session, approval);
      changed();
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  function release(id: string) {
    for (const p of [...pending.values()]) if (p.session === id) p.done();
  }

  const newId = () => randomBytes(8).toString('hex');

  return {
    url,
    token,
    newId,
    // Uygulamanın kendi onay kartı (kancadan gelmeyen).
    ask(session: Session, tool: string, detail: string, answer: (allowed: boolean) => void) {
      const approval = { id: newId(), session: session.id, app: true, tool, detail };
      const done = (decision: Decision = null) => {
        if (!pending.delete(approval.id)) return;
        clearTimeout(timer);
        answer(decision === 'allow');
        changed();
      };
      const timer = setTimeout(done, WAIT_SECONDS * 1000);
      pending.set(approval.id, { ...approval, done });
      asked(session, approval);
      changed();
    },
    sessions: () => [...sessions.values()],
    approvals: (): Approval[] => [...pending.values()].map(({ done, ...rest }) => rest),

    start(project: string, kind: AgentKind, { name, file, args }: Launch, cwd: string, cols: number, rows: number, id = newId()) {
      const term = pty.spawn(file, args, {
        name: 'xterm-256color',
        cols,
        rows,
        cwd,
        env: { ...cleanEnv(), MEOW_URL: url, MEOW_TOKEN: token, MEOW_SESSION: id },
      });
      // Codex ve agy ilk mesaja kadar olay göndermez: başlangıç durumu "hazır".
      sessions.set(id, {
        id, kind, name, project, number: project ? ++count : 0, status: 'ready', activity: '',
        since: 0, tools: 0, timeline: [], todos: [], subagents: [],
      });
      terminals.set(id, term);
      term.onData((chunk) => data(id, chunk));
      term.onExit(() => {
        terminals.delete(id);
        release(id);
        const session = sessions.get(id);
        if (session) session.status = 'exited';
        changed();
        exited(id);
      });
      changed();
      return id;
    },

    close(id: string) {
      release(id);
      sessions.delete(id);
      terminals.get(id)?.kill();
      terminals.delete(id);
      changed();
    },

    input: (id: string, text: string) => terminals.get(id)?.write(text),
    resize: (id: string, cols: number, rows: number) => {
      if (cols > 0 && rows > 0) terminals.get(id)?.resize(cols, rows);
    },
    answer: (approval: string, decision: Decision) => pending.get(approval)?.done(decision),

    // Terminaller kapanmadan çıkılırsa node-pty süreci çökertir; kapanışları beklenir.
    async dispose() {
      for (const p of [...pending.values()]) p.done();
      const exits = [...terminals.values()].map((term) => new Promise<void>((resolve) => term.onExit(() => resolve())));
      for (const term of terminals.values()) term.kill();
      server.close();
      let timer: NodeJS.Timeout | undefined;
      await Promise.race([Promise.all(exits), new Promise((resolve) => (timer = setTimeout(resolve, 3000)))]);
      clearTimeout(timer);
    },
  };
}
