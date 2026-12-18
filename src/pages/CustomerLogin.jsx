import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { API_URL } from "../config/api";
import { useAuth } from "../context/AuthContext";
import { useDocumentTitle } from "../hooks/useDocumentTitle";

export default function CustomerLogin() {
  useDocumentTitle("Customer Login");
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = location.state?.from?.pathname || "/bookings";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    if (!email.trim() || !password) {
      setError("Please enter both email and password.");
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
        setError(data.message || "Invalid email or password.");
        return;
      }

      if (data.user?.role === "provider") {
        login(data.token, data.user, data.provider);
        navigate("/provider-dashboard", { replace: true });
        return;
      }
      if (data.user?.role === "admin") {
        login(data.token, data.user, null);
        navigate("/admin", { replace: true });
        return;
      }

      login(data.token, data.user, data.provider);
      navigate(redirectTo, { replace: true });
    } catch {
      setError("Could not reach server. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="auth-page page-enter">
      <div className="auth-card">
        <h1>Customer Sign In</h1>
        <p className="auth-subtitle">Access your appointments, saved favourites, and booking receipts.</p>

        {error && <p className="form-error" role="alert">{error}</p>}

        <form onSubmit={handleSubmit} className="auth-form">
          <div className="form-group">
            <label htmlFor="cust-login-email">Email Address</label>
            <input
              id="cust-login-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              required
              disabled={submitting}
            />
          </div>

          <div className="form-group">
            <label htmlFor="cust-login-password">Password</label>
            <input
              id="cust-login-password"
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
            {submitting ? "Signing In..." : "Sign In"}
          </button>
        </form>

        <div className="auth-footer">
          <p>New to Local Services? <Link to="/customer/register">Create Customer Account</Link></p>
          <p>Looking for your provider workspace? <Link to="/provider/login">Provider Sign In</Link></p>
        </div>
      </div>
    </div>
  );
}
