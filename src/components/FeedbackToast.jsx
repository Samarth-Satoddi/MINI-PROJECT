export function FeedbackToast({ message }) {
  if (!message) return null;

  return (
    <div className="toast-container" aria-live="polite" aria-atomic="true">
      <div className="toast-feedback" role="status" key={message}>
        <span className="toast-check" aria-hidden="true">
          <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4.5 10.5l3.5 3.5 7.5-8" />
          </svg>
        </span>
        <span className="toast-text">{message}</span>
      </div>
    </div>
  );
}
