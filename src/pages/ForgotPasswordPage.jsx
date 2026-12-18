import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { API_URL } from "../config/api";
import { useDocumentTitle } from "../hooks/useDocumentTitle";

export default function ForgotPasswordPage() {
  useDocumentTitle("Reset Password");
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [tokenInput, setTokenInput] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [step, setStep] = useState("request");
  const [devPreviewToken, setDevPreviewToken] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleRequestReset(e) {
    e.preventDefault();
    setError("");
    setMessage("");
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/api/auth/forgot-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Request failed.");
      setMessage(data.message);
      if (data.devResetToken) {
        setDevPreviewToken(data.devResetToken);
        setTokenInput(data.devResetToken);
      }
      setStep("reset");
    } catch (err) {
      setError(err.message || "Could not process password reset.");
    } finally {
      setLoading(false);
    }
  }

  async function handleResetPassword(e) {
    e.preventDefault();
    setError("");
    setMessage("");
    if (newPassword.length < 6) {
      setError("New password must be at least 6 characters long.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/api/auth/reset-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: tokenInput.trim(), newPassword })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Password reset failed.");
      setMessage("Password updated cleanly! Redirecting to login...");
      setTimeout(() => navigate("/customer/login"), 1200);
    } catch (err) {
      setError(err.message || "Failed to reset password.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-page page-enter">
      <div className="auth-card">
        <h1>Reset Your Password</h1>
        <p className="auth-subtitle">
          {step === "request"
            ? "Enter your account email to generate an expiring password reset token (valid 15 minutes)."
            : "Enter the reset token and choose a new password."}
        </p>

        {error && <p className="form-error" role="alert">{error}</p>}
        {message && <p className="form-success">{message}</p>}

        {devPreviewToken && (
          <div className="dev-token-box">
            <strong>Local Development Reset Token:</strong>
            <code>{devPreviewToken}</code>
            <small>Generated for local verification when SMTP delivery is disabled.</small>
          </div>
        )}

        {step === "request" ? (
          <form onSubmit={handleRequestReset} className="auth-form">
            <div className="form-group">
              <label htmlFor="forgot-email">Registered Email</label>
              <input
                id="forgot-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                required
              />
            </div>
            <button type="submit" className="submit-button" disabled={loading}>
              {loading ? "Preparing Token..." : "Generate Reset Token"}
            </button>
          </form>
        ) : (
          <form onSubmit={handleResetPassword} className="auth-form">
            <div className="form-group">
              <label htmlFor="reset-token">Reset Token</label>
              <input
                id="reset-token"
                type="text"
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value)}
                placeholder="Paste reset token"
                required
              />
            </div>
            <div className="form-group">
              <label htmlFor="reset-pw">New Password</label>
              <input
                id="reset-pw"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                required
              />
            </div>
            <button type="submit" className="submit-button" disabled={loading}>
              {loading ? "Resetting..." : "Set New Password"}
            </button>
            <button type="button" className="secondary-button" onClick={() => setStep("request")}>
              Request Another Token
            </button>
          </form>
        )}

        <div className="auth-footer">
          Remembered your password? <Link to="/customer/login">Sign In</Link>
        </div>
      </div>
    </div>
  );
}
