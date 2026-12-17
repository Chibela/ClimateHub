import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { REPORT_REASONS, type ReportReason } from "../types";

interface ReportDialogProps {
  open: boolean;
  onClose: () => void;
  /** Resolves when the report is saved; throws on failure. */
  onSubmit: (reason: ReportReason) => Promise<void>;
}

/** Native <dialog>: focus trap, Escape and focus return come for free. */
export default function ReportDialog({ open, onClose, onSubmit }: ReportDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [busy, setBusy] = useState(false);
  const uid = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  function close() {
    setReason(null);
    onClose();
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!reason || busy) return;
    setBusy(true);
    try {
      await onSubmit(reason);
      close();
    } catch {
      // The caller has already shown an error; keep the dialog open to retry.
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog
      ref={ref}
      className="feed-dialog"
      aria-labelledby={`${uid}-title`}
      onClose={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close(); // backdrop click
      }}
    >
      <form onSubmit={submit} className="feed-dialog__body">
        <h2 id={`${uid}-title`} className="feed-dialog__title">
          Report this post
        </h2>
        <fieldset className="feed-dialog__reasons">
          <legend>Why are you reporting it?</legend>
          {REPORT_REASONS.map((r) => (
            <label key={r.value} className="feed-dialog__reason">
              <input
                type="radio"
                name={`${uid}-reason`}
                value={r.value}
                checked={reason === r.value}
                onChange={() => setReason(r.value)}
              />
              <span>
                <strong>{r.label}</strong>
                <small>{r.hint}</small>
              </span>
            </label>
          ))}
        </fieldset>
        <div className="feed-dialog__actions">
          <button type="button" className="feed-btn feed-btn--ghost" onClick={close}>
            Cancel
          </button>
          <button type="submit" className="feed-btn feed-btn--primary" disabled={!reason || busy}>
            {busy ? "Sending…" : "Report"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
