// Her oturumun tek bir xterm'i vardır; görünmese de çıktıyı biriktirir.
import { FitAddon } from '@xterm/addon-fit';
import { Terminal, type ITheme } from '@xterm/xterm';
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

// Arayüz paletiyle aynı aileden iki terminal teması.
const THEMES: Record<'dark' | 'light', ITheme> = {
  dark: {
    background: '#101116',
    foreground: '#dedbe6',
    cursor: '#a99fff',
    cursorAccent: '#101116',
    selectionBackground: '#a99fff40',
    black: '#24252e',
    red: '#ef6b6b',
    green: '#5fcf8a',
    yellow: '#f0b450',
    blue: '#6fa8f5',
    magenta: '#b393f5',
    cyan: '#5cc8d0',
    white: '#cfccd8',
    brightBlack: '#5d5c6b',
    brightRed: '#ff8a85',
    brightGreen: '#7fe0a4',
    brightYellow: '#ffcb70',
    brightBlue: '#92bfff',
    brightMagenta: '#c9b0ff',
    brightCyan: '#7fdde3',
    brightWhite: '#f4f2f8',
  },
  light: {
    background: '#fcfbf9',
    foreground: '#2a2833',
    cursor: '#5b4fd1',
    cursorAccent: '#fcfbf9',
    selectionBackground: '#5b4fd12e',
    black: '#2a2833',
    red: '#c7372f',
    green: '#1f8a4c',
    yellow: '#a8650a',
    blue: '#2a64c4',
    magenta: '#7c45c9',
    cyan: '#13808a',
    white: '#8d8a98',
    brightBlack: '#6b6878',
    brightRed: '#dd4b42',
    brightGreen: '#27a15b',
    brightYellow: '#c27a12',
    brightBlue: '#3b78dc',
    brightMagenta: '#9159dd',
    brightCyan: '#1798a3',
    brightWhite: '#b5b2bf',
  },
};
let theme: ITheme = THEMES.dark;

export function setTerminalTheme(name: 'dark' | 'light') {
  theme = THEMES[name];
  for (const v of views.values()) v.term.options.theme = theme;
}

export function view(id: string): View {
  let found = views.get(id);
  if (!found) {
    const term = new Terminal({
      fontSize: 12.5,
      lineHeight: 1.15,
      fontFamily: 'ui-monospace, "SF Mono", Menlo, Consolas, monospace',
      scrollback: 5000,
      cursorBlink: true,
      cursorStyle: 'bar',
      theme,
    });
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
