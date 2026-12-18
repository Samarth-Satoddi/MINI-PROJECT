import { useCallback, useEffect, useState } from "react";
import ConfirmDialog from "../components/ConfirmDialog";
import SimpleBarChart from "../components/SimpleBarChart";
import { FeedbackToast } from "../components/FeedbackToast";
import { StarRatingDisplay } from "../components/StarRating";
import { DownloadIcon, ShieldCheckIcon } from "../components/Icons";
import { API_URL, handleAuthResponseStatus } from "../config/api";
import { useAuth } from "../context/AuthContext";
import { useDocumentTitle } from "../hooks/useDocumentTitle";
import { formatCurrency, formatDateDisplay, formatTimestampIST } from "../utils/formatters";

export default function AdminPage() {
  useDocumentTitle("Administrator Portal");
  const { token, isAdmin, user, login, logout } = useAuth();

  // Admin auth mode (Account login primary + Legacy admin-key fallback)
  const [adminEmail, setAdminEmail] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [legacyKeyInput, setLegacyKeyInput] = useState("");
  const [legacyKeyVerified, setLegacyKeyVerified] = useState("");
  const [showLegacyBox, setShowLegacyBox] = useState(false);
  const [authError, setAuthError] = useState("");
  const [authLoading, setAuthLoading] = useState(false);

  const hasAdminAccess = isAdmin || Boolean(legacyKeyVerified);

  const [activeTab, setActiveTab] = useState("overview");
  const [stats, setStats] = useState(null);
  const [providers, setProviders] = useState([]);
  const [provPagination, setProvPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [provStatusFilter, setProvStatusFilter] = useState("all");
  const [provSearch, setProvSearch] = useState("");

  const [customers, setCustomers] = useState([]);
  const [custSearch, setCustSearch] = useState("");

  const [adminBookings, setAdminBookings] = useState([]);
  const [bookingStatusFilter, setBookingStatusFilter] = useState("all");
  const [bookingSearch, setBookingSearch] = useState("");
  const [bookingPage, setBookingPage] = useState(1);
  const [bookingPagination, setBookingPagination] = useState({ page: 1, totalPages: 1, total: 0 });

  const [adminReviews, setAdminReviews] = useState([]);
  const [reportedOnly, setReportedOnly] = useState(false);

  const [categories, setCategories] = useState([]);
  const [newCatName, setNewCatName] = useState("");
  const [logs, setLogs] = useState([]);

  const [dataLoading, setDataLoading] = useState(false);
  const [toast, setToast] = useState({ message: "", type: "success" });

  // Confirmation modal state for destructive/status changes
  const [dialogState, setDialogState] = useState(null);
  const [dialogReason, setDialogReason] = useState("");
  const [dialogBusy, setDialogBusy] = useState(false);

  const adminHeaders = useCallback(() => {
    if (isAdmin && token) {
      return { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
    }
    if (legacyKeyVerified) {
      return { "x-admin-key": legacyKeyVerified, "Content-Type": "application/json" };
    }
    return { "Content-Type": "application/json" };
  }, [isAdmin, token, legacyKeyVerified]);

  async function handleAccountAdminLogin(e) {
    e.preventDefault();
    setAuthError("");
    setAuthLoading(true);
    try {
      const res = await fetch(`${API_URL}/api/admin/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: adminEmail.trim(), password: adminPassword })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Invalid administrator credentials.");
      login(data.token, data.user, null);
      setToast({ message: `Signed in as ${data.user.email}`, type: "success" });
    } catch (err) {
      setAuthError(err.message);
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleLegacyKeyLogin(e) {
    e.preventDefault();
    setAuthError("");
    setAuthLoading(true);
    try {
      const res = await fetch(`${API_URL}/api/admin/verify`, {
        method: "POST",
        headers: { "x-admin-key": legacyKeyInput.trim() }
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Invalid Admin Key.");
      setLegacyKeyVerified(legacyKeyInput.trim());
      setToast({ message: "Authenticated using migration Admin API Key.", type: "success" });
    } catch (err) {
      setAuthError(err.message);
    } finally {
      setAuthLoading(false);
    }
  }

  const fetchAdminSnapshot = useCallback(async () => {
    const headers = adminHeaders();
    const [statsRes, provRes, custRes, bookRes, revRes, catRes, logRes] = await Promise.all([
      fetch(`${API_URL}/api/admin/stats`, { headers }),
      fetch(`${API_URL}/api/admin/providers?paginated=true&page=${provPagination.page}&limit=15&status=${provStatusFilter}&search=${encodeURIComponent(provSearch)}`, { headers }),
      fetch(`${API_URL}/api/admin/customers?search=${encodeURIComponent(custSearch)}`, { headers }),
      fetch(`${API_URL}/api/admin/bookings?status=${bookingStatusFilter}&search=${encodeURIComponent(bookingSearch)}&page=${bookingPage}&limit=20`, { headers }),
      fetch(`${API_URL}/api/admin/reviews?reported=${reportedOnly ? "true" : "false"}`, { headers }),
      fetch(`${API_URL}/api/admin/categories`, { headers }),
      fetch(`${API_URL}/api/admin/logs?limit=40`, { headers })
    ]);

    if (isAdmin && [statsRes.status, provRes.status].includes(401)) {
      handleAuthResponseStatus(401);
      return null;
    }

    return {
      stats: statsRes.ok ? await statsRes.json() : null,
      prov: provRes.ok ? await provRes.json() : null,
      customers: custRes.ok ? await custRes.json() : null,
      book: bookRes.ok ? await bookRes.json() : null,
      reviews: revRes.ok ? await revRes.json() : null,
      categories: catRes.ok ? await catRes.json() : null,
      logs: logRes.ok ? await logRes.json() : null
    };
  }, [adminHeaders, provPagination.page, provStatusFilter, provSearch, custSearch, bookingStatusFilter, bookingSearch, bookingPage, reportedOnly, isAdmin]);

  const applyAdminSnapshot = useCallback((snap) => {
    if (!snap) return;
    if (snap.stats) setStats(snap.stats);
    if (snap.prov) {
      setProviders(Array.isArray(snap.prov.providers) ? snap.prov.providers : []);
      if (snap.prov.pagination) setProvPagination(snap.prov.pagination);
    }
    if (snap.customers) setCustomers(snap.customers);
    if (snap.book) {
      setAdminBookings(Array.isArray(snap.book.bookings) ? snap.book.bookings : []);
      if (snap.book.pagination) setBookingPagination(snap.book.pagination);
    }
    if (snap.reviews) setAdminReviews(snap.reviews);
    if (snap.categories) setCategories(snap.categories);
    if (snap.logs) setLogs(snap.logs);
  }, []);

  const loadAllOverviewAndCurrentTab = useCallback(async () => {
    if (!hasAdminAccess) return;
    setDataLoading(true);
    try {
      const snap = await fetchAdminSnapshot();
      applyAdminSnapshot(snap);
    } catch (err) {
      setToast({ message: err.message || "Error loading admin workspace.", type: "error" });
    } finally {
      setDataLoading(false);
    }
  }, [hasAdminAccess, fetchAdminSnapshot, applyAdminSnapshot]);

  useEffect(() => {
    if (!hasAdminAccess) return;
    let active = true;
    fetchAdminSnapshot()
      .then((snap) => {
        if (active) applyAdminSnapshot(snap);
      })
      .catch((err) => {
        if (active) setToast({ message: err.message || "Error loading admin workspace.", type: "error" });
      })
      .finally(() => {
        if (active) setDataLoading(false);
      });
    return () => {
      active = false;
    };
  }, [hasAdminAccess, fetchAdminSnapshot, applyAdminSnapshot]);

  async function executeDialogAction() {
    if (!dialogState) return;
    setDialogBusy(true);
    try {
      const headers = adminHeaders();
      let res;
      if (dialogState.kind === "provider-status") {
        res = await fetch(`${API_URL}/api/admin/providers/${dialogState.id}/verification`, {
          method: "PUT",
          headers,
          body: JSON.stringify({ status: dialogState.nextStatus, reason: dialogReason.trim() })
        });
      } else if (dialogState.kind === "customer-status") {
        res = await fetch(`${API_URL}/api/admin/customers/${dialogState.id}/status`, {
          method: "PATCH",
          headers,
          body: JSON.stringify({ isActive: dialogState.isActive })
        });
      } else if (dialogState.kind === "review-mod") {
        res = await fetch(`${API_URL}/api/admin/reviews/${dialogState.id}/moderate`, {
          method: "PATCH",
          headers,
          body: JSON.stringify({ action: dialogState.action })
        });
      }

      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Operation failed.");
      setToast({ message: data.message || "Action completed cleanly.", type: "success" });
      setDialogState(null);
      setDialogReason("");
      await loadAllOverviewAndCurrentTab();
    } catch (err) {
      setToast({ message: err.message, type: "error" });
    } finally {
      setDialogBusy(false);
    }
  }

  async function handleQuickApprove(provider) {
    try {
      const res = await fetch(`${API_URL}/api/admin/providers/${provider._id}/approve`, {
        method: "PATCH",
        headers: adminHeaders(),
        body: JSON.stringify({})
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Failed to approve provider.");
      setToast({ message: `${provider.name} approved.`, type: "success" });
      await loadAllOverviewAndCurrentTab();
    } catch (err) {
      setToast({ message: err.message, type: "error" });
    }
  }

  async function handleDownloadCsv(endpoint, filename) {
    try {
      const res = await fetch(`${API_URL}${endpoint}`, { headers: adminHeaders() });
      if (!res.ok) throw new Error("Failed to export report.");
      const csvText = await res.text();
      const blob = new Blob([csvText], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setToast({ message: `Exported ${filename}`, type: "success" });
    } catch (err) {
      setToast({ message: err.message, type: "error" });
    }
  }

  async function handleCreateCategory(e) {
    e.preventDefault();
    if (!newCatName.trim()) return;
    try {
      const res = await fetch(`${API_URL}/api/admin/categories`, {
        method: "POST",
        headers: adminHeaders(),
        body: JSON.stringify({ name: newCatName.trim() })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Could not add category.");
      setNewCatName("");
      setToast({ message: "Service category added.", type: "success" });
      await loadAllOverviewAndCurrentTab();
    } catch (err) {
      setToast({ message: err.message, type: "error" });
    }
  }

  async function handleToggleCategory(catId) {
    try {
      const res = await fetch(`${API_URL}/api/admin/categories/${catId}`, {
        method: "PATCH",
        headers: adminHeaders(),
        body: JSON.stringify({})
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Update failed.");
      await loadAllOverviewAndCurrentTab();
    } catch (err) {
      setToast({ message: err.message, type: "error" });
    }
  }

  if (!hasAdminAccess) {
    return (
      <div className="auth-page page-enter">
        <div className="auth-card">
          <h1><ShieldCheckIcon size={24} /> Administrator Sign In</h1>
          <p className="auth-subtitle">
            Authenticate with your individual administrator account to manage verification, users, moderation, and exports.
          </p>

          {authError && <p className="form-error" role="alert">{authError}</p>}

          <form onSubmit={handleAccountAdminLogin} className="auth-form">
            <div className="form-group">
              <label htmlFor="admin-email">Admin Email</label>
              <input
                id="admin-email"
                type="email"
                value={adminEmail}
                onChange={(e) => setAdminEmail(e.target.value)}
                placeholder="admin@localservices.com"
                required
              />
            </div>
            <div className="form-group">
              <label htmlFor="admin-pw">Password</label>
              <input
                id="admin-pw"
                type="password"
                value={adminPassword}
                onChange={(e) => setAdminPassword(e.target.value)}
                placeholder="Enter administrator password"
                required
              />
            </div>
            <button type="submit" className="submit-button" disabled={authLoading}>
              {authLoading ? "Signing In..." : "Sign In as Administrator"}
            </button>
          </form>

          <div className="legacy-admin-divider">
            <button
              type="button"
              className="text-button"
              onClick={() => setShowLegacyBox((prev) => !prev)}
            >
              {showLegacyBox ? "Hide Legacy API Key Login" : "Migration Option: Sign in with Admin API Key"}
            </button>
          </div>

          {showLegacyBox && (
            <form onSubmit={handleLegacyKeyLogin} className="auth-form legacy-key-form">
              <div className="form-group">
                <label htmlFor="legacy-admin-key">Admin API Key (`x-admin-key`)</label>
                <input
                  id="legacy-admin-key"
                  type="password"
                  value={legacyKeyInput}
                  onChange={(e) => setLegacyKeyInput(e.target.value)}
                  placeholder="Enter migration admin key"
                  required
                />
              </div>
              <button type="submit" className="secondary-button" disabled={authLoading}>
                Verify Migration Key
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  const monthlyChartData = (stats?.monthlyBookings || []).map((m) => ({
    label: m.month,
    value: m.bookings,
    displayValue: `${m.bookings} total (${m.completed} completed)`
  }));

  return (
    <div className="page-container page-enter">
      {toast.message && (
        <FeedbackToast message={toast.message} type={toast.type} onDone={() => setToast({ message: "", type: "success" })} />
      )}

      <div className="page-header-row">
        <div>
          <h1>Admin Control Center</h1>
          <p>
            Signed in as <strong>{isAdmin ? user?.email : "Legacy Admin API Key (Migration)"}</strong>
          </p>
        </div>
        <div className="booking-actions">
          <button type="button" className="secondary-button" onClick={() => handleDownloadCsv("/api/admin/export/providers", "providers-report.csv")}>
            <DownloadIcon size={15} /> Export Providers CSV
          </button>
          <button type="button" className="secondary-button" onClick={() => handleDownloadCsv("/api/admin/export/bookings", "bookings-report.csv")}>
            <DownloadIcon size={15} /> Export Bookings CSV
          </button>
          <button
            type="button"
            className="delete-button"
            onClick={() => {
              setLegacyKeyVerified("");
              if (isAdmin) logout();
            }}
          >
            Lock Admin Panel
          </button>
        </div>
      </div>

      <div className="db-tabs" role="tablist" aria-label="Administrator console sections">
        {[
          { id: "overview", label: "Overview & Charts" },
          { id: "providers", label: `Providers (${stats?.totalProviders ?? providers.length})` },
          { id: "customers", label: `Customers (${stats?.totalCustomers ?? customers.length})` },
          { id: "bookings", label: `Bookings (${stats?.totalBookings ?? adminBookings.length})` },
          { id: "reviews", label: `Reviews (${stats?.reportedReviews ?? 0} flagged)` },
          { id: "categories", label: "Categories" },
          { id: "logs", label: "Activity Logs" }
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={activeTab === t.id}
            className={`db-tab-btn ${activeTab === t.id ? "active" : ""}`}
            onClick={() => setActiveTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {dataLoading && <p className="loading-banner">Refreshing marketplace telemetry...</p>}

      {activeTab === "overview" && stats && (
        <section className="admin-tab-panel">
          <div className="admin-stats-grid">
            <div className="admin-stat-card">
              <span>Registered Customers</span>
              <strong>{stats.totalCustomers}</strong>
              <small>{stats.activeCustomers} active</small>
            </div>
            <div className="admin-stat-card">
              <span>Pending Providers</span>
              <strong>{stats.providerByStatus?.pending ?? 0}</strong>
              <small>{stats.providerByStatus?.approved ?? 0} approved • {stats.providerByStatus?.rejected ?? 0} rejected</small>
            </div>
            <div className="admin-stat-card">
              <span>Total Bookings</span>
              <strong>{stats.totalBookings}</strong>
              <small>{stats.bookingsByStatus?.completed ?? 0} completed • {stats.bookingsByStatus?.cancelled ?? 0} cancelled</small>
            </div>
            <div className="admin-stat-card">
              <span>Reviews Moderation</span>
              <strong>{stats.totalReviews}</strong>
              <small>{stats.reportedReviews} reported for review</small>
            </div>
          </div>

          <SimpleBarChart
            title="Monthly Booking Volume & Completions"
            data={monthlyChartData}
            emptyMessage="Monthly trends will appear as bookings accumulate."
          />
        </section>
      )}

      {activeTab === "providers" && (
        <section className="admin-tab-panel">
          <div className="admin-filter-row">
            <input
              type="text"
              placeholder="Search provider name, category, email..."
              value={provSearch}
              onChange={(e) => setProvSearch(e.target.value)}
            />
            <select value={provStatusFilter} onChange={(e) => setProvStatusFilter(e.target.value)}>
              <option value="all">All Verification Statuses</option>
              <option value="pending">Pending Review</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
              <option value="suspended">Suspended</option>
            </select>
          </div>

          {providers.length === 0 ? (
            <div className="empty-state-card"><p>No providers match this filter.</p></div>
          ) : (
            <div className="admin-provider-list">
              {providers.map((p) => (
                <article key={p._id} className="admin-card">
                  <div className="admin-card-header">
                    <div>
                      <h3>{p.name}</h3>
                      <small>{p.category} • {p.location} • {formatCurrency(p.hourlyRate)}/hr • {p.email}</small>
                    </div>
                    <span className={`vbadge vbadge-${p.verificationStatus}`}>{p.verificationStatus}</span>
                  </div>
                  {(p.rejectionReason || p.suspendedReason) && (
                    <p className="moderation-reason-note">
                      Note: {p.rejectionReason || p.suspendedReason}
                    </p>
                  )}
                  <div className="booking-actions">
                    {p.verificationStatus !== "approved" && (
                      <button type="button" className="submit-button" onClick={() => handleQuickApprove(p)}>
                        Approve Provider
                      </button>
                    )}
                    {p.verificationStatus !== "rejected" && (
                      <button
                        type="button"
                        className="delete-button"
                        onClick={() => setDialogState({
                          kind: "provider-status",
                          id: p._id,
                          nextStatus: "rejected",
                          title: `Reject ${p.name}`,
                          message: "Rejected providers remain stored in the database and are hidden from customer search.",
                          confirmLabel: "Reject Application",
                          requireReason: true
                        })}
                      >
                        Reject
                      </button>
                    )}
                    {p.verificationStatus === "approved" && (
                      <button
                        type="button"
                        className="secondary-button"
                        onClick={() => setDialogState({
                          kind: "provider-status",
                          id: p._id,
                          nextStatus: "suspended",
                          title: `Suspend ${p.name}`,
                          message: "Suspending removes this provider from search while retaining booking history.",
                          confirmLabel: "Suspend Provider",
                          requireReason: true
                        })}
                      >
                        Suspend
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}

          {provPagination.totalPages > 1 && (
            <div className="pagination-bar">
              <button
                type="button"
                className="secondary-button"
                disabled={provPagination.page <= 1}
                onClick={() => setProvPagination((prev) => ({ ...prev, page: prev.page - 1 }))}
              >
                ← Prev
              </button>
              <span>Page {provPagination.page} of {provPagination.totalPages}</span>
              <button
                type="button"
                className="secondary-button"
                disabled={provPagination.page >= provPagination.totalPages}
                onClick={() => setProvPagination((prev) => ({ ...prev, page: prev.page + 1 }))}
              >
                Next →
              </button>
            </div>
          )}
        </section>
      )}

      {activeTab === "customers" && (
        <section className="admin-tab-panel">
          <div className="admin-filter-row">
            <input
              type="text"
              placeholder="Search customer by name, email, or city..."
              value={custSearch}
              onChange={(e) => setCustSearch(e.target.value)}
            />
          </div>
          <div className="responsive-table-wrap">
            <table className="admin-data-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>City</th>
                  <th>Bookings</th>
                  <th>Account Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {customers.map((c) => {
                  const active = c.isActive !== false;
                  return (
                    <tr key={c._id}>
                      <td>{c.name}</td>
                      <td>{c.email}</td>
                      <td>{c.city || "—"}</td>
                      <td>{c.bookingCount ?? 0}</td>
                      <td>
                        <span className={`vbadge ${active ? "vbadge-approved" : "vbadge-suspended"}`}>
                          {active ? "Active" : "Deactivated"}
                        </span>
                      </td>
                      <td>
                        <button
                          type="button"
                          className={active ? "delete-button" : "submit-button"}
                          onClick={() => setDialogState({
                            kind: "customer-status",
                            id: c._id,
                            isActive: !active,
                            title: active ? `Deactivate ${c.name}?` : `Reactivate ${c.name}?`,
                            message: active ? "Deactivated users cannot log in until reactivated." : "Allow this customer to sign in again.",
                            confirmLabel: active ? "Deactivate" : "Reactivate"
                          })}
                        >
                          {active ? "Deactivate" : "Reactivate"}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {activeTab === "bookings" && (
        <section className="admin-tab-panel">
          <div className="admin-filter-row">
            <input
              type="text"
              placeholder="Search ref, customer, or service..."
              value={bookingSearch}
              onChange={(e) => { setBookingSearch(e.target.value); setBookingPage(1); }}
            />
            <select value={bookingStatusFilter} onChange={(e) => { setBookingStatusFilter(e.target.value); setBookingPage(1); }}>
              <option value="all">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="confirmed">Confirmed</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>
          <div className="responsive-table-wrap">
            <table className="admin-data-table">
              <thead>
                <tr>
                  <th>Reference</th>
                  <th>Customer</th>
                  <th>Provider</th>
                  <th>Schedule (IST)</th>
                  <th>Est. Cost</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {adminBookings.map((b) => (
                  <tr key={b._id}>
                    <td><code>{b.bookingRef || b._id.slice(-6)}</code></td>
                    <td>{b.customerName}</td>
                    <td>{b.provider?.name || "N/A"}</td>
                    <td>{formatDateDisplay(b.date)} {b.startTime}–{b.endTime}</td>
                    <td>{formatCurrency(b.estimatedCost ?? b.provider?.hourlyRate ?? 0)}</td>
                    <td><span className={`bstatus bstatus-${b.status}`}>{b.status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {bookingPagination.totalPages > 1 && (
            <div className="pagination-bar">
              <button type="button" className="secondary-button" disabled={bookingPage <= 1} onClick={() => setBookingPage((p) => p - 1)}>← Prev</button>
              <span>Page {bookingPagination.page} of {bookingPagination.totalPages}</span>
              <button type="button" className="secondary-button" disabled={bookingPage >= bookingPagination.totalPages} onClick={() => setBookingPage((p) => p + 1)}>Next →</button>
            </div>
          )}
        </section>
      )}

      {activeTab === "reviews" && (
        <section className="admin-tab-panel">
          <div className="admin-filter-row">
            <label className="fav-filter-check">
              <input type="checkbox" checked={reportedOnly} onChange={(e) => setReportedOnly(e.target.checked)} />
              Show Reported Reviews Only
            </label>
          </div>
          <div className="review-list">
            {adminReviews.length === 0 ? (
              <div className="empty-state-card"><p>No reviews in moderation queue.</p></div>
            ) : (
              adminReviews.map((r) => (
                <article key={r._id} className="review-item">
                  <div className="review-top-row">
                    <div>
                      <strong>{r.reviewerName} → {r.provider?.name || "Provider"}</strong>
                      {r.reported && <span className="reported-flag">Reported: {r.reportReason}</span>}
                      {r.isHidden && <span className="hidden-flag">Hidden from public</span>}
                    </div>
                    <StarRatingDisplay rating={r.rating} />
                  </div>
                  <p className="review-comment">{r.comment}</p>
                  <div className="booking-actions">
                    <button
                      type="button"
                      className="secondary-button"
                      onClick={() => setDialogState({
                        kind: "review-mod",
                        id: r._id,
                        action: r.isHidden ? "unhide" : "hide",
                        title: r.isHidden ? "Restore Review Visibility?" : "Hide Review?",
                        message: "Hidden reviews do not count toward public rating averages.",
                        confirmLabel: r.isHidden ? "Unhide Review" : "Hide Review"
                      })}
                    >
                      {r.isHidden ? "Unhide" : "Hide"}
                    </button>
                    {r.reported && (
                      <button
                        type="button"
                        className="secondary-button"
                        onClick={() => setDialogState({
                          kind: "review-mod",
                          id: r._id,
                          action: "dismiss_report",
                          title: "Dismiss Report Flag?",
                          message: "Mark this review as cleared.",
                          confirmLabel: "Dismiss Report",
                          variant: "primary"
                        })}
                      >
                        Dismiss Flag
                      </button>
                    )}
                    <button
                      type="button"
                      className="delete-button"
                      onClick={() => setDialogState({
                        kind: "review-mod",
                        id: r._id,
                        action: "delete",
                        title: "Delete Review Permanently?",
                        message: "This removes the review from the database permanently.",
                        confirmLabel: "Delete Forever"
                      })}
                    >
                      Delete
                    </button>
                  </div>
                </article>
              ))
            )}
          </div>
        </section>
      )}

      {activeTab === "categories" && (
        <section className="admin-tab-panel">
          <form className="inline-category-form" onSubmit={handleCreateCategory}>
            <input
              type="text"
              placeholder="New service category name..."
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              required
            />
            <button type="submit" className="submit-button">+ Add Category</button>
          </form>

          <div className="responsive-table-wrap">
            <table className="admin-data-table">
              <thead>
                <tr>
                  <th>Category Name</th>
                  <th>Slug</th>
                  <th>Status</th>
                  <th>Toggle</th>
                </tr>
              </thead>
              <tbody>
                {categories.map((cat) => (
                  <tr key={cat._id}>
                    <td>{cat.name}</td>
                    <td><code>{cat.slug}</code></td>
                    <td><span className={`vbadge ${cat.isActive ? "vbadge-approved" : "vbadge-suspended"}`}>{cat.isActive ? "Active" : "Disabled"}</span></td>
                    <td>
                      <button type="button" className="secondary-button" onClick={() => handleToggleCategory(cat._id)}>
                        {cat.isActive ? "Disable" : "Enable"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {activeTab === "logs" && (
        <section className="admin-tab-panel">
          <h3>Administrator Activity Audit Trail</h3>
          <div className="responsive-table-wrap">
            <table className="admin-data-table">
              <thead>
                <tr>
                  <th>Timestamp (IST)</th>
                  <th>Actor</th>
                  <th>Action</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((log) => (
                  <tr key={log._id}>
                    <td>{formatTimestampIST(log.createdAt)}</td>
                    <td>{log.actorEmail} ({log.authMethod})</td>
                    <td><code>{log.action}</code></td>
                    <td>{log.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <ConfirmDialog
        open={Boolean(dialogState)}
        title={dialogState?.title || "Confirm Action"}
        message={dialogState?.message || ""}
        confirmLabel={dialogState?.confirmLabel || "Confirm"}
        variant={dialogState?.variant || "danger"}
        reasonRequired={Boolean(dialogState?.requireReason)}
        reasonLabel="Moderation Reason"
        reasonValue={dialogReason}
        onReasonChange={dialogState?.kind === "provider-status" ? setDialogReason : undefined}
        onConfirm={executeDialogAction}
        onCancel={() => {
          setDialogState(null);
          setDialogReason("");
        }}
        loading={dialogBusy}
      />
    </div>
  );
}
