// Proje listesi ve ayarlar: uygulamanın veri klasöründe tek bir JSON.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import type { Settings } from '../shared/types.ts';

export function createStore(file: string, language: Settings['language']) {
  let saved: { projects?: string[]; settings?: Partial<Settings> } = {};
  try {
    saved = JSON.parse(readFileSync(file, 'utf8'));
  } catch {}
  const projects = (saved.projects ?? []).filter((p) => existsSync(p));
  const settings: Settings = { language, gateAgy: true, ...saved.settings };
  const save = () => writeFileSync(file, JSON.stringify({ projects, settings }, null, 2), { mode: 0o600 });

  return {
    projects,
    settings,
    add(project: string) {
      if (!projects.includes(project)) projects.push(project);
      save();
    },
    remove(project: string) {
      const i = projects.indexOf(project);
      if (i >= 0) projects.splice(i, 1);
      save();
    },
    update(change: Partial<Settings>) {
      if (change.language === 'tr' || change.language === 'en') settings.language = change.language;
      if (typeof change.gateAgy === 'boolean') settings.gateAgy = change.gateAgy;
      save();
    },
  };
}
