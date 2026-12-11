// Proje listesi ve ayarlar: uygulamanın veri klasöründe tek bir JSON.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import type { Settings, Worktree } from '../shared/types.ts';
import { merge } from './settings.ts';

export function createStore(file: string, language: Settings['language']) {
  let saved: { projects?: string[]; settings?: Partial<Settings>; worktrees?: Worktree[]; autoApprove?: string[] } = {};
  try {
    saved = JSON.parse(readFileSync(file, 'utf8'));
  } catch {}
  const projects = (saved.projects ?? []).filter((p) => existsSync(p));
  let settings = merge(merge({ language }, {}), saved.settings ?? {});
  // Açılışta hiçbir oturum canlı değildir.
  const worktrees = (saved.worktrees ?? []).map((w) => ({ ...w, session: '' }));
  const autoApprove = (saved.autoApprove ?? []).filter((p) => typeof p === 'string');
  const save = () => writeFileSync(file, JSON.stringify({ projects, settings, worktrees, autoApprove }, null, 2), { mode: 0o600 });

  return {
    projects,
    worktrees,
    autoApprove,
    save,
    setAutoApprove(project: string, on: boolean) {
      const i = autoApprove.indexOf(project);
      if (i >= 0) autoApprove.splice(i, 1);
      if (on) autoApprove.push(project);
      save();
    },
    get settings() {
      return settings;
    },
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
      settings = merge(settings, change);
      save();
    },
  };
}
