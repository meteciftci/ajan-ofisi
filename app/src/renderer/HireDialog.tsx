import { useEffect, useRef, useState } from 'react';
import type { Hire, ModelOption, Settings } from '../shared/types.ts';
import type { Texts } from './App.tsx';
import { Logo } from './Logos.tsx';

const AGENTS = [['claude', 'Claude Code'], ['codex', 'Codex'], ['agy', 'Antigravity']] as const;
// Model seçilmediğinde sunulan eforlar.
const DEFAULT_EFFORTS: Record<Hire['kind'], string[]> = {
  claude: ['low', 'medium', 'high', 'xhigh', 'max'],
  codex: ['low', 'medium', 'high', 'xhigh'],
  agy: ['low', 'medium', 'high'],
};

interface Props {
  settings: Settings;
  t: Texts;
  onHire: (choice: Hire) => void;
  onClose: () => void;
}

export function HireDialog({ settings, t, onHire, onClose }: Props) {
  const [choice, setChoice] = useState<Hire>(settings.manager);
  const [models, setModels] = useState<ModelOption[] | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => dialog.current?.showModal(), []);
  useEffect(() => {
    let live = true;
    setModels(null);
    void window.meow.models(choice.kind).then((list) => live && setModels(list));
    return () => void (live = false);
  }, [choice.kind]);

  const model = models?.find((m) => m.id === choice.model);
  const efforts = model ? model.efforts : DEFAULT_EFFORTS[choice.kind];
  // agy'de seçilen modelin eforu adının parçasıdır, boş bırakılamaz.
  const needsEffort = choice.kind === 'agy' && !!model?.efforts.length;

  const pickModel = (id: string) => {
    const next = models?.find((m) => m.id === id);
    const allowed = next ? next.efforts : DEFAULT_EFFORTS[choice.kind];
    let effort = allowed.includes(choice.effort) ? choice.effort : '';
    if (!effort && choice.kind === 'agy' && next?.efforts.length) effort = next.efforts.includes('high') ? 'high' : next.efforts[0]!;
    setChoice({ ...choice, model: id, effort });
  };

  return (
    <dialog ref={dialog} className="modal hire" onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onHire(choice);
        }}
      >
        <h2>{t.hireManager}</h2>
        <p className="panel-note">{t.hireHint}</p>

        <div className="hire-tools" role="radiogroup">
          {AGENTS.map(([kind, name]) => (
            <button
              key={kind}
              type="button"
              role="radio"
              aria-checked={choice.kind === kind}
              className={choice.kind === kind ? 'hire-tool on' : 'hire-tool'}
              data-kind={kind}
              onClick={() => choice.kind !== kind && setChoice({ ...choice, kind, model: '', effort: '' })}
            >
              <Logo kind={kind} size={22} />
              {name}
            </button>
          ))}
        </div>

        <label className="field">
          <span className="field-label">{t.modelLabel}</span>
          <select className="input" name="model" value={choice.model} onChange={(e) => pickModel(e.target.value)}>
            <option value="">{models ? t.toolDefault : t.loading}</option>
            {/* Liste gelmeden de kayıtlı seçim görünür. */}
            {choice.model && !model && <option value={choice.model}>{choice.model}</option>}
            {models?.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span className="field-label">{t.effort}</span>
          <select className="input" name="effort" value={choice.effort} disabled={!efforts.length} onChange={(e) => setChoice({ ...choice, effort: e.target.value })}>
            {!needsEffort && <option value="">{t.toolDefault}</option>}
            {efforts.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        </label>
        {choice.kind === 'claude' && (
          <label className="field">
            <span className="field-label">{t.claudeMode}</span>
            <select className="input" name="mode" value={choice.mode} onChange={(e) => setChoice({ ...choice, mode: e.target.value as Hire['mode'] })}>
              <option value="">{t.toolDefault}</option>
              <option value="default">{t.modeDefault}</option>
              <option value="acceptEdits">{t.modeEdits}</option>
              <option value="auto">{t.modeAuto}</option>
              <option value="plan">{t.modePlan}</option>
            </select>
          </label>
        )}

        <footer className="hire-foot">
          <button type="button" className="btn ghost" onClick={onClose}>
            {t.cancel}
          </button>
          <button type="submit" className="btn primary">
            {t.hire}
          </button>
        </footer>
      </form>
    </dialog>
  );
}
