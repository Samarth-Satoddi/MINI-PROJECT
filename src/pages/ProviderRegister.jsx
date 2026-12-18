import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { API_URL } from "../config/api";
import { SERVICE_CATEGORIES } from "../config/categories";
import { useAuth } from "../context/AuthContext";
import { useDocumentTitle } from "../hooks/useDocumentTitle";

export default function ProviderRegister() {
  useDocumentTitle("Register Service Provider");
  const { login } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [category, setCategory] = useState("Electrician");
  const [location, setLocation] = useState("");
  const [hourlyRate, setHourlyRate] = useState(400);
  const [services, setServices] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    if (!name.trim() || !email.trim() || password.length < 6 || !location.trim()) {
      setError("Name, valid email, password (6+ chars), and city/location are required.");
      return;
    }

    setSubmitting(true);
    try {
      const servicesArray = services
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

      const response = await fetch(`${API_URL}/api/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          password,
          role: "provider",
          phone: phone.trim(),
          city: location.trim(),
          providerDetails: {
            category,
            location: location.trim(),
            hourlyRate: Number(hourlyRate) || 0,
            phone: phone.trim(),
            services: servicesArray.length > 0 ? servicesArray : [category],
            description: description.trim() || `Professional ${category} service in ${location.trim()}.`
          }
        })
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.message || "Could not register provider profile.");
        return;
      }

      login(data.token, data.user, data.provider);
      navigate("/provider-dashboard", { replace: true });
    } catch {
      setError("Network error during provider registration.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="auth-page page-enter">
      <div className="auth-card auth-card-wide">
        <h1>Provider Onboarding Registration</h1>
        <p className="auth-subtitle">
          Submit your professional application. Profiles become publicly searchable once approved by an administrator.
        </p>

        {error && <p className="form-error" role="alert">{error}</p>}

        <form onSubmit={handleSubmit} className="auth-form">
          <div className="profile-two-col">
            <div className="form-group">
              <label htmlFor="prov-reg-name">Business / Professional Name</label>
              <input id="prov-reg-name" type="text" value={name} onChange={(e) => setName(e.target.value)} required disabled={submitting} />
            </div>

            <div className="form-group">
              <label htmlFor="prov-reg-email">Account Email</label>
              <input id="prov-reg-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required disabled={submitting} />
            </div>

            <div className="form-group">
              <label htmlFor="prov-reg-pw">Password (min 6 chars)</label>
              <input id="prov-reg-pw" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required disabled={submitting} />
            </div>

            <div className="form-group">
              <label htmlFor="prov-reg-phone">Contact Phone</label>
              <input id="prov-reg-phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="9876543210" disabled={submitting} />
            </div>

            <div className="form-group">
              <label htmlFor="prov-reg-cat">Primary Category</label>
              <select id="prov-reg-cat" value={category} onChange={(e) => setCategory(e.target.value)} disabled={submitting}>
                {SERVICE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label htmlFor="prov-reg-loc">City &amp; Area</label>
              <input id="prov-reg-loc" type="text" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="e.g. Indiranagar, Bangalore" required disabled={submitting} />
            </div>

            <div className="form-group">
              <label htmlFor="prov-reg-rate">Hourly Rate (₹)</label>
              <input id="prov-reg-rate" type="number" min="0" value={hourlyRate} onChange={(e) => setHourlyRate(e.target.value)} required disabled={submitting} />
            </div>

            <div className="form-group">
              <label htmlFor="prov-reg-srvs">Services Offered (comma-separated)</label>
              <input id="prov-reg-srvs" type="text" value={services} onChange={(e) => setServices(e.target.value)} placeholder="Wiring, MCB Repair, Fan Install" disabled={submitting} />
            </div>
          </div>

          <div className="form-group">
            <label htmlFor="prov-reg-desc">Experience &amp; Service Summary</label>
            <textarea id="prov-reg-desc" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Describe years of experience, tools carried, and service area..." disabled={submitting} />
          </div>

          <button type="submit" className="submit-button" disabled={submitting}>
            {submitting ? "Submitting Application..." : "Create Provider Profile"}
          </button>
        </form>

        <div className="auth-footer">
          <p>Already approved? <Link to="/provider/login">Provider Sign In</Link></p>
        </div>
      </div>
    </div>
  );
}
