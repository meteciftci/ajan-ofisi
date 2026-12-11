// İşe alma penceresindeki model listesi. Codex ve agy kendi listesini verir;
// Claude'un listeleme komutu yok, takma adları her zaman en yeni sürüme gider.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { Hire, ModelOption, Settings } from '../shared/types.ts';
import { binary } from './tools.ts';

const exec = promisify(execFile);
const ORDER = ['low', 'medium', 'high', 'xhigh', 'max', 'ultra'];

const CLAUDE: ModelOption[] = ['fable', 'opus', 'sonnet', 'haiku'].map((id) => ({
  id,
  label: id[0]!.toUpperCase() + id.slice(1),
  efforts: ORDER.slice(0, 5),
}));

export function codexModels(json: string): ModelOption[] {
  return JSON.parse(json)
    .models.filter((m: any) => m.visibility === 'list')
    .map((m: any) => ({ id: m.slug, label: m.display_name || m.slug, efforts: (m.supported_reasoning_levels ?? []).map((l: any) => l.effort) }));
}

// agy'de efor model adının sonundadır: aynı modelin satırları birleştirilir.
export function agyModels(text: string): ModelOption[] {
  const found = new Map<string, ModelOption>();
  for (const line of text.split('\n')) {
    const [id, label] = line.split('\t');
    if (!id || !label) continue;
    const [, base = id.trim(), effort] = id.trim().match(/^(.*)-(low|medium|high|xhigh)$/) ?? [];
    const model = found.get(base) ?? { id: base, label: effort ? label.replace(/\s*\([^()]*\)\s*$/, '') : label.trim(), efforts: [] };
    if (effort) model.efforts = [...model.efforts, effort].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));
    found.set(base, model);
  }
  return [...found.values()];
}

const cache = new Map<string, ModelOption[]>();

export async function listModels(kind: Hire['kind'], paths: Settings['paths']): Promise<ModelOption[]> {
  if (kind === 'claude') return CLAUDE;
  const file = binary(kind, paths);
  const key = `${kind} ${file}`;
  const known = cache.get(key);
  if (known) return known;
  try {
    const { stdout } = await exec(file, kind === 'codex' ? ['debug', 'models'] : ['models'], {
      timeout: 30_000,
      maxBuffer: 10_000_000,
      shell: process.platform === 'win32',
    });
    const list = kind === 'codex' ? codexModels(stdout) : agyModels(stdout);
    if (list.length) cache.set(key, list);
    return list;
  } catch {
    return [];
  }
}
