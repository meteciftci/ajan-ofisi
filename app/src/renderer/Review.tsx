// Bir worktree'nin farkı: satıra yorum, ana dala alma, atma.
import { Confirm } from './Confirm.tsx';
import { useCallback, useEffect, useState } from 'react';
import type { DiffLine, MergeError, Review, Session, Worktree } from '../shared/types.ts';
import type { Texts } from './App.tsx';
import { Icon } from './Icons.tsx';

interface Comment {
  file: string;
  line: number;
  code: string;
  text: string;
}

interface Props {
  tree: Worktree;
  session: Session | undefined;
  t: Texts;
  onClose: () => void;
}

export function ReviewView({ tree, session, t, onClose }: Props) {
  const [review, setReview] = useState<Review | null>(null);
  const [comments, setComments] = useState<Record<string, Comment>>({});
  const [message, setMessage] = useState('');
  const [error, setError] = useState<MergeError | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => void window.meow.review(tree.id).then(setReview), [tree.id]);
  // Ajan her bitirdiğinde fark yenilenir.
  useEffect(load, [load, session?.status === 'done']);

  const prompt = session?.timeline.find((e) => e.kind === 'prompt')?.text.split('\n')[0]?.slice(0, 60);
  const defaultMessage = `chore: ${prompt || tree.label}`;
  const canSend = !!session && ['claude', 'codex', 'agy'].includes(session.kind) && session.status === 'done';
  const busyAgent = session?.status === 'working' || session?.status === 'waiting';
  const list = Object.values(comments).filter((c) => c.text.trim());

  const toggle = (file: string, line: DiffLine) => {
    const number = line.new ?? line.old!;
    const key = `${file}:${line.new ? '' : '-'}${number}`;
    setComments((all) => {
      const next = { ...all };
      if (next[key] && !next[key].text) delete next[key];
      else next[key] ??= { file, line: number, code: line.text.trim().slice(0, 120), text: '' };
      return next;
    });
  };

  const sendComments = async () => {
    const text = [t.reviewIntro, ...list.map((c) => `- ${c.file}:${c.line} \`${c.code}\` → ${c.text.trim()}`)].join('\n');
    if (await window.meow.send(tree.session, text)) setComments({});
  };

  const merge = async () => {
    setBusy(true);
    const failed = await window.meow.merge(tree.id, message.trim() || defaultMessage);
    setBusy(false);
    setError(failed);
    if (!failed) onClose();
  };

  const [asking, setAsking] = useState(false);
  const discard = async () => {
    await window.meow.discard(tree.id);
    onClose();
  };

  return (
    <div className="review">
      <div className="review-head">
        <Icon name="branch" />
        <b>{tree.label}</b>
        <span className="grow version">
          {tree.branch} → {review?.target}
        </span>
        <input className="input" aria-label={t.commitMessage} placeholder={defaultMessage} value={message} onChange={(e) => setMessage(e.target.value)} />
        <button className="btn primary" disabled={busy || busyAgent || !review?.files.length} onClick={() => void merge()}>
          <Icon name="check" size={14} />
          {t.mergeInto}
        </button>
        <button className="btn danger" disabled={busy} onClick={() => setAsking(true)}>
          {t.discardWork}
        </button>
        <button className="icon-btn" title={t.refresh} onClick={load}>
          <Icon name="refresh" size={14} />
        </button>
        <button className="icon-btn" title={t.close} onClick={onClose}>
          <Icon name="close" size={14} />
        </button>
      </div>

      <div>
        {error && (
          <div className="review-error" role="alert">
            {error.code === 'conflict' ? t.errConflict : error.code === 'detached' ? t.errDetached : t.errFailed}
            {error.detail && `\n${error.detail}`}
            {error.code === 'conflict' && canSend && (
              <div>
                <button className="btn" onClick={() => void window.meow.send(tree.session, t.resolvePrompt.replaceAll('{branch}', review?.target ?? 'main')).then(onClose)}>
                  {t.askResolve}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="review-files">
        {review && !review.files.length && <p className="review-note">{t.noChanges}</p>}
        {review?.files.map((file) => (
          <details className="review-file" key={file.path} open={review.files.length < 12}>
            <summary>
              <span>{file.path}</span>
              <b className="add">+{file.added}</b>
              <b className="del">−{file.removed}</b>
            </summary>
            {file.binary && <p className="review-note">{t.binaryFile}</p>}
            {file.lines.map((line, i) => {
              if (line.type === '@')
                return (
                  <div className="diff-line hunk" key={i}>
                    <i />
                    <i />
                    <code>{line.text}</code>
                  </div>
                );
              const key = `${file.path}:${line.new ? '' : '-'}${line.new ?? line.old}`;
              const comment = comments[key];
              return (
                <div key={i}>
                  <button className={`diff-line ${line.type === '+' ? 'plus' : line.type === '-' ? 'minus' : ''}`} onClick={() => toggle(file.path, line)}>
                    <i>{line.old}</i>
                    <i>{line.new}</i>
                    <code>
                      {line.type} {line.text}
                    </code>
                  </button>
                  {comment && (
                    <div className="diff-comment">
                      <input
                        className="input"
                        autoFocus
                        placeholder={t.commentPlaceholder}
                        value={comment.text}
                        onChange={(e) => setComments((all) => ({ ...all, [key]: { ...comment, text: e.target.value } }))}
                      />
                      <button
                        className="icon-btn"
                        title={t.removeComment}
                        onClick={() => setComments((all) => Object.fromEntries(Object.entries(all).filter(([k]) => k !== key)))}
                      >
                        <Icon name="close" size={12} />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
            {file.truncated && <p className="review-note">{t.truncatedFile}</p>}
          </details>
        ))}
      </div>

      <div className="review-foot">
        {!!list.length && !canSend && <span>{t.sendBlocked}</span>}
        <button className="btn primary" disabled={!list.length || !canSend} onClick={() => void sendComments()}>
          {t.sendComments} {list.length ? `(${list.length})` : ''}
        </button>
      </div>
      {asking && <Confirm message={t.confirmDiscard} action={t.discardWork} t={t} onConfirm={() => void discard()} onClose={() => setAsking(false)} />}
    </div>
  );
}
