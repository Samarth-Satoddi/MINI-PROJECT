import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { API_URL } from "../config/api";
import { useAuth } from "../context/AuthContext";
import { useDocumentTitle } from "../hooks/useDocumentTitle";

export default function CustomerRegister() {
  useDocumentTitle("Customer Registration");
  const { login } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [city, setCity] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");

    if (!name.trim() || !email.trim() || !password) {
      setError("Name, email, and password are required.");
      return;
    }
    if (password.length < 6) {
      setError("Password must be at least 6 characters long.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch(`${API_URL}/api/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim(),
          city: city.trim(),
          password,
          role: "customer"
        })
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.message || "Registration failed.");
        return;
      }

      login(data.token, data.user, null);
      navigate("/services", { replace: true });
    } catch {
      setError("Could not connect to server. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="auth-page page-enter">
      <div className="auth-card">
        <h1>Create Customer Account</h1>
        <p className="auth-subtitle">Book verified professionals with instant slot confirmation.</p>

        {error && <p className="form-error" role="alert">{error}</p>}

        <form onSubmit={handleSubmit} className="auth-form">
          <div className="form-group">
            <label htmlFor="cust-reg-name">Full Name</label>
            <input
              id="cust-reg-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Aarav Kumar"
              required
              disabled={submitting}
            />
          </div>

          <div className="form-group">
            <label htmlFor="cust-reg-email">Email Address</label>
            <input
              id="cust-reg-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              required
              disabled={submitting}
            />
          </div>

          <div className="two-col-inline">
            <div className="form-group">
              <label htmlFor="cust-reg-phone">Phone (Optional)</label>
              <input
                id="cust-reg-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="9876543210"
                disabled={submitting}
              />
            </div>

            <div className="form-group">
              <label htmlFor="cust-reg-city">City (Optional)</label>
              <input
                id="cust-reg-city"
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Bangalore"
                disabled={submitting}
              />
            </div>
          </div>

          <div className="form-group">
            <label htmlFor="cust-reg-pw">Password (min 6 characters)</label>
            <input
              id="cust-reg-pw"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 6 characters"
              required
              disabled={submitting}
            />
          </div>

          <div className="form-group">
            <label htmlFor="cust-reg-confirm">Confirm Password</label>
            <input
              id="cust-reg-confirm"
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter password"
              required
              disabled={submitting}
            />
          </div>

          <button type="submit" className="submit-button" disabled={submitting}>
            {submitting ? "Creating Account..." : "Register Account"}
          </button>
        </form>

        <div className="auth-footer">
          <p>Already registered? <Link to="/customer/login">Customer Sign In</Link></p>
          <p>Offering services? <Link to="/provider/register">Register as Service Provider</Link></p>
        </div>
      </div>
    </div>
  );
}
