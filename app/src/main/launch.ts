// Ayarlardan her ajanın komut satırı.
import type { AgentKind, Settings } from '../shared/types.ts';
import { binary } from './tools.ts';

export interface Launch {
  name: string;
  file: string;
  args: string[];
}

const WIN = process.platform === 'win32';
const shell = () => (WIN ? 'powershell.exe' : process.env.SHELL || '/bin/zsh');
export const inShell = (command: string) => ({ file: shell(), args: WIN ? ['-Command', command] : ['-ilc', command] });

export function launch(kind: AgentKind, custom: string, settings: Settings, hooks: Record<'claude' | 'codex' | 'agy', string[]>): Launch | null {
  const model = (flag: string, value: string) => (value ? [flag, value] : []);
  if (kind === 'shell') return { name: '', file: shell(), args: WIN ? [] : ['-l'] };
  if (kind === 'custom') {
    const tool = settings.custom.find((c) => c.id === custom);
    return tool ? { name: tool.name, ...inShell(tool.command) } : null;
  }
  const file = binary(kind, settings.paths);
  if (kind === 'claude') {
    const mode = settings.claudeMode ? ['--permission-mode', settings.claudeMode] : [];
    return { name: 'Claude', file, args: [...hooks.claude, ...model('--model', settings.models.claude), ...mode] };
  }
  if (kind === 'codex') return { name: 'Codex', file, args: [...hooks.codex, ...model('-m', settings.models.codex)] };
  if (kind === 'agy') return { name: 'agy', file, args: [...hooks.agy, ...model('--model', settings.models.agy)] };
  return null;
}
