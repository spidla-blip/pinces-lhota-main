import { useEffect, useId, useRef, type ReactNode } from 'react';

/** Modální dialog nad nativním <dialog> (fokus, Esc, backdrop). */
export function Dialog(props: { title: ReactNode; onClose: () => void; children: ReactNode; label?: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    return () => d?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="dlg"
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault();
        props.onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) props.onClose();
      }}
    >
      <div className="card">
        <div className="row" style={{ alignItems: 'flex-start' }}>
          <div className="grow">
            {props.label && <span className="lbl">{props.label}</span>}
            <h2 id={id} style={{ fontSize: 26 }}>
              {props.title}
            </h2>
          </div>
          <button className="btn sm icon-btn" onClick={props.onClose} aria-label="Zavřít">
            ✕
          </button>
        </div>
        {props.children}
      </div>
    </dialog>
  );
}

export function ConfirmDialog(props: {
  title: string;
  text: ReactNode;
  confirm: string;
  danger?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Dialog title={props.title} onClose={props.onClose}>
      <div style={{ margin: 0 }}>{props.text}</div>
      <div className="row">
        <span className="sp" />
        <button className="btn" onClick={props.onClose}>
          Zpět
        </button>
        <button
          className={`btn ${props.danger ? 'danger' : 'primary'}`}
          onClick={() => {
            props.onConfirm();
            props.onClose();
          }}
        >
          {props.confirm}
        </button>
      </div>
    </Dialog>
  );
}
