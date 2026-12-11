import type { Language, Settings } from '../shared/types.ts';
import type { Texts } from './App.tsx';
import { Icon, Mark } from './Icons.tsx';
import { Tools } from './Tools.tsx';

const LANGUAGES: [Language, string][] = [['tr', 'Türkçe'], ['en', 'English']];

export function Setup({ settings, t }: { settings: Settings; t: Texts }) {
  return (
    <div className="setup">
      <div className="setup-drag drag" />
      <div className="setup-inner">
        <header className="setup-hero">
          <Mark size={44} />
          <h1>{t.setupTitle}</h1>
          <p>{t.setupIntro}</p>
        </header>

        <section className="setup-step">
          <div className="step-head">
            <span className="step-no">1</span>
            <div>
              <h2>{t.language}</h2>
            </div>
            <div className="segmented">
              {LANGUAGES.map(([code, name]) => (
                <button key={code} className={settings.language === code ? 'on' : ''} onClick={() => window.meow.setSettings({ language: code })}>
                  {code === settings.language && <Icon name="globe" size={14} />}
                  {name}
                </button>
              ))}
            </div>
          </div>
        </section>

        <section className="setup-step">
          <div className="step-head">
            <span className="step-no">2</span>
            <div>
              <h2>{t.setupToolsTitle}</h2>
              <p>{t.setupToolsHint}</p>
            </div>
          </div>
          <Tools t={t} />
        </section>

        <footer className="setup-foot">
          <span>{t.setupLater}</span>
          <button className="btn primary large" onClick={() => window.meow.setSettings({ onboarded: true })}>
            {t.continue}
            <Icon name="arrow" size={15} />
          </button>
        </footer>
      </div>
    </div>
  );
}
