import type { Language, Settings } from '../shared/types.ts';
import type { Texts } from './App.tsx';
import { Tools } from './Tools.tsx';

export function Setup({ settings, t }: { settings: Settings; t: Texts }) {
  return (
    <div className="setup">
      <div>
        <h1>{t.setupTitle}</h1>
        <p>{t.setupIntro}</p>
        <p>
          <select value={settings.language} onChange={(e) => window.meow.setSettings({ language: e.target.value as Language })}>
            <option value="tr">Türkçe</option>
            <option value="en">English</option>
          </select>
        </p>
        <Tools t={t} />
        <p>
          <button className="active" onClick={() => window.meow.setSettings({ onboarded: true })}>
            {t.continue}
          </button>
        </p>
      </div>
    </div>
  );
}
