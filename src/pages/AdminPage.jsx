import { useState, useEffect } from "react";
import { API_URL } from "../config/api";
import { AdminListSkeleton } from "../components/LoadingSkeletons";
import { FeedbackToast } from "../components/FeedbackToast";

function AdminPage({ onProvidersChanged }) {
  const [adminKey, setAdminKey] = useState(() => sessionStorage.getItem("adminKey") || "");
  const [isKeyVerified, setIsKeyVerified] = useState(false);
  const [keyInput, setKeyInput] = useState("");
  const [providers, setProviders] = useState([]);
  const [activeTab, setActiveTab] = useState("pending"); // "pending" | "approved" | "rejected" | "all"
  const [loading, setLoading] = useState(false);
  const [actionLoadingId, setActionLoadingId] = useState(null);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  useEffect(() => {
    if (adminKey) {
      verifyAndLoadProviders(adminKey);
    }
  }, [adminKey]);

  async function verifyAndLoadProviders(key) {
    setLoading(true);
    setError("");
    try {
      const verifyRes = await fetch(`${API_URL}/api/admin/verify`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-admin-key": key,
        },
      });

      if (!verifyRes.ok) {
        throw new Error("Invalid Admin Key. Access denied.");
      }

      setIsKeyVerified(true);
      sessionStorage.setItem("adminKey", key);

      // Fetch all providers for admin dashboard
      const providersRes = await fetch(`${API_URL}/api/admin/providers?status=all`, {
        headers: {
          "x-admin-key": key,
        },
      });

      if (!providersRes.ok) {
        throw new Error("Failed to load providers list.");
      }

      const data = await providersRes.json();
      setProviders(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || "Authentication failed.");
      setIsKeyVerified(false);
      sessionStorage.removeItem("adminKey");
    } finally {
      setLoading(false);
    }
  }

  function handleLogin(e) {
    e.preventDefault();
    if (!keyInput.trim()) {
      setError("Please enter the Admin API key.");
      return;
    }
    setAdminKey(keyInput.trim());
  }

  function handleLogout() {
    sessionStorage.removeItem("adminKey");
    setAdminKey("");
    setIsKeyVerified(false);
    setKeyInput("");
    setProviders([]);
    setSuccessMessage("");
  }

  async function handleUpdateStatus(providerId, status) {
    setError("");
    setSuccessMessage("");
    setActionLoadingId(providerId);

    try {
      const res = await fetch(`${API_URL}/api/admin/providers/${providerId}/verification`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "x-admin-key": adminKey,
        },
        body: JSON.stringify({ status }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || `Failed to set status to ${status}.`);
      }

      // Update provider in state immediately
      setProviders(prev =>
        prev.map(p =>
          p._id === providerId
            ? { ...p, verificationStatus: status, verified: status === "approved" }
            : p
        )
      );

      setSuccessMessage(
        status === "approved"
          ? `Provider "${data.provider?.name || 'Provider'}" has been approved! They are now live on public search.`
          : `Provider "${data.provider?.name || 'Provider'}" has been rejected.`
      );
      if (onProvidersChanged) {
        onProvidersChanged();
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setActionLoadingId(null);
    }
  }

  const pendingProviders = providers.filter(p => p.verificationStatus === "pending");
  const approvedProviders = providers.filter(p => p.verificationStatus === "approved");
  const rejectedProviders = providers.filter(p => p.verificationStatus === "rejected");

  function getDisplayedProviders() {
    if (activeTab === "pending") return pendingProviders;
    if (activeTab === "approved") return approvedProviders;
    if (activeTab === "rejected") return rejectedProviders;
    return providers;
  }

  const displayedProviders = getDisplayedProviders();

  // If not authenticated as Admin, show login screen
  if (!isKeyVerified) {
    return (
      <main className="page-shell page-enter">
        <section className="page-heading">
          <p className="section-label">Restricted Area</p>
          <h1>Admin Portal Authentication</h1>
          <p>Please enter the administrative key to access the Provider Verification Dashboard.</p>
        </section>

        <section className="provider-form-section auth-form-section auth-form-section--narrow">
          <form className={`provider-form${error ? " form-has-error" : ""}`} onSubmit={handleLogin}>
            {error && <p className="form-error" key={error}>{error}</p>}
            <div className="form-group">
              <label htmlFor="admin-key-input">Admin API Key</label>
              <input
                id="admin-key-input"
                type="password"
                required
                value={keyInput}
                onChange={e => setKeyInput(e.target.value)}
                placeholder="Enter admin key"
                autoFocus
              />
            </div>
            <button className="submit-button" type="submit" disabled={loading}>
              {loading ? "Authenticating..." : "🔓 Unlock Admin Portal"}
            </button>
          </form>
        </section>
      </main>
    );
  }

  return (
    <main className="page-shell page-enter">
      <section className="page-heading admin-header">
        <div>
          <p className="section-label">Admin Management</p>
          <h1>Provider Approval Dashboard</h1>
          <p>Review, approve, and manage service provider registrations and public listing availability.</p>
        </div>
        <div className="admin-header-actions">
          <button
            type="button"
            className="secondary-button"
            onClick={() => verifyAndLoadProviders(adminKey)}
            disabled={loading}
          >
            🔄 Refresh
          </button>
          <button
            type="button"
            className="secondary-button danger-outline-button"
            onClick={handleLogout}
          >
            🔒 Exit Admin
          </button>
        </div>
      </section>

      {error && <p className="form-error banner-message" key={error}>{error}</p>}
      {successMessage && <p className="form-success banner-message" key={successMessage}>{successMessage}</p>}
      <FeedbackToast message={successMessage} />

      <div className="admin-container">
        {/* METRIC CARDS */}
        <section className="admin-stats-grid">
          <button
            type="button"
            onClick={() => setActiveTab("pending")}
            className={`admin-stat-card admin-stat-card--pending${activeTab === "pending" ? " admin-stat-card--active" : ""}`}
          >
            <p className="admin-stat-label">Pending Applications</p>
            <h2 className="admin-stat-value admin-stat-value--pending">{pendingProviders.length}</h2>
            <small className="admin-stat-hint">Requires admin review</small>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("approved")}
            className={`admin-stat-card admin-stat-card--approved${activeTab === "approved" ? " admin-stat-card--active" : ""}`}
          >
            <p className="admin-stat-label">Approved Providers</p>
            <h2 className="admin-stat-value admin-stat-value--approved">{approvedProviders.length}</h2>
            <small className="admin-stat-hint">Visible in public discovery</small>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("rejected")}
            className={`admin-stat-card admin-stat-card--rejected${activeTab === "rejected" ? " admin-stat-card--active" : ""}`}
          >
            <p className="admin-stat-label">Rejected Providers</p>
            <h2 className="admin-stat-value admin-stat-value--rejected">{rejectedProviders.length}</h2>
            <small className="admin-stat-hint">Hidden from search</small>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("all")}
            className={`admin-stat-card admin-stat-card--all${activeTab === "all" ? " admin-stat-card--active" : ""}`}
          >
            <p className="admin-stat-label">Total Providers</p>
            <h2 className="admin-stat-value admin-stat-value--all">{providers.length}</h2>
            <small className="admin-stat-hint">All registered entries</small>
          </button>
        </section>

        {/* FILTER TABS */}
        <div className="admin-tabs">
          <button
            type="button"
            className={activeTab === "pending" ? "submit-button" : "secondary-button"}
            onClick={() => setActiveTab("pending")}
          >
            ⏳ Pending Applications ({pendingProviders.length})
          </button>
          <button
            type="button"
            className={activeTab === "approved" ? "submit-button" : "secondary-button"}
            onClick={() => setActiveTab("approved")}
          >
            ✓ Approved Providers ({approvedProviders.length})
          </button>
          <button
            type="button"
            className={activeTab === "rejected" ? "submit-button" : "secondary-button"}
            onClick={() => setActiveTab("rejected")}
          >
            ✕ Rejected Providers ({rejectedProviders.length})
          </button>
          <button
            type="button"
            className={activeTab === "all" ? "submit-button" : "secondary-button"}
            onClick={() => setActiveTab("all")}
          >
            All Providers ({providers.length})
          </button>
        </div>

        {/* PROVIDER LIST */}
        <section className="profile-section admin-tab-panel" key={activeTab}>
          <div className="admin-section-head">
            <div>
              <p className="section-label">Application Records</p>
              <h2>
                {activeTab === "pending" && "Pending Provider Applications"}
                {activeTab === "approved" && "Approved Providers"}
                {activeTab === "rejected" && "Rejected Providers"}
                {activeTab === "all" && "All Provider Records"}
                {" "}({displayedProviders.length})
              </h2>
            </div>
          </div>

          {loading ? (
            <AdminListSkeleton count={3} />
          ) : displayedProviders.length === 0 ? (
            <p className="empty-message">
              {activeTab === "pending"
                ? "No pending provider applications to review."
                : `No ${activeTab} providers found.`}
            </p>
          ) : (
            <div className="admin-provider-list">
              {displayedProviders.map(p => {
                const regDate = p.createdAt
                  ? new Date(p.createdAt).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" })
                  : (p._id ? new Date(parseInt(p._id.toString().substring(0, 8), 16) * 1000).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" }) : "N/A");

                const isPending = p.verificationStatus === "pending";
                const isApproved = p.verificationStatus === "approved";
                const isRejected = p.verificationStatus === "rejected";
                const badgeStateClass = isApproved ? "approved" : (isPending ? "pending" : "rejected");

                return (
                  <article
                    key={p._id}
                    className={`admin-card${isPending ? " admin-card--pending" : ""}`}
                  >
                    <div className="admin-card-head">
                      <div>
                        <div className="admin-card-title-row">
                          <h3 className="admin-card-title">{p.name}</h3>
                          <span
                            key={p.verificationStatus}
                            className={`admin-status-badge admin-status-badge--${badgeStateClass}`}
                          >
                            {isApproved && "Approved"}
                            {isPending && "Pending Review"}
                            {isRejected && "Rejected"}
                          </span>
                        </div>
                        <p className="admin-card-meta">
                          Category: <strong>{p.category}</strong> · Rate: <strong>₹{p.hourlyRate}/hr</strong>
                        </p>
                      </div>

                      {/* ACTION BUTTONS */}
                      <div className="admin-actions">
                        {isPending && (
                          <>
                            <button
                              type="button"
                              className="submit-button admin-approve-btn"
                              disabled={actionLoadingId === p._id}
                              onClick={() => handleUpdateStatus(p._id, "approved")}
                            >
                              ✓ Approve
                            </button>
                            <button
                              type="button"
                              className="secondary-button danger-outline-button"
                              disabled={actionLoadingId === p._id}
                              onClick={() => handleUpdateStatus(p._id, "rejected")}
                            >
                              ✕ Reject
                            </button>
                          </>
                        )}

                        {isApproved && (
                          <>
                            <span className="admin-state-text admin-state-text--approved">
                              ✓ Active & Verified
                            </span>
                            <button
                              type="button"
                              className="secondary-button danger-outline-button"
                              disabled={actionLoadingId === p._id}
                              onClick={() => handleUpdateStatus(p._id, "rejected")}
                            >
                              Revoke / Reject
                            </button>
                          </>
                        )}

                        {isRejected && (
                          <>
                            <span className="admin-state-text admin-state-text--rejected">
                              ✕ Application Rejected
                            </span>
                            <button
                              type="button"
                              className="submit-button admin-approve-btn"
                              disabled={actionLoadingId === p._id}
                              onClick={() => handleUpdateStatus(p._id, "approved")}
                            >
                              Re-Approve
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    {/* DETAILS GRID */}
                    <div className="admin-details-grid">
                      <div>
                        <strong>Email:</strong> {p.email || "N/A"}
                      </div>
                      <div>
                        <strong>Phone:</strong> {p.phone || "N/A"}
                      </div>
                      <div>
                        <strong>City / Location:</strong> {p.location || "N/A"}
                      </div>
                      <div>
                        <strong>State:</strong> {p.state || (p.location?.includes(",") ? p.location.split(",")[1]?.trim() : "—")}
                      </div>
                      <div>
                        <strong>Hourly Rate:</strong> ₹{p.hourlyRate}/hr
                      </div>
                      <div>
                        <strong>Registration Date:</strong> {regDate}
                      </div>
                      <div>
                        <strong>Verification Status:</strong> {p.verificationStatus || "pending"}
                      </div>
                    </div>

                    {/* SERVICES */}
                    {Array.isArray(p.services) && p.services.length > 0 && (
                      <div className="admin-services-wrap">
                        <strong className="admin-services-label">Services Offered:</strong>
                        <div className="admin-services-list">
                          {p.services.map((svc, idx) => (
                            <span className="admin-service-pill" key={idx}>
                              {svc}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* BIO */}
                    {p.description && (
                      <div className="admin-bio-wrap">
                        <strong className="admin-services-label">Bio / Description:</strong>
                        <p className="admin-bio-text">{p.description}</p>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

export default AdminPage;
