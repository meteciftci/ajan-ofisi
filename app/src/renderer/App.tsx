import { useEffect, useState } from 'react';
import { type AgentKind, type Language, type Session, type State } from '../shared/types.ts';
import en from './locales/en.json';
import tr from './locales/tr.json';
import { Office } from './office/Office.tsx';
import { Pane } from './Pane.tsx';
import { SettingsDialog } from './SettingsDialog.tsx';
import { Setup } from './Setup.tsx';
import { drop, view } from './terminals.ts';

export type Texts = typeof en;
const TEXTS: Record<Language, Texts> = { en, tr };
const BUILTIN = [['claude', 'Claude'], ['codex', 'Codex'], ['agy', 'agy']] as const;
const LAYOUTS = [1, 2, 4];

const baseName = (dir: string) => dir.split(/[\\/]/).filter(Boolean).at(-1) ?? dir;

interface Panes {
  slots: (string | null)[];
  focus: number;
}
const EMPTY: Panes = { slots: [null, null, null, null], focus: 0 };

export function App() {
  const [state, setState] = useState<State | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [layout, setLayout] = useState(1);
  const [mode, setMode] = useState(() => (localStorage.getItem('mode') === 'office' ? 'office' : 'terminal'));
  const [cat, setCat] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [notice, setNotice] = useState('');
  const [panes, setPanes] = useState<Record<string, Panes>>({});

  useEffect(() => {
    const off = window.meow.onState((next) => setState(next));
    void window.meow.getState().then(setState);
    return off;
  }, []);

  const theme = state?.settings.theme;
  useEffect(() => {
    if (!theme) return;
    const media = matchMedia('(prefers-color-scheme: light)');
    const apply = () => (document.documentElement.dataset.theme = theme === 'system' ? (media.matches ? 'light' : 'dark') : theme);
    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [theme]);

  useEffect(() => {
    if (state) drop(new Set(state.sessions.map((s) => s.id)));
  }, [state]);

  if (!state) return null;
  const t = TEXTS[state.settings.language];
  const project = selected && state.projects.includes(selected) ? selected : (state.projects[0] ?? null);
  const sessions = state.sessions.filter((s) => s.project === project);
  const current = (project && panes[project]) || EMPTY;
  const focus = Math.min(current.focus, layout - 1);
  const title = (s: Session) => `${s.name || t.shell} #${s.number}`;
  const waiting = (dir: string) => state.approvals.some((a) => state.sessions.find((s) => s.id === a.session)?.project === dir);

  // Oturumu odaktaki bölmeye koyar; başka bölmedeyse oradan alır.
  const place = (dir: string, id: string, slot: number) =>
    setPanes((all) => {
      const slots = (all[dir] ?? EMPTY).slots.map((s) => (s === id ? null : s));
      slots[slot] = id;
      return { ...all, [dir]: { slots, focus: slot } };
    });

  const show = (id: string) => {
    const at = current.slots.indexOf(id);
    if (at >= 0 && at < layout) setPanes((all) => ({ ...all, [project!]: { ...current, focus: at } }));
    else place(project!, id, focus);
    view(id).term.focus();
  };

  const switchMode = (next: string) => {
    localStorage.setItem('mode', next);
    setMode(next);
  };
  const openTerminal = (id: string) => {
    switchMode('terminal');
    show(id);
  };

  const start = async (kind: AgentKind, custom = '') => {
    const free = current.slots.slice(0, layout).findIndex((id) => !sessions.some((s) => s.id === id));
    const id = await window.meow.startSession(project!, kind, custom, 80, 24);
    setNotice(id ? '' : t.limitReached);
    if (id) place(project!, id, free >= 0 ? free : focus);
  };

  return (
    <div className="app">
      <aside>
        <div className="modes">
          {(['office', 'terminal'] as const).map((m) => (
            <button key={m} className={m === mode ? 'active' : ''} onClick={() => switchMode(m)}>
              {m === 'office' ? t.office : t.shell}
            </button>
          ))}
        </div>
        <h2>{t.projects}</h2>
        <ul>
          {state.projects.map((dir) => (
            <li key={dir} className={dir === project ? 'active' : ''}>
              <button className="item" title={dir} onClick={() => setSelected(dir)}>
                {baseName(dir)}
                {waiting(dir) && <span className="status waiting">!</span>}
              </button>
              <button
                title={t.removeProject}
                onClick={() => confirm(t.confirmRemove) && void window.meow.removeProject(dir)}
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
        <button onClick={() => void window.meow.addProject().then((dir) => dir && setSelected(dir))}>{t.addProject}</button>

        {project && (
          <>
            <h2>{t.agents}</h2>
            <div className="new">
              {BUILTIN.map(([kind, name]) => (
                <button key={kind} onClick={() => void start(kind)}>
                  + {name}
                </button>
              ))}
              {state.settings.custom.map((c) => (
                <button key={c.id} title={c.command} onClick={() => void start('custom', c.id)}>
                  + {c.name}
                </button>
              ))}
              <button onClick={() => void start('shell')}>+ {t.shell}</button>
            </div>
            {notice && <small className="notice">{notice}</small>}
            <ul className="sessions">
              {sessions.map((s) => (
                <li key={s.id} className={current.slots.slice(0, layout).includes(s.id) ? 'active' : ''}>
                  <button className="item" onClick={() => (mode === 'office' ? setCat(s.id) : show(s.id))}>
                    {title(s)}
                    <span className={`status ${s.status}`}>{t[s.status]}</span>
                    <small>{s.activity}</small>
                  </button>
                </li>
              ))}
              {!sessions.length && <li className="empty">{t.noAgents}</li>}
            </ul>
          </>
        )}

        <footer>
          <button onClick={() => setSettingsOpen(true)}>⚙ {t.settings}</button>
        </footer>
      </aside>

      <main>
        <Office
          visible={mode === 'office'}
          project={project}
          sessions={sessions}
          approvals={state.approvals}
          select={cat}
          onSelected={() => setCat(null)}
          onTerminal={openTerminal}
          t={t}
        />
        {mode === 'office' ? null : project ? (
          <>
            <nav>
              <span title={project}>{project}</span>
              {t.layout}
              {LAYOUTS.map((n) => (
                <button key={n} className={n === layout ? 'active' : ''} onClick={() => setLayout(n)}>
                  {n}
                </button>
              ))}
            </nav>
            <div className={`grid g${layout}`}>
              {Array.from({ length: layout }, (_, i) => {
                const session = sessions.find((s) => s.id === current.slots[i]);
                return (
                  <Pane
                    key={`${project}-${i}`}
                    session={session}
                    title={session ? title(session) : ''}
                    approvals={state.approvals.filter((a) => a.session === session?.id)}
                    focused={layout > 1 && i === focus}
                    t={t}
                    onFocus={() => setPanes((all) => ({ ...all, [project]: { ...current, focus: i } }))}
                  />
                );
              })}
            </div>
          </>
        ) : (
          <p className="empty">{t.welcome}</p>
        )}
      </main>
      {settingsOpen && <SettingsDialog settings={state.settings} t={t} onClose={() => setSettingsOpen(false)} />}
      {!state.settings.onboarded && <Setup settings={state.settings} t={t} />}
    </div>
  );
}
