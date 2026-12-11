// Tarayıcının confirm() penceresi düğmelerini seçilen dilde göstermez; kendi penceremiz.
import { useEffect, useRef } from 'react';
import type { Texts } from './App.tsx';

interface Props {
  message: string;
  action: string;
  t: Texts;
  onConfirm: () => void;
  onClose: () => void;
}

export function Confirm({ message, action, t, onConfirm, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => dialog.current?.showModal(), []);
  return (
    <dialog ref={dialog} className="modal confirm" onClose={onClose}>
      <p>{message}</p>
      <footer className="hire-foot">
        <button className="btn ghost" autoFocus onClick={onClose}>
          {t.cancel}
        </button>
        <button
          className="btn danger"
          onClick={() => {
            onConfirm();
            onClose();
          }}
        >
          {action}
        </button>
      </footer>
    </dialog>
  );
}
