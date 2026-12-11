import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Language, Settings } from '../shared/types.ts';
import type { Texts } from './App.tsx';
import { Icon, type IconName } from './Icons.tsx';
import { Logo } from './Logos.tsx';
import { Tools } from './Tools.tsx';

const AGENTS = ['claude', 'codex', 'agy'] as const;
const AGENT_NAMES = { claude: 'Claude Code', codex: 'Codex', agy: 'agy' };

const AgentLabel = ({ id, suffix }: { id: keyof typeof AGENT_NAMES; suffix?: string }) => (
  <span className="with-logo">
    <Logo kind={id} />
    {AGENT_NAMES[id]} {suffix}
  </span>
);

const Field = ({ label, hint, children }: { label: ReactNode; hint?: string; children: ReactNode }) => (
  <label className="field">
    <span className="field-label">
      {label}
      {hint && <small>{hint}</small>}
    </span>
    <span className="field-control">{children}</span>
  </label>
);

const Switch = ({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) => (
  <input type="checkbox" role="switch" className="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
);

// Yazı alanı odaktan çıkınca ya da Enter ile kaydedilir.
function Text({ value, save, placeholder, mono }: { value: string; save: (v: string) => void; placeholder?: string; mono?: boolean }) {
  return (
    <input
      type="text"
      className={mono ? 'input mono' : 'input'}
      key={value}
      defaultValue={value}
      placeholder={placeholder}
      spellCheck={false}
      onBlur={(e) => e.target.value !== value && save(e.target.value)}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
    />
  );
}

type Tab = 'agents' | 'tools' | 'notify' | 'look';
const ICONS: Record<Tab, IconName> = { agents: 'bot', tools: 'wrench', notify: 'bell', look: 'palette' };

export function SettingsDialog({ settings, t, onClose }: { settings: Settings; t: Texts; onClose: () => void }) {
  const [tab, setTab] = useState<Tab>('agents');
  const [name, setName] = useState('');
  const [command, setCommand] = useState('');
  const [sound, setSound] = useState(() => localStorage.getItem('sound') === 'on');
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
    dialog.current?.focus();
  }, []);
  const set = (change: Partial<Settings>) => window.meow.setSettings(change);
  const tabs: Record<Tab, string> = { agents: t.tabAgents, tools: t.tabTools, notify: t.tabNotify, look: t.tabLook };

  const addCustom = () => {
    if (!name.trim() || !command.trim()) return;
    set({ custom: [...settings.custom, { id: crypto.randomUUID(), name, command }] });
    setName('');
    setCommand('');
  };

  return (
    <dialog ref={dialog} tabIndex={-1} className="modal settings" onClose={onClose}>
      <nav className="settings-nav">
        <h1>{t.settings}</h1>
        {(Object.keys(tabs) as Tab[]).map((key) => (
          <button key={key} className={key === tab ? 'nav-item on' : 'nav-item'} onClick={() => setTab(key)}>
            <Icon name={ICONS[key]} />
            {tabs[key]}
          </button>
        ))}
      </nav>

      <div className="settings-body">
        <header className="settings-head">
          <h2>{tabs[tab]}</h2>
          <button className="icon-btn" title={t.closeDialog} onClick={onClose}>
            <Icon name="close" />
          </button>
        </header>

        <div className="settings-scroll">
          {tab === 'agents' && (
            <>
              <section className="panel">
                <h3>{t.modelsTitle}</h3>
                {AGENTS.map((id) => (
                  <Field key={id} label={<AgentLabel id={id} suffix={t.model} />}>
                    <Text mono value={settings.models[id]} placeholder={t.toolDefault} save={(v) => set({ models: { ...settings.models, [id]: v } })} />
                  </Field>
                ))}
                <p className="panel-note">{t.modelHint}</p>
              </section>
              <section className="panel">
                <h3>{t.behaviourTitle}</h3>
                <Field label={t.claudeMode}>
                  <select className="input" value={settings.claudeMode} onChange={(e) => set({ claudeMode: e.target.value as Settings['claudeMode'] })}>
                    <option value="">{t.toolDefault}</option>
                    <option value="default">{t.modeDefault}</option>
                    <option value="acceptEdits">{t.modeEdits}</option>
                    <option value="auto">{t.modeAuto}</option>
                    <option value="plan">{t.modePlan}</option>
                  </select>
                </Field>
                <Field label={t.gateAgy}>
                  <Switch checked={settings.gateAgy} onChange={(v) => set({ gateAgy: v })} />
                </Field>
                <Field label={t.maxAgents}>
                  <input
                    type="number"
                    className="input narrow"
                    min={1}
                    max={32}
                    key={settings.maxAgents}
                    defaultValue={settings.maxAgents}
                    onBlur={(e) => set({ maxAgents: Number(e.target.value) })}
                    onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                  />
                </Field>
                <Field label={t.projectRoot}>
                  <Text mono value={settings.projectRoot} save={(v) => set({ projectRoot: v })} />
                </Field>
              </section>
            </>
          )}

          {tab === 'tools' && (
            <>
              <section className="panel">
                <h3>{t.toolsTitle}</h3>
                <Tools t={t} />
              </section>
              <section className="panel">
                <h3>{t.programPath}</h3>
                {AGENTS.map((id) => (
                  <Field key={id} label={<AgentLabel id={id} />}>
                    <Text mono value={settings.paths[id]} placeholder={id} save={(v) => set({ paths: { ...settings.paths, [id]: v } })} />
                  </Field>
                ))}
              </section>
              <section className="panel">
                <h3>{t.customTitle}</h3>
                <p className="panel-note">{t.customHint}</p>
                {settings.custom.map((c) => (
                  <div className="custom-row" key={c.id}>
                    <i className="kind-dot" data-kind="custom" />
                    <b>{c.name}</b>
                    <code>{c.command}</code>
                    <button className="icon-btn" title={t.remove} onClick={() => set({ custom: settings.custom.filter((x) => x.id !== c.id) })}>
                      <Icon name="close" size={13} />
                    </button>
                  </div>
                ))}
                <div className="custom-add">
                  <input className="input" placeholder={t.customName} value={name} onChange={(e) => setName(e.target.value)} />
                  <input
                    className="input mono"
                    placeholder={t.customCommand}
                    value={command}
                    spellCheck={false}
                    onChange={(e) => setCommand(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && addCustom()}
                  />
                  <button className="btn" disabled={!name.trim() || !command.trim()} onClick={addCustom}>
                    <Icon name="plus" size={14} />
                    {t.add}
                  </button>
                </div>
              </section>
            </>
          )}

          {tab === 'notify' && (
            <section className="panel">
              <Field label={t.notifyApproval} hint={t.notifyApprovalHint}>
                <Switch checked={settings.notifyApproval} onChange={(v) => set({ notifyApproval: v })} />
              </Field>
              <Field label={t.notifyDone} hint={t.notifyDoneHint}>
                <Switch checked={settings.notifyDone} onChange={(v) => set({ notifyDone: v })} />
              </Field>
              <Field label={t.officeSounds} hint={t.officeSoundsHint}>
                <Switch
                  checked={sound}
                  onChange={(v) => {
                    setSound(v);
                    localStorage.setItem('sound', v ? 'on' : 'off');
                    window.dispatchEvent(new CustomEvent('office:sound', { detail: v }));
                  }}
                />
              </Field>
            </section>
          )}

          {tab === 'look' && (
            <>
              <section className="panel">
                <h3>{t.theme}</h3>
                <div className="theme-pick">
                  {(['dark', 'light', 'system'] as const).map((th) => (
                    <button key={th} className={settings.theme === th ? 'theme-card on' : 'theme-card'} onClick={() => set({ theme: th })}>
                      <span className={`swatch ${th}`}>
                        <i />
                        <i />
                      </span>
                      {th === 'dark' ? t.themeDark : th === 'light' ? t.themeLight : t.themeSystem}
                    </button>
                  ))}
                </div>
              </section>
              <section className="panel">
                <Field label={t.language}>
                  <select className="input" value={settings.language} onChange={(e) => set({ language: e.target.value as Language })}>
                    <option value="tr">Türkçe</option>
                    <option value="en">English</option>
                  </select>
                </Field>
                <div className="field">
                  <span className="field-label">
                    {t.rerunSetup}
                    <small>{t.rerunSetupHint}</small>
                  </span>
                  <span className="field-control">
                    <button className="btn" onClick={() => (onClose(), set({ onboarded: false }))}>
                      <Icon name="external" size={14} />
                      {t.open}
                    </button>
                  </span>
                </div>
              </section>
            </>
          )}
        </div>
      </div>
    </dialog>
  );
}
