import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { API_URL } from "../config/api";
import { useAuth } from "../context/AuthContext";
import { useDocumentTitle } from "../hooks/useDocumentTitle";

export default function ProviderLogin() {
  useDocumentTitle("Provider Sign In");
  const { login } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    if (!email.trim() || !password) {
      setError("Please enter your registered provider email and password.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch(`${API_URL}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password })
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.message || "Invalid login credentials.");
        return;
      }

      if (data.user?.role !== "provider") {
        setError("This account is registered as a customer or admin, not a service provider.");
        return;
      }

      login(data.token, data.user, data.provider);
      navigate("/provider-dashboard", { replace: true });
    } catch {
      setError("Unable to sign in right now. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="auth-page page-enter">
      <div className="auth-card">
        <h1>Provider Workspace Sign In</h1>
        <p className="auth-subtitle">Manage bookings, weekly schedules, pricing, and customer reviews.</p>

        {error && <p className="form-error" role="alert">{error}</p>}

        <form onSubmit={handleSubmit} className="auth-form">
          <div className="form-group">
            <label htmlFor="prov-login-email">Business / Account Email</label>
            <input
              id="prov-login-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="pro@example.com"
              required
              disabled={submitting}
            />
          </div>

          <div className="form-group">
            <label htmlFor="prov-login-pw">Password</label>
            <input
              id="prov-login-pw"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
              required
              disabled={submitting}
            />
          </div>

          <div className="auth-helper-row">
            <Link to="/forgot-password" className="text-link">Forgot password?</Link>
          </div>

          <button type="submit" className="submit-button" disabled={submitting}>
            {submitting ? "Signing In..." : "Open Provider Dashboard"}
          </button>
        </form>

        <div className="auth-footer">
          <p>Want to join as a verified pro? <Link to="/provider/register">Apply as Provider</Link></p>
          <p>Looking to book a service? <Link to="/customer/login">Customer Sign In</Link></p>
        </div>
      </div>
    </div>
  );
}
