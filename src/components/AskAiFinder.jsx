import { useState } from "react";
import { Link } from "react-router";
import ProviderCard from "./ProviderCard";
import { API_URL } from "../config/api";
import { useAuth } from "../context/AuthContext";

const MAX_LEN = 300;

export default function AskAiFinder({ onToggleFavourite, favouriteIds = [] }) {
  const { user, isAuthenticated } = useAuth();
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);

  async function handleSubmit(e) {
    e.preventDefault();
    const trimmed = message.trim();
    if (!trimmed) {
      setError("Describe the service you need (for example: electrician in Koramangala under ₹500).");
      return;
    }
    if (trimmed.length > MAX_LEN) {
      setError(`Please keep your message under ${MAX_LEN} characters.`);
      return;
    }

    setLoading(true);
    setError("");
    try {
      const res = await fetch(`${API_URL}/api/ai/find-providers`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: trimmed, city: user?.city || "" })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.message || "Unable to find providers right now.");
      }
      setResult(data);
    } catch (err) {
      setError(err.message || "Unable to reach the provider finder. Please use the filters below.");
    } finally {
      setLoading(false);
    }
  }

  function handleClear() {
    setMessage("");
    setResult(null);
    setError("");
  }

  return (
    <section className="ai-finder-box" aria-label="Ask AI to find a provider">
      <div className="ai-finder-header">
        <div>
          <h2>Ask AI to find a provider</h2>
          <p>Describe what you need, your area, budget, or preferred time (up to {MAX_LEN} characters).</p>
        </div>
        {result && (
          <button type="button" className="text-button" onClick={handleClear}>
            Clear results
          </button>
        )}
      </div>

      <form className="ai-finder-form" onSubmit={handleSubmit}>
        <label htmlFor="ask-ai-input" className="sr-only">
          Ask AI to find a provider
        </label>
        <input
          id="ask-ai-input"
          type="text"
          value={message}
          maxLength={MAX_LEN}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="e.g., Plumber in Jayanagar under ₹500/hr tomorrow morning"
          disabled={loading}
        />
        <button type="submit" className="submit-button" disabled={loading}>
          {loading ? "Finding..." : "Find Providers"}
        </button>
      </form>

      <div className="ai-finder-meta">
        <small>{message.length}/{MAX_LEN} characters</small>
        {result?.fallbackUsed && (
          <small>Showing results using standard keyword search.</small>
        )}
      </div>

      {error && <p className="error-text ai-finder-feedback" role="alert">{error}</p>}

      {result && result.followUpQuestion && (
        <div className="ai-finder-followup" role="status">
          <strong>Need a bit more detail:</strong> {result.followUpQuestion}
        </div>
      )}

      {result && !result.followUpQuestion && Array.isArray(result.recommendations) && (
        result.recommendations.length === 0 ? (
          <p className="empty-state ai-finder-feedback">
            No approved providers matched your request. Try broadening your area, budget, or date.
          </p>
        ) : (
          <div className="ai-finder-results">
            <p className="ai-finder-summary">
              Top {result.recommendations.length} match{result.recommendations.length === 1 ? "" : "es"}
              {result.totalMatches > result.recommendations.length
                ? ` (ranked from ${result.totalMatches} verified providers)`
                : ""}
            </p>
            <div className="provider-grid">
              {result.recommendations.map((rec) => {
                const p = rec.provider;
                return (
                  <div key={rec.providerId} className="ai-rec-wrapper">
                    <ProviderCard
                      provider={p}
                      isFavourite={isAuthenticated && favouriteIds.includes(String(p._id))}
                      onToggleFavourite={onToggleFavourite}
                    />
                    <div className="ai-rec-reason">
                      <p><strong>Why recommended:</strong> {rec.whyRecommended}</p>
                      <Link to={`/provider/${p._id}`} className="secondary-button ai-rec-book-btn">
                        Book
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )
      )}
    </section>
  );
}
