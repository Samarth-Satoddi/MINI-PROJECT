import { useEffect, useRef } from "react";

/**
 * Native modal confirmation dialog for destructive or high-impact actions.
 */
export default function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  variant = "danger",
  reasonRequired = false,
  reasonLabel = "Reason",
  reasonValue = "",
  onReasonChange,
  onConfirm,
  onCancel,
  loading = false
}) {
  const dialogRef = useRef(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  function handleBackdropClick(e) {
    if (e.target === dialogRef.current && !loading) {
      onCancel?.();
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="lsm-dialog"
      onCancel={(e) => {
        e.preventDefault();
        if (!loading) onCancel?.();
      }}
      onClick={handleBackdropClick}
    >
      <div className="lsm-dialog-content">
        <h3 className="lsm-dialog-title">{title}</h3>
        <p className="lsm-dialog-message">{message}</p>

        {typeof onReasonChange === "function" && (
          <div className="lsm-dialog-field">
            <label htmlFor="confirm-dialog-reason">
              {reasonLabel} {reasonRequired ? "*" : "(optional)"}
            </label>
            <textarea
              id="confirm-dialog-reason"
              rows={2}
              value={reasonValue}
              onChange={(e) => onReasonChange(e.target.value)}
              placeholder={`Enter ${reasonLabel.toLowerCase()}...`}
              disabled={loading}
            />
          </div>
        )}

        <div className="lsm-dialog-actions">
          <button type="button" className="secondary-button" onClick={onCancel} disabled={loading}>
            {cancelLabel}
          </button>
          <button
            type="button"
            className={variant === "danger" ? "delete-button" : "submit-button"}
            onClick={onConfirm}
            disabled={loading || (reasonRequired && !String(reasonValue || "").trim())}
          >
            {loading ? "Processing..." : confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  );
}
