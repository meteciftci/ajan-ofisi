import { useEffect, useRef } from 'react';
import type { Approval, Session } from '../shared/types.ts';
import type { Texts } from './App.tsx';
import { view } from './terminals.ts';

export function TerminalHost({ id }: { id: string }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const { term, fit, element } = view(id);
    const node = box.current!;
    node.append(element);
    if (!term.element) term.open(element);
    const resize = () => fit.fit();
    const observer = new ResizeObserver(resize);
    observer.observe(node);
    resize();
    window.meow.resize(id, term.cols, term.rows);
    term.focus();
    return () => {
      observer.disconnect();
      element.remove();
    };
  }, [id]);
  return <div className="terminal" ref={box} />;
}

interface Props {
  session: Session | undefined;
  title: string;
  approvals: Approval[];
  focused: boolean;
  t: Texts;
  onFocus: () => void;
}

export function Pane({ session, title, approvals, focused, t, onFocus }: Props) {
  return (
    <section className={focused ? 'pane focused' : 'pane'} onMouseDown={onFocus}>
      {session ? (
        <>
          <header>
            <b>{title}</b>
            <span className={`status ${session.status}`}>{t[session.status]}</span>
            <button title={t.close} onClick={() => void window.meow.closeSession(session.id)}>
              ✕
            </button>
          </header>
          <TerminalHost key={session.id} id={session.id} />
          {approvals.map((a) => (
            <div className="card" key={a.id}>
              <b>
                {t.approval}: {a.tool}
              </b>
              <code>{a.detail}</code>
              <button onClick={() => window.meow.answer(a.id, 'allow')}>{t.allow}</button>
              <button onClick={() => window.meow.answer(a.id, 'deny')}>{t.deny}</button>
              <button onClick={() => window.meow.answer(a.id, null)}>{t.toTerminal}</button>
            </div>
          ))}
        </>
      ) : (
        <p className="empty">{t.emptyPane}</p>
      )}
    </section>
  );
}
