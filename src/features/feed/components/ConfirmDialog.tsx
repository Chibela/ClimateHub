import { useEffect, useId, useRef, useState } from "react";

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  busyLabel: string;
  onClose: () => void;
  /** Resolves when done; throws to keep the dialog open (caller shows the error). */
  onConfirm: () => Promise<void>;
}

/** Native <dialog> for destructive actions. Focus starts on Cancel. */
export default function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel,
  busyLabel,
  onClose,
  onConfirm,
}: ConfirmDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const [busy, setBusy] = useState(false);
  const uid = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      cancelRef.current?.focus();
    }
    if (!open && dialog.open) dialog.close();
  }, [open]);

  async function confirm() {
    if (busy) return;
    setBusy(true);
    try {
      await onConfirm();
      onClose();
    } catch {
      // The caller has already shown an error; leave the dialog open.
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog
      ref={ref}
      className="feed-dialog"
      aria-labelledby={`${uid}-title`}
      aria-describedby={`${uid}-message`}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose(); // backdrop click
      }}
    >
      <div className="feed-dialog__body">
        <h2 id={`${uid}-title`} className="feed-dialog__title">
          {title}
        </h2>
        <p id={`${uid}-message`} className="feed-dialog__message">
          {message}
        </p>
        <div className="feed-dialog__actions">
          <button ref={cancelRef} type="button" className="feed-btn feed-btn--ghost" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="button" className="feed-btn feed-btn--danger" onClick={confirm} disabled={busy}>
            {busy ? busyLabel : confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  );
}
