import { useEffect } from "react";

export function FeedbackToast({ message, type = "success", onDone }) {
  useEffect(() => {
    if (!message || typeof onDone !== "function") return;
    const timer = setTimeout(() => onDone(), 3800);
    return () => clearTimeout(timer);
  }, [message, onDone]);

  if (!message) return null;

  const isError = type === "error";

  return (
    <div className="toast-container" aria-live="polite" aria-atomic="true">
      <div
        className={`toast-feedback ${isError ? "toast-feedback--error" : ""}`}
        role={isError ? "alert" : "status"}
        key={message}
      >
        <span className="toast-check" aria-hidden="true">
          <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            {isError ? (
              <path d="M6 6l8 8M14 6l-8 8" />
            ) : (
              <path d="M4.5 10.5l3.5 3.5 7.5-8" />
            )}
          </svg>
        </span>
        <span className="toast-text">{message}</span>
      </div>
    </div>
  );
}
