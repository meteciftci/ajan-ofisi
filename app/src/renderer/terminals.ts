// Her oturumun tek bir xterm'i vardır; görünmese de çıktıyı biriktirir.
import { FitAddon } from '@xterm/addon-fit';
import { Terminal } from '@xterm/xterm';
import type { Api } from '../shared/types.ts';

declare global {
  interface Window {
    meow: Api;
  }
}

interface View {
  term: Terminal;
  fit: FitAddon;
  element: HTMLDivElement;
}

const views = new Map<string, View>();

export function view(id: string): View {
  let found = views.get(id);
  if (!found) {
    const term = new Terminal({ fontSize: 12, fontFamily: 'ui-monospace, Menlo, monospace', scrollback: 5000 });
    const fit = new FitAddon();
    term.loadAddon(fit);
    term.onData((data) => window.meow.input(id, data));
    term.onResize(({ cols, rows }) => window.meow.resize(id, cols, rows));
    const element = document.createElement('div');
    element.className = 'xterm-host';
    found = { term, fit, element };
    views.set(id, found);
  }
  return found;
}

export function drop(keep: Set<string>) {
  for (const [id, v] of views) {
    if (keep.has(id)) continue;
    v.term.dispose();
    v.element.remove();
    views.delete(id);
  }
}

window.meow.onData((id, data) => view(id).term.write(data));
