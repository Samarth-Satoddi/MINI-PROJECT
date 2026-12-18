import { useEffect, useRef, useState } from "react";
import { API_URL } from "../config/api";

const MAX_MESSAGE_LEN = 400;
const QUICK_QUESTIONS = [
  "What services & rates?",
  "Next available slots?",
  "What do customers say?"
];

export default function ProviderChatbot({ provider }) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [messages, setMessages] = useState(() => [
    {
      id: "welcome",
      role: "assistant",
      text: `Hi! I'm the assistant for ${provider?.name || "this provider"}. Ask me about services, rates, reviews, or available time slots.`
    }
  ]);

  const listEndRef = useRef(null);
  const inputRef = useRef(null);
  const nextIdRef = useRef(1);

  useEffect(() => {
    if (open) {
      listEndRef.current?.scrollIntoView({ behavior: "smooth" });
      inputRef.current?.focus();
    }
  }, [open, messages, sending]);

  useEffect(() => {
    function handleKey(e) {
      if (e.key === "Escape" && open) setOpen(false);
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open]);

  async function sendMessage(rawText) {
    const trimmed = String(rawText || "").trim();
    if (!trimmed || sending || !provider?._id) return;
    if (trimmed.length > MAX_MESSAGE_LEN) {
      setError(`Please keep your message under ${MAX_MESSAGE_LEN} characters.`);
      return;
    }

    const userMsg = { id: `u-${nextIdRef.current++}`, role: "user", text: trimmed };
    const historyToSend = messages
      .filter((m) => m.id !== "welcome")
      .slice(-6)
      .map(({ role, text }) => ({ role, text }));

    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setError("");
    setSending(true);

    try {
      const res = await fetch(`${API_URL}/api/ai/provider-chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          providerId: String(provider._id),
          message: trimmed,
          history: historyToSend
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.message || "Unable to get a reply right now.");
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${nextIdRef.current++}`,
          role: "assistant",
          text: data.reply || "Please check the profile details above for the latest information."
        }
      ]);
    } catch (err) {
      setError(err.message || "Could not connect to assistant. Please try again.");
    } finally {
      setSending(false);
    }
  }

  function handleSubmit(e) {
    e.preventDefault();
    sendMessage(input);
  }

  if (!provider?._id) return null;

  return (
    <div className="provider-chatbot-root" aria-live="polite">
      {open && (
        <section
          className="provider-chat-panel"
          role="dialog"
          aria-label={`Chat with ${provider.name} assistant`}
        >
          <header className="provider-chat-header">
            <div>
              <strong>{provider.name} Assistant</strong>
              <small>Ask about rates, slots &amp; reviews</small>
            </div>
            <button
              type="button"
              className="provider-chat-close"
              onClick={() => setOpen(false)}
              aria-label="Close chat"
            >
              ×
            </button>
          </header>

          <div className="provider-chat-messages">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`provider-chat-bubble ${msg.role === "user" ? "is-user" : "is-assistant"}`}
              >
                {msg.text}
              </div>
            ))}
            {sending && (
              <div className="provider-chat-bubble is-assistant is-typing">
                Typing…
              </div>
            )}
            <div ref={listEndRef} />
          </div>

          <div className="provider-chat-quick">
            {QUICK_QUESTIONS.map((q) => (
              <button
                key={q}
                type="button"
                className="provider-chat-chip"
                onClick={() => sendMessage(q)}
                disabled={sending}
              >
                {q}
              </button>
            ))}
          </div>

          {error && <p className="provider-chat-error" role="alert">{error}</p>}

          <form className="provider-chat-form" onSubmit={handleSubmit}>
            <label htmlFor="provider-chat-input" className="sr-only">
              Message assistant
            </label>
            <input
              ref={inputRef}
              id="provider-chat-input"
              type="text"
              value={input}
              maxLength={MAX_MESSAGE_LEN}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask a question..."
              disabled={sending}
            />
            <button type="submit" className="provider-chat-send" disabled={sending || !input.trim()}>
              Send
            </button>
          </form>
        </section>
      )}

      <button
        type="button"
        className="provider-chat-fab"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-label={open ? "Close chat assistant" : `Chat with ${provider.name} assistant`}
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
        </svg>
        <span>{open ? "Close Chat" : "Chat Assistant"}</span>
      </button>
    </div>
  );
}
