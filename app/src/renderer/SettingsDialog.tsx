import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Language, Settings } from '../shared/types.ts';
import type { Texts } from './App.tsx';
import { Tools } from './Tools.tsx';

const AGENTS = ['claude', 'codex', 'agy'] as const;

const Field = ({ label, children }: { label: string; children: ReactNode }) => (
  <label className="field">
    <span>{label}</span>
    {children}
  </label>
);

// Yazı alanı odaktan çıkınca ya da Enter ile kaydedilir.
function Text({ value, save, placeholder }: { value: string; save: (v: string) => void; placeholder?: string }) {
  return (
    <input
      type="text"
      key={value}
      defaultValue={value}
      placeholder={placeholder}
      onBlur={(e) => e.target.value !== value && save(e.target.value)}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
    />
  );
}

export function SettingsDialog({ settings, t, onClose }: { settings: Settings; t: Texts; onClose: () => void }) {
  const [tab, setTab] = useState<'agents' | 'tools' | 'notify' | 'look'>('agents');
  const [name, setName] = useState('');
  const [command, setCommand] = useState('');
  const [sound, setSound] = useState(() => localStorage.getItem('sound') === 'on');
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => dialog.current?.showModal(), []);
  const set = (change: Partial<Settings>) => window.meow.setSettings(change);
  const tabs = { agents: t.tabAgents, tools: t.tabTools, notify: t.tabNotify, look: t.tabLook };

  const addCustom = () => {
    if (!name.trim() || !command.trim()) return;
    set({ custom: [...settings.custom, { id: crypto.randomUUID(), name, command }] });
    setName('');
    setCommand('');
  };

  return (
    <dialog ref={dialog} onClose={onClose}>
      <header>
        <b>{t.settings}</b>
        <button onClick={onClose}>✕</button>
      </header>
      <div className="tabs">
        {(Object.keys(tabs) as (keyof typeof tabs)[]).map((key) => (
          <button key={key} className={key === tab ? 'active' : ''} onClick={() => setTab(key)}>
            {tabs[key]}
          </button>
        ))}
      </div>

      {tab === 'agents' && (
        <>
          {AGENTS.map((id) => (
            <Field key={id} label={`${id} ${t.model}`}>
              <Text value={settings.models[id]} placeholder={t.toolDefault} save={(v) => set({ models: { ...settings.models, [id]: v } })} />
            </Field>
          ))}
          <p className="hint-text">{t.modelHint}</p>
          <Field label={t.claudeMode}>
            <select value={settings.claudeMode} onChange={(e) => set({ claudeMode: e.target.value as Settings['claudeMode'] })}>
              <option value="">{t.toolDefault}</option>
              <option value="default">{t.modeDefault}</option>
              <option value="acceptEdits">{t.modeEdits}</option>
              <option value="auto">{t.modeAuto}</option>
              <option value="plan">{t.modePlan}</option>
            </select>
          </Field>
          <Field label={t.gateAgy}>
            <input type="checkbox" checked={settings.gateAgy} onChange={(e) => set({ gateAgy: e.target.checked })} />
          </Field>
          <Field label={t.maxAgents}>
            <input
              type="number"
              min={1}
              max={32}
              key={settings.maxAgents}
              defaultValue={settings.maxAgents}
              onBlur={(e) => set({ maxAgents: Number(e.target.value) })}
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
            />
          </Field>
          <Field label={t.projectRoot}>
            <Text value={settings.projectRoot} save={(v) => set({ projectRoot: v })} />
          </Field>
        </>
      )}

      {tab === 'tools' && (
        <>
          <Tools t={t} />
          <h2>{t.programPath}</h2>
          {AGENTS.map((id) => (
            <Field key={id} label={id}>
              <Text value={settings.paths[id]} placeholder={id} save={(v) => set({ paths: { ...settings.paths, [id]: v } })} />
            </Field>
          ))}
          <h2>{t.customTitle}</h2>
          <p className="hint-text">{t.customHint}</p>
          {settings.custom.map((c) => (
            <div className="tool" key={c.id}>
              <b>{c.name}</b>
              <span className="grow">{c.command}</span>
              <button onClick={() => set({ custom: settings.custom.filter((x) => x.id !== c.id) })}>✕</button>
            </div>
          ))}
          <div className="tool">
            <input placeholder={t.customName} value={name} onChange={(e) => setName(e.target.value)} />
            <input placeholder={t.customCommand} value={command} onChange={(e) => setCommand(e.target.value)} />
            <button onClick={addCustom}>{t.add}</button>
          </div>
        </>
      )}

      {tab === 'notify' && (
        <>
          <Field label={t.notifyApproval}>
            <input type="checkbox" checked={settings.notifyApproval} onChange={(e) => set({ notifyApproval: e.target.checked })} />
          </Field>
          <Field label={t.notifyDone}>
            <input type="checkbox" checked={settings.notifyDone} onChange={(e) => set({ notifyDone: e.target.checked })} />
          </Field>
          <Field label={t.officeSounds}>
            <input
              type="checkbox"
              checked={sound}
              onChange={(e) => {
                setSound(e.target.checked);
                localStorage.setItem('sound', e.target.checked ? 'on' : 'off');
                window.dispatchEvent(new CustomEvent('office:sound', { detail: e.target.checked }));
              }}
            />
          </Field>
        </>
      )}

      {tab === 'look' && (
        <>
          <Field label={t.theme}>
            <select value={settings.theme} onChange={(e) => set({ theme: e.target.value as Settings['theme'] })}>
              <option value="dark">{t.themeDark}</option>
              <option value="light">{t.themeLight}</option>
              <option value="system">{t.themeSystem}</option>
            </select>
          </Field>
          <Field label={t.language}>
            <select value={settings.language} onChange={(e) => set({ language: e.target.value as Language })}>
              <option value="tr">Türkçe</option>
              <option value="en">English</option>
            </select>
          </Field>
          <button onClick={() => (onClose(), set({ onboarded: false }))}>{t.rerunSetup}</button>
        </>
      )}
    </dialog>
  );
}
