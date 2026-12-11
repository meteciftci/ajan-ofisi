import assert from 'node:assert';
import { test } from 'node:test';
import { agyModels, codexModels } from './models.ts';

test('agy modelleri efora göre birleşir', () => {
  const list = agyModels('Fetching available models...\nm-high\tM (High)\nm-low\tM (Low)\norkestra\tOrkestra (Neon)\n');
  assert.deepStrictEqual(list, [
    { id: 'm', label: 'M', efforts: ['low', 'high'] },
    { id: 'orkestra', label: 'Orkestra (Neon)', efforts: [] },
  ]);
});

test('codex gizli modelleri listelemez', () => {
  const json = JSON.stringify({ models: [{ slug: 'a', visibility: 'list', supported_reasoning_levels: [{ effort: 'low' }] }, { slug: 'b', visibility: 'hide' }] });
  assert.deepStrictEqual(codexModels(json), [{ id: 'a', label: 'a', efforts: ['low'] }]);
});
