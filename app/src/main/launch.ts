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

export function launch(
  kind: AgentKind,
  custom: string,
  settings: Settings,
  hooks: Record<'claude' | 'codex' | 'agy', string[]>,
  { tools = [], task = '' }: { tools?: string[]; task?: string } = {},
): Launch | null {
  // İlk görev argüman olarak verilir; terminale yazılsaydı bir güven sorusunu yanıtlayabilirdi.
  const first = task ? ['--', task] : [];
  const model = (flag: string, value: string) => (value ? [flag, value] : []);
  if (kind === 'shell') return { name: '', file: shell(), args: WIN ? [] : ['-l'] };
  if (kind === 'custom') {
    const tool = settings.custom.find((c) => c.id === custom);
    return tool ? { name: tool.name, ...inShell(tool.command) } : null;
  }
  const file = binary(kind, settings.paths);
  if (kind === 'claude') {
    const mode = settings.claudeMode ? ['--permission-mode', settings.claudeMode] : [];
    return { name: 'Claude', file, args: [...hooks.claude, ...tools, ...model('--model', settings.models.claude), ...mode, ...first] };
  }
  if (kind === 'codex') return { name: 'Codex', file, args: [...hooks.codex, ...tools, ...model('-m', settings.models.codex), ...first] };
  if (kind === 'agy') return { name: 'agy', file, args: [...hooks.agy, ...tools, ...model('--model', settings.models.agy), ...(task ? ['--prompt-interactive', task] : [])] };
  return null;
}
