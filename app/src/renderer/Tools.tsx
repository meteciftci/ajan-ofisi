// Araç denetimi, kurulum ve giriş: hem ilk açılışta hem ayarlarda kullanılır.
import { useCallback, useEffect, useState } from 'react';
import type { ToolId, ToolStatus } from '../shared/types.ts';
import type { Texts } from './App.tsx';
import { TerminalHost } from './Pane.tsx';

const NAMES: Record<ToolId, string> = { claude: 'Claude Code', codex: 'Codex', agy: 'Antigravity (agy)', git: 'git' };

export function Tools({ t }: { t: Texts }) {
  const [tools, setTools] = useState<ToolStatus[] | null>(null);
  const [terminal, setTerminal] = useState<string | null>(null);

  const refresh = useCallback(() => {
    setTools(null);
    void window.meow.checkTools().then(setTools);
  }, []);
  useEffect(refresh, [refresh]);

  // Terminal bırakılınca ya da ekran kapanınca kurulum süreci de kapanır.
  useEffect(() => () => void (terminal && window.meow.closeSession(terminal)), [terminal]);

  const run = async (tool: ToolId, action: 'install' | 'login') => setTerminal(await window.meow.runSetup(tool, action, 90, 14));

  return (
    <>
      {!tools && <p className="hint-text">{t.checking}</p>}
      {tools?.map((tool) => (
        <div className="tool" key={tool.id}>
          <b>{NAMES[tool.id]}</b>
          <span className={`status ${tool.installed ? 'done' : ''}`}>{tool.installed ? t.installed : t.missing}</span>
          {tool.loggedIn !== null && (
            <span className={`status ${tool.loggedIn ? 'done' : 'waiting'}`}>{tool.loggedIn ? t.loggedIn : t.loggedOut}</span>
          )}
          <span className="grow">{tool.version}</span>
          {!tool.installed && <button onClick={() => void run(tool.id, 'install')}>{t.install}</button>}
          {tool.installed && tool.login && !tool.loggedIn && <button onClick={() => void run(tool.id, 'login')}>{t.login}</button>}
          {!tool.installed && <code>{tool.install}</code>}
          {tool.installed && tool.login && !tool.loggedIn && <code>{tool.login}</code>}
        </div>
      ))}
      {terminal && (
        <>
          <div className="setup-terminal">
            <TerminalHost id={terminal} />
          </div>
          <button onClick={() => (setTerminal(null), refresh())}>{t.closeTerminal}</button>{' '}
        </>
      )}
      <button onClick={refresh} disabled={!tools}>
        {t.recheck}
      </button>
    </>
  );
}
