import { useEffect, useRef, useState } from 'react';
import type { Approval, GitInfo, Session } from '../../shared/types.ts';
import type { Texts } from '../App.tsx';
import { officeData } from './actors.ts';
import './office.css';

declare global {
  interface Window {
    officeActors?: ReturnType<typeof officeData>;
  }
}

type Board = { kind: 'todos' | 'tasks' | 'git' } | { kind: 'report'; id: string };

interface Props {
  visible: boolean;
  project: string | null;
  sessions: Session[];
  approvals: Approval[];
  select: string | null;
  onSelected: () => void;
  onTerminal: (session: string) => void;
  t: Texts;
}

export function Office({ visible, project, sessions, approvals, select, onSelected, onTerminal, t }: Props) {
  const [board, setBoard] = useState<Board | null>(null);
  const [git, setGit] = useState<GitInfo | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const loaded = useRef(false);
  const terminal = useRef(onTerminal);
  terminal.current = onTerminal;

  const data = officeData(project, sessions, approvals, git, t.manager);

  // Sahne ilk gösterimde yüklenir ve bir daha kaldırılmaz.
  useEffect(() => {
    if (!visible || loaded.current) return;
    loaded.current = true;
    void import('./scene.js');
  }, [visible]);

  useEffect(() => {
    window.officeActors = data;
  });

  useEffect(() => {
    setGit(null);
    if (!visible || !project) return;
    let alive = true;
    const refresh = () => void window.meow.git(project).then((next) => alive && setGit(next));
    refresh();
    const timer = setInterval(refresh, 8000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [visible, project]);

  // Soldaki listeden seçilen ajanın kedisine bakılır.
  useEffect(() => {
    if (!select) return;
    const actor = data.actors.find((a) => a.session === select);
    if (actor) window.dispatchEvent(new CustomEvent('office:select', { detail: actor.id }));
    else terminal.current(select);
    onSelected();
  }, [select]);

  useEffect(() => {
    const on = (name: string, fn: (detail: any) => void) => {
      const listener = (e: Event) => fn((e as CustomEvent).detail);
      window.addEventListener(name, listener);
      return () => window.removeEventListener(name, listener);
    };
    const offs = [
      on('office:answer', ({ id, kind }) => window.meow.answer(id, kind === 'allow' ? 'allow' : kind === 'deny' ? 'deny' : null)),
      on('office:terminal', (session) => terminal.current(session)),
      on('office:board', (kind) => setBoard({ kind })),
      on('office:report', (id) => setBoard({ kind: 'report', id })),
    ];
    return () => offs.forEach((off) => off());
  }, []);

  useEffect(() => {
    if (board && !dialog.current?.open) dialog.current?.showModal();
  }, [board]);

  const view = (cmd: string) => window.dispatchEvent(new CustomEvent('office:view', { detail: cmd }));

  let title = '';
  let rows: React.ReactNode = null;
  if (board?.kind === 'todos') {
    title = t.boardTodos;
    rows = data.boards.todos.length
      ? data.boards.todos.map((todo, i) => (
          <p className="row" key={i}>
            {todo.status === 'completed' ? '✔' : todo.status === 'in_progress' ? '▶' : '○'} {todo.content}
          </p>
        ))
      : t.noTodos;
  } else if (board?.kind === 'tasks') {
    title = t.boardTasks;
    rows = data.boards.tasks.length
      ? data.boards.tasks.map((task, i) => (
          <p className="row" key={i}>
            <b>{task.name}</b> <small>{task.desc}</small>
          </p>
        ))
      : t.noTimeline;
  } else if (board?.kind === 'git') {
    title = t.boardGit;
    rows = git ? (
      <>
        <p className="row">
          <b>{git.branch}</b> · {git.count} {t.changes}
        </p>
        {git.files.map((file) => (
          <p className="row tool" key={file}>{file}</p>
        ))}
        {git.commits.map(([hash, subject, when]) => (
          <p className="row" key={hash}>
            {subject}
            <small>{hash} · {when}</small>
          </p>
        ))}
      </>
    ) : (
      t.noGit
    );
  } else if (board?.kind === 'report') {
    const actor = data.actors.find((a) => a.id === board.id);
    title = `${actor?.name ?? ''} · ${t.timeline}`;
    const timeline = sessions.find((s) => s.id === actor?.session)?.timeline ?? [];
    rows = timeline.length
      ? timeline.map((entry, i) => (
          <p className={`row ${entry.kind}`} key={i}>
            {entry.kind !== 'tool' && <small>{entry.kind === 'prompt' ? t.you : t.reply}</small>}
            {entry.text}
          </p>
        ))
      : t.noTimeline;
  }

  return (
    <section id="office" hidden={!visible}>
      <div id="scene">
        <div id="tags" />
      </div>
      <div className="hud view-ctl">
        <button onClick={() => setBoard({ kind: 'todos' })}>{t.boardTodos}</button>
        <button onClick={() => setBoard({ kind: 'tasks' })}>{t.boardTasks}</button>
        <button onClick={() => setBoard({ kind: 'git' })}>{t.boardGit}</button>
        <button onClick={() => view('in')}>+</button>
        <button onClick={() => view('out')}>−</button>
        <button onClick={() => view('home')}>⟲</button>
        <button id="sound" type="button" title={t.soundTitle}>🔊</button>
      </div>
      <div id="empty" className="hud">{t.emptyOffice}</div>
      <aside id="card" className="hud" hidden />
      {board && (
        <dialog ref={dialog} onClose={() => setBoard(null)}>
          <header>
            <b>{title}</b>
            <button onClick={() => setBoard(null)}>✕</button>
          </header>
          <div>{rows}</div>
        </dialog>
      )}
    </section>
  );
}
