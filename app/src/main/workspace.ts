// Ajanları worktree'lerle eşler: nerede açılacağı, ne zaman silineceği.
// Git işlemleri sırayla yürür; tarama yarım bir birleştirmenin üstüne gelmez.
import type { AgentKind, MergeError, Review, Worktree } from '../shared/types.ts';
import type { createAgents } from './agents.ts';
import type { Launch } from './launch.ts';
import type { createStore } from './store.ts';
import { changedFiles, createWorktree, diffWorktree, disposable, mergeWorktree, removeWorktree, targetBranch } from './worktrees.ts';

interface Options {
  store: ReturnType<typeof createStore>;
  agents: Awaited<ReturnType<typeof createAgents>>;
  root: string;
  changed: () => void;
}

export function createWorkspace({ store, agents, root, changed }: Options) {
  let queue: Promise<unknown> = Promise.resolve();
  const serial = <T>(job: () => Promise<T>): Promise<T> => {
    const next = queue.then(job);
    queue = next.catch(() => {});
    return next;
  };
  const find = (id: string) => store.worktrees.find((w) => w.id === id);
  const alive = (tree: Worktree) => agents.sessions().some((s) => s.id === tree.session);
  const forget = (tree: Worktree) => {
    store.worktrees.splice(store.worktrees.indexOf(tree), 1);
    store.save();
  };
  const refresh = async (tree: Worktree) => {
    tree.files = await changedFiles(tree).catch(() => tree.files);
  };

  return {
    // İlk ajan (Müdür) ve düz terminal ana klasörde; ötekiler kendi worktree'sinde.
    start: (project: string, kind: AgentKind, command: Launch, cols: number, rows: number) =>
      serial(async () => {
        const taken = agents.sessions().some((s) => s.project === project && s.kind !== 'shell' && s.status !== 'exited' && !s.worktree);
        const own =
          store.settings.worktrees && kind !== 'shell' && taken
            ? await createWorktree(project, root, kind).catch(() => null)
            : null;
        const id = agents.start(project, kind, command, own?.path ?? project, cols, rows);
        if (own) {
          const session = agents.sessions().find((s) => s.id === id)!;
          session.worktree = own.id;
          store.worktrees.push({ ...own, session: id, files: 0, label: `${command.name} #${session.number}` });
          store.save();
        }
        changed();
        return id;
      }),

    // Açık oturumu olmayan ve kaybedilecek işi kalmayan worktree'ler silinir.
    sweep: () =>
      serial(async () => {
        let touched = false;
        for (const tree of [...store.worktrees]) {
          const before = tree.files;
          await refresh(tree);
          touched ||= before !== tree.files;
          if (alive(tree) || !(await disposable(tree).catch(() => false))) continue;
          await removeWorktree(tree).then(
            () => {
              forget(tree);
              touched = true;
            },
            () => {},
          );
        }
        if (touched) changed();
      }),

    count: (session: string) =>
      serial(async () => {
        const tree = store.worktrees.find((w) => w.session === session);
        if (!tree) return;
        await refresh(tree);
        changed();
      }),

    review: (id: string) =>
      serial(async (): Promise<Review | null> => {
        const tree = find(id);
        if (!tree) return null;
        const files = await diffWorktree(tree);
        tree.files = files.length;
        changed();
        return { target: await targetBranch(tree.project), files };
      }),

    merge: (id: string, message: string) =>
      serial(async (): Promise<MergeError | null> => {
        const tree = find(id);
        if (!tree) return { code: 'failed', detail: '' };
        const error = await mergeWorktree(tree, message);
        if (error) return error;
        agents.close(tree.session);
        await removeWorktree(tree).then(() => forget(tree), () => {});
        changed();
        return null;
      }),

    discard: (id: string) =>
      serial(async () => {
        const tree = find(id);
        if (!tree) return;
        agents.close(tree.session);
        await removeWorktree(tree, true);
        forget(tree);
        changed();
      }),

    // Yapıştırıp Enter'a basılır. Ajan bir izin ya da güven sorusu gösterirken
    // Enter onu onaylayabilir; bu yüzden yalnız "bitti" durumunda yazılır.
    send(id: string, text: string) {
      const session = agents.sessions().find((s) => s.id === id);
      if (!session || !['claude', 'codex', 'agy'].includes(session.kind) || session.status !== 'done') return false;
      const clean = text.replace(/[\x00-\x08\x0b-\x1f\x7f]/g, '').slice(0, 8000);
      agents.input(id, `\x1b[200~${clean}\x1b[201~`);
      setTimeout(() => {
        if (session.status === 'done') agents.input(id, '\r');
      }, 400);
      return true;
    },
  };
}
