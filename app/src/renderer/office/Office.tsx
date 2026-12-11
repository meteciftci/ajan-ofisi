import { useEffect, useRef, useState } from 'react';
import type { Approval, GitInfo, Session } from '../../shared/types.ts';
import type { Texts } from '../App.tsx';
import { Icon, SleepyCat } from '../Icons.tsx';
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
  lang: string;
}

export function Office({ visible, project, sessions, approvals, select, onSelected, onTerminal, t, lang }: Props) {
  const [board, setBoard] = useState<Board | null>(null);
  const [git, setGit] = useState<GitInfo | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const loaded = useRef(false);
  const terminal = useRef(onTerminal);
  terminal.current = onTerminal;

  const data = officeData(project, sessions, approvals, git, t, lang);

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
    if (board && !dialog.current?.open) {
      dialog.current?.showModal();
      dialog.current?.focus();
    }
  }, [board]);

  const view = (cmd: string) => window.dispatchEvent(new CustomEvent('office:view', { detail: cmd }));

  let title = '';
  let rows: React.ReactNode = null;
  if (board?.kind === 'todos') {
    title = t.boardTodos;
    rows = data.boards.todos.length
      ? data.boards.todos.map((todo, i) => (
          <p className={`row todo ${todo.status}`} key={i}>
            <i className="todo-mark">{todo.status === 'completed' && <Icon name="check" size={11} />}</i>
            <span>{todo.content}</span>
          </p>
        ))
      : t.noTodos;
  } else if (board?.kind === 'tasks') {
    title = t.boardTasks;
    rows = data.boards.tasks.length
      ? data.boards.tasks.map((task, i) => (
          <p className="row task" key={i}>
            <i className={`state-dot ${task.status}`} />
            <span>
              <b>{task.name}</b>
              <small>{task.desc}</small>
            </span>
          </p>
        ))
      : t.noTimeline;
  } else if (board?.kind === 'git') {
    title = t.boardGit;
    rows = git ? (
      <>
        <p className="row git-head">
          <Icon name="branch" size={14} />
          <b>{git.branch}</b>
          <span className="chip">{git.count} {t.changes}</span>
        </p>
        {!!git.files.length && (
          <div className="git-files">
            {git.files.map((file) => (
              <p className="row tool" key={file}>{file}</p>
            ))}
          </div>
        )}
        {git.commits.map(([hash, subject, when]) => (
          <p className="row commit" key={hash}>
            <span>{subject}</span>
            <small>
              <code>{hash}</code> · {when}
            </small>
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
  const empty = typeof rows === 'string';

  return (
    <section id="office" hidden={!visible}>
      <div id="scene">
        <div id="tags" />
      </div>
      <div className="hud view-ctl">
        <button className="hud-btn label" onClick={() => setBoard({ kind: 'todos' })}>
          <Icon name="list" size={14} />
          {t.boardTodos}
        </button>
        <button className="hud-btn label" onClick={() => setBoard({ kind: 'tasks' })}>
          <Icon name="tasks" size={14} />
          {t.boardTasks}
        </button>
        <button className="hud-btn label" onClick={() => setBoard({ kind: 'git' })}>
          <Icon name="branch" size={14} />
          {t.boardGit}
        </button>
        <span className="hud-sep" />
        <button className="hud-btn" title={t.zoomIn} onClick={() => view('in')}>
          <Icon name="zoomIn" size={15} />
        </button>
        <button className="hud-btn" title={t.zoomOut} onClick={() => view('out')}>
          <Icon name="zoomOut" size={15} />
        </button>
        <button className="hud-btn" title={t.resetView} onClick={() => view('home')}>
          <Icon name="home" size={15} />
        </button>
        <button id="sound" className="hud-btn" type="button" title={t.soundTitle}>
          <Icon name="sound" size={15} className="icon on-icon" />
          <Icon name="mute" size={15} className="icon off-icon" />
        </button>
      </div>
      <div id="empty" className="hud">
        <SleepyCat size={64} />
        <span>{t.emptyOffice}</span>
      </div>
      <aside id="card" className="hud" hidden />
      {board && (
        <dialog ref={dialog} tabIndex={-1} className="modal board" onClose={() => setBoard(null)}>
          <header className="board-head">
            <Icon name={board.kind === 'todos' ? 'list' : board.kind === 'tasks' ? 'tasks' : board.kind === 'git' ? 'branch' : 'office'} />
            <b>{title}</b>
            <button className="icon-btn" title={t.closeDialog} onClick={() => setBoard(null)}>
              <Icon name="close" />
            </button>
          </header>
          <div className={empty ? 'board-body empty-board' : 'board-body'}>{rows}</div>
        </dialog>
      )}
    </section>
  );
}
