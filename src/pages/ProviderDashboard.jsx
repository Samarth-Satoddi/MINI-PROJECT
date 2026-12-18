import { useCallback, useEffect, useMemo, useState } from "react";
import ConfirmDialog from "../components/ConfirmDialog";
import SimpleBarChart from "../components/SimpleBarChart";
import { StarRatingDisplay } from "../components/StarRating";
import { FeedbackToast } from "../components/FeedbackToast";
import { DashboardSkeleton } from "../components/LoadingSkeletons";
import { BellIcon, CalendarIcon, ChartIcon, ShieldCheckIcon } from "../components/Icons";
import { API_URL, handleAuthResponseStatus } from "../config/api";
import { SERVICE_CATEGORIES } from "../config/categories";
import { useAuth } from "../context/AuthContext";
import { useDocumentTitle } from "../hooks/useDocumentTitle";
import { formatCurrency, formatDateDisplay, formatTimestampIST, getTodayIST } from "../utils/formatters";

const WEEKDAYS = [
  { dow: 1, label: "Mon" },
  { dow: 2, label: "Tue" },
  { dow: 3, label: "Wed" },
  { dow: 4, label: "Thu" },
  { dow: 5, label: "Fri" },
  { dow: 6, label: "Sat" },
  { dow: 0, label: "Sun" }
];

export default function ProviderDashboard() {
  useDocumentTitle("Provider Dashboard");
  const { token, setProviderProfile } = useAuth();

  const [activeTab, setActiveTab] = useState("overview");
  const [provider, setProvider] = useState(null);
  const [bookings, setBookings] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [categories, setCategories] = useState(SERVICE_CATEGORIES);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [toast, setToast] = useState({ message: "", type: "success" });

  // Bookings filter & dialog state
  const [bookingFilter, setBookingFilter] = useState("all");
  const [actionDialog, setActionDialog] = useState(null);
  const [actionReason, setActionReason] = useState("");
  const [actionBusy, setActionBusy] = useState(false);

  // Availability form state
  const [slotDate, setSlotDate] = useState(getTodayIST());
  const [slotStart, setSlotStart] = useState("09:00");
  const [slotEnd, setSlotEnd] = useState("11:00");
  const [recurringDays, setRecurringDays] = useState([1, 3, 5]);
  const [recStart, setRecStart] = useState("10:00");
  const [recEnd, setRecEnd] = useState("12:00");
  const [recWeeks, setRecWeeks] = useState(4);
  const [availSaving, setAvailSaving] = useState(false);

  // Profile editor state
  const [profName, setProfName] = useState("");
  const [profCategory, setProfCategory] = useState("Electrician");
  const [profLocation, setProfLocation] = useState("");
  const [profPhone, setProfPhone] = useState("");
  const [profRate, setProfRate] = useState(0);
  const [profServicesText, setProfServicesText] = useState("");
  const [profDescription, setProfDescription] = useState("");
  const [profImage, setProfImage] = useState("");
  const [servicePrices, setServicePrices] = useState([]);
  const [profileSaving, setProfileSaving] = useState(false);

  // Review reply state
  const [replyTargetId, setReplyTargetId] = useState(null);
  const [replyText, setReplyText] = useState("");
  const [replySaving, setReplySaving] = useState(false);

  const syncProfileForm = useCallback((p) => {
    if (!p) return;
    setProfName(p.name || "");
    setProfCategory(p.category || "Electrician");
    setProfLocation(p.location || "");
    setProfPhone(p.phone || "");
    setProfRate(p.hourlyRate || 0);
    setProfServicesText(Array.isArray(p.services) ? p.services.join(", ") : "");
    setProfDescription(p.description || "");
    setProfImage(p.profileImage || "");
    setServicePrices(Array.isArray(p.servicePrices) ? p.servicePrices : []);
  }, []);

  const fetchDashboardSnapshot = useCallback(async () => {
    const [meRes, bookRes, notifRes, analyticsRes, catRes] = await Promise.all([
      fetch(`${API_URL}/api/providers/me`, { headers: { Authorization: `Bearer ${token}` } }),
      fetch(`${API_URL}/api/bookings`, { headers: { Authorization: `Bearer ${token}` } }),
      fetch(`${API_URL}/api/notifications`, { headers: { Authorization: `Bearer ${token}` } }),
      fetch(`${API_URL}/api/providers/me/analytics`, { headers: { Authorization: `Bearer ${token}` } }),
      fetch(`${API_URL}/api/categories`)
    ]);

    handleAuthResponseStatus(meRes.status);
    if (!meRes.ok) throw new Error("Failed to load provider workspace.");

    const meData = await meRes.json();
    const bData = bookRes.ok ? await bookRes.json() : [];
    const nData = notifRes.ok ? await notifRes.json() : [];
    const aData = analyticsRes.ok ? await analyticsRes.json() : null;
    const cData = catRes.ok ? await catRes.json() : [];
    let revData = [];
    if (meData?._id && meData.verificationStatus === "approved") {
      const revRes = await fetch(`${API_URL}/api/providers/${meData._id}/reviews`);
      if (revRes.ok) revData = await revRes.json();
    }

    return {
      meData,
      bookings: Array.isArray(bData) ? bData : [],
      notifications: Array.isArray(nData) ? nData : [],
      analytics: aData,
      categories: Array.isArray(cData) && cData.length > 0 ? cData.map((c) => c.name) : null,
      reviews: Array.isArray(revData) ? revData : []
    };
  }, [token]);

  const applyDashboardSnapshot = useCallback((snap) => {
    setProvider(snap.meData);
    setProviderProfile(snap.meData);
    syncProfileForm(snap.meData);
    setBookings(snap.bookings);
    setNotifications(snap.notifications);
    if (snap.analytics) setAnalytics(snap.analytics);
    if (snap.categories) setCategories(snap.categories);
    setReviews(snap.reviews);
    setError("");
  }, [setProviderProfile, syncProfileForm]);

  const loadDashboard = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError("");
    try {
      const snap = await fetchDashboardSnapshot();
      applyDashboardSnapshot(snap);
    } catch (err) {
      setError(err.message || "Could not load dashboard.");
    } finally {
      setLoading(false);
    }
  }, [token, fetchDashboardSnapshot, applyDashboardSnapshot]);

  useEffect(() => {
    if (!token) return;
    let active = true;
    fetchDashboardSnapshot()
      .then((snap) => {
        if (active) applyDashboardSnapshot(snap);
      })
      .catch((err) => {
        if (active) setError(err.message || "Could not load dashboard.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token, fetchDashboardSnapshot, applyDashboardSnapshot]);

  async function updateBookingStatus(bookingId, status, reason = "") {
    setActionBusy(true);
    try {
      const res = await fetch(`${API_URL}/api/bookings/${bookingId}/status`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ status, reason })
      });
      handleAuthResponseStatus(res.status);
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Failed to update booking status.");
      setToast({ message: `Booking marked ${status}.`, type: "success" });
      setActionDialog(null);
      setActionReason("");
      await loadDashboard();
    } catch (err) {
      setToast({ message: err.message, type: "error" });
    } finally {
      setActionBusy(false);
    }
  }

  async function handleAddSingleSlot(e) {
    e.preventDefault();
    if (!slotDate || !slotStart || !slotEnd || slotStart >= slotEnd) {
      setToast({ message: "Select a valid date and make sure end time is after start time.", type: "error" });
      return;
    }
    setAvailSaving(true);
    try {
      const nextAvailability = [
        ...(provider?.availability || []),
        { date: slotDate, startTime: slotStart, endTime: slotEnd, isAvailable: true }
      ];
      const res = await fetch(`${API_URL}/api/providers/me`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ availability: nextAvailability })
      });
      handleAuthResponseStatus(res.status);
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Could not add slot.");
      setProvider(data.provider);
      setToast({ message: "Time slot added to calendar.", type: "success" });
    } catch (err) {
      setToast({ message: err.message, type: "error" });
    } finally {
      setAvailSaving(false);
    }
  }

  async function handleDeleteSlot(targetSlot) {
    setAvailSaving(true);
    try {
      const nextAvailability = (provider?.availability || []).filter(
        (s) => !(s.date === targetSlot.date && s.startTime === targetSlot.startTime && s.endTime === targetSlot.endTime)
      );
      const res = await fetch(`${API_URL}/api/providers/me`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ availability: nextAvailability })
      });
      handleAuthResponseStatus(res.status);
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Could not remove slot.");
      setProvider(data.provider);
      setToast({ message: "Availability slot removed.", type: "success" });
    } catch (err) {
      setToast({ message: err.message, type: "error" });
    } finally {
      setAvailSaving(false);
    }
  }

  async function handleApplyRecurring(e) {
    e.preventDefault();
    if (recurringDays.length === 0) {
      setToast({ message: "Select at least one weekday.", type: "error" });
      return;
    }
    if (recStart >= recEnd) {
      setToast({ message: "Recurring end time must be after start time.", type: "error" });
      return;
    }
    setAvailSaving(true);
    try {
      const rules = recurringDays.map((dayOfWeek) => ({
        dayOfWeek,
        startTime: recStart,
        endTime: recEnd,
        isActive: true
      }));
      const res = await fetch(`${API_URL}/api/providers/me/recurring-availability`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ rules, weeksAhead: recWeeks })
      });
      handleAuthResponseStatus(res.status);
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Failed to generate recurring schedule.");
      setProvider((prev) => ({
        ...prev,
        availability: data.availability,
        recurringAvailability: data.recurringAvailability
      }));
      setToast({ message: `Recurring schedule applied for next ${recWeeks} weeks.`, type: "success" });
    } catch (err) {
      setToast({ message: err.message, type: "error" });
    } finally {
      setAvailSaving(false);
    }
  }

  function handleImageUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/jpg", "image/webp"].includes(file.type)) {
      setToast({ message: "Upload a PNG, JPEG, or WEBP image only.", type: "error" });
      return;
    }
    if (file.size > 280 * 1024) {
      setToast({ message: "Image file size must be 280 KB or smaller.", type: "error" });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setProfImage(reader.result);
      }
    };
    reader.readAsDataURL(file);
  }

  async function handleSaveProfile(e) {
    e.preventDefault();
    setProfileSaving(true);
    try {
      const servicesArr = profServicesText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const cleanedPrices = servicePrices
        .filter((item) => item.name?.trim())
        .map((item) => ({ name: item.name.trim(), price: Number(item.price) || 0 }));

      const res = await fetch(`${API_URL}/api/providers/me`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          name: profName.trim(),
          category: profCategory,
          location: profLocation.trim(),
          phone: profPhone.trim(),
          hourlyRate: Number(profRate) || 0,
          services: servicesArr,
          servicePrices: cleanedPrices,
          description: profDescription.trim(),
          profileImage: profImage.trim()
        })
      });
      handleAuthResponseStatus(res.status);
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Could not update profile.");
      setProvider(data.provider);
      setProviderProfile(data.provider);
      syncProfileForm(data.provider);
      setToast({ message: "Provider profile & pricing updated cleanly.", type: "success" });
    } catch (err) {
      setToast({ message: err.message, type: "error" });
    } finally {
      setProfileSaving(false);
    }
  }

  async function handleReplySubmit(reviewId) {
    if (!replyText.trim()) return;
    setReplySaving(true);
    try {
      const res = await fetch(`${API_URL}/api/reviews/${reviewId}/reply`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ replyText: replyText.trim() })
      });
      handleAuthResponseStatus(res.status);
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Could not save reply.");
      setReviews((prev) => prev.map((r) => (r._id === reviewId ? data.review : r)));
      setReplyTargetId(null);
      setReplyText("");
      setToast({ message: "Reply posted to review.", type: "success" });
    } catch (err) {
      setToast({ message: err.message, type: "error" });
    } finally {
      setReplySaving(false);
    }
  }

  async function markNotifRead(id) {
    await fetch(`${API_URL}/api/notifications/${id}/read`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${token}` }
    });
    setNotifications((prev) => prev.map((n) => (n._id === id ? { ...n, isRead: true } : n)));
  }

  async function markAllRead() {
    await fetch(`${API_URL}/api/notifications/read-all`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${token}` }
    });
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
  }

  async function deleteNotif(id) {
    await fetch(`${API_URL}/api/notifications/${id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` }
    });
    setNotifications((prev) => prev.filter((n) => n._id !== id));
  }

  const filteredBookings = useMemo(() => {
    if (bookingFilter === "all") return bookings;
    return bookings.filter((b) => b.status === bookingFilter);
  }, [bookings, bookingFilter]);

  const calendarGrouped = useMemo(() => {
    const groups = new Map();
    const sorted = [...(provider?.availability || [])].sort((a, b) =>
      a.date === b.date ? a.startTime.localeCompare(b.startTime) : a.date.localeCompare(b.date)
    );
    sorted.forEach((slot) => {
      if (!groups.has(slot.date)) groups.set(slot.date, []);
      groups.get(slot.date).push(slot);
    });
    return [...groups.entries()];
  }, [provider?.availability]);

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  if (loading) {
    return (
      <div className="page-container">
        <DashboardSkeleton />
      </div>
    );
  }

  if (error || !provider) {
    return (
      <div className="page-container">
        <div className="error-state-box">
          <p className="error-text">{error || "Provider workspace unavailable."}</p>
          <button type="button" className="secondary-button" onClick={loadDashboard}>Retry</button>
        </div>
      </div>
    );
  }

  const chartData = (analytics?.monthlyStats || []).map((m) => ({
    label: m.month,
    value: m.bookings,
    displayValue: `${m.bookings} (${m.completed} done)`
  }));

  return (
    <div className="page-container page-enter">
      {toast.message && (
        <FeedbackToast message={toast.message} type={toast.type} onDone={() => setToast({ message: "", type: "success" })} />
      )}

      <div className="page-header-row">
        <div>
          <h1>Provider Workspace — {provider.name}</h1>
          <p>Manage appointments, weekly schedules, service pricing, reviews, and performance estimates.</p>
        </div>
        <span className={`vbadge vbadge-${provider.verificationStatus}`}>
          <ShieldCheckIcon size={15} /> Status: {provider.verificationStatus?.toUpperCase()}
        </span>
      </div>

      {provider.verificationStatus !== "approved" && (
        <div className="db-banner db-banner--error" role="status">
          {provider.verificationStatus === "pending" && "Your profile is awaiting administrator verification. Once approved, customers can discover and book your services."}
          {provider.verificationStatus === "rejected" && `Profile verification declined. ${provider.rejectionReason ? `Reason: ${provider.rejectionReason}` : "Update your details and request re-review."}`}
          {provider.verificationStatus === "suspended" && `Profile is temporarily suspended. ${provider.suspendedReason ? `Reason: ${provider.suspendedReason}` : ""}`}
        </div>
      )}

      <div className="db-tabs" role="tablist" aria-label="Provider dashboard sections">
        <button type="button" role="tab" aria-selected={activeTab === "overview"} className={`db-tab-btn ${activeTab === "overview" ? "active" : ""}`} onClick={() => setActiveTab("overview")}>
          <ChartIcon size={15} /> Overview &amp; Analytics
        </button>
        <button type="button" role="tab" aria-selected={activeTab === "bookings"} className={`db-tab-btn ${activeTab === "bookings" ? "active" : ""}`} onClick={() => setActiveTab("bookings")}>
          Bookings ({bookings.length})
        </button>
        <button type="button" role="tab" aria-selected={activeTab === "availability"} className={`db-tab-btn ${activeTab === "availability" ? "active" : ""}`} onClick={() => setActiveTab("availability")}>
          <CalendarIcon size={15} /> Availability
        </button>
        <button type="button" role="tab" aria-selected={activeTab === "profile"} className={`db-tab-btn ${activeTab === "profile" ? "active" : ""}`} onClick={() => setActiveTab("profile")}>
          Profile &amp; Pricing
        </button>
        <button type="button" role="tab" aria-selected={activeTab === "reviews"} className={`db-tab-btn ${activeTab === "reviews" ? "active" : ""}`} onClick={() => setActiveTab("reviews")}>
          Reviews ({reviews.length})
        </button>
        <button type="button" role="tab" aria-selected={activeTab === "notifications"} className={`db-tab-btn ${activeTab === "notifications" ? "active" : ""}`} onClick={() => setActiveTab("notifications")}>
          <BellIcon size={15} /> Alerts ({unreadCount})
        </button>
      </div>

      {activeTab === "overview" && (
        <section className="db-tab-panel">
          <div className="db-stats-grid">
            <div className="db-stat-card">
              <span>Total Requests</span>
              <strong>{analytics?.totalBookings ?? bookings.length}</strong>
            </div>
            <div className="db-stat-card">
              <span>Pending</span>
              <strong>{analytics?.byStatus?.pending ?? bookings.filter((b) => b.status === "pending").length}</strong>
            </div>
            <div className="db-stat-card">
              <span>Confirmed</span>
              <strong>{analytics?.byStatus?.confirmed ?? bookings.filter((b) => b.status === "confirmed").length}</strong>
            </div>
            <div className="db-stat-card">
              <span>Completed</span>
              <strong>{analytics?.byStatus?.completed ?? bookings.filter((b) => b.status === "completed").length}</strong>
            </div>
            <div className="db-stat-card">
              <span>Cancelled</span>
              <strong>{(analytics?.byStatus?.cancelled ?? 0) + (analytics?.byStatus?.rejected ?? 0)}</strong>
            </div>
            <div className="db-stat-card">
              <span>Available Slots</span>
              <strong>{(provider?.availability || []).filter((s) => s.isAvailable && s.date >= getTodayIST()).length}</strong>
            </div>
            <div className="db-stat-card">
              <span>Average Rating</span>
              <strong>
                {(analytics?.totalReviews ?? reviews.length) > 0
                  ? `${Number(analytics?.averageRating || provider.averageRating || 0).toFixed(1)} ★`
                  : "No reviews"}
              </strong>
            </div>
            <div className="db-stat-card">
              <span>Total Reviews</span>
              <strong>{analytics?.totalReviews ?? reviews.length}</strong>
            </div>
            <div className="db-stat-card">
              <span>Estimated Earnings</span>
              <strong>{formatCurrency(analytics?.estimatedEarnings ?? 0)}</strong>
              <small className="stat-disclaimer">Estimate only (not settled payments)</small>
            </div>
          </div>

          <div className="analytics-two-col">
            <SimpleBarChart
              title="Monthly Bookings Performance"
              data={chartData}
              emptyMessage="Completed and active bookings will chart monthly here."
            />

            <div className="analytics-chart-card">
              <h4>Ratings &amp; Reputation</h4>
              <div className="rating-big-summary">
                <strong>{(analytics?.averageRating || provider.averageRating || 0).toFixed(1)}</strong>
                <div>
                  <StarRatingDisplay rating={analytics?.averageRating || provider.averageRating || 0} showNumeric={false} />
                  <small>{analytics?.totalReviews ?? reviews.length} customer reviews</small>
                </div>
              </div>
              <p className="analytics-note">
                {analytics?.earningsDisclaimer || "Estimated earnings reflect completed bookings priced from your hourly or flat service rates and are not processed online payments."}
              </p>
            </div>
          </div>
        </section>
      )}

      {activeTab === "bookings" && (
        <section className="db-tab-panel">
          <div className="status-filter-pills">
            {["all", "pending", "confirmed", "completed", "cancelled", "rejected"].map((st) => (
              <button
                key={st}
                type="button"
                className={`filter-pill ${bookingFilter === st ? "active" : ""}`}
                onClick={() => setBookingFilter(st)}
              >
                {st === "all" ? "All Requests" : st[0].toUpperCase() + st.slice(1)}
              </button>
            ))}
          </div>

          {filteredBookings.length === 0 ? (
            <div className="empty-state-card">
              <p>No bookings match this filter.</p>
            </div>
          ) : (
            <div className="db-booking-list">
              {filteredBookings.map((b) => (
                <article key={b._id} className="db-booking-card">
                  <div className="booking-header-row">
                    <div>
                      <span className="booking-ref-tag">{b.bookingRef || "BOOKING"}</span>
                      <h3>{b.customerName} — {b.service}</h3>
                      <small>{b.customerEmail}</small>
                    </div>
                    <span className={`bstatus bstatus-${b.status}`}>{b.status}</span>
                  </div>

                  <div className="booking-details-grid">
                    <p><strong>Date:</strong> {formatDateDisplay(b.date)} (IST)</p>
                    <p><strong>Window:</strong> {b.startTime} – {b.endTime}</p>
                    <p><strong>Est. Value:</strong> {formatCurrency(b.estimatedCost ?? provider.hourlyRate ?? 0)}</p>
                  </div>
                  {b.notes && <p className="booking-notes"><strong>Notes:</strong> {b.notes}</p>}

                  <div className="booking-actions">
                    {b.status === "pending" && (
                      <>
                        <button type="button" className="submit-button" onClick={() => updateBookingStatus(b._id, "confirmed")}>
                          Accept Request
                        </button>
                        <button
                          type="button"
                          className="delete-button"
                          onClick={() => setActionDialog({ booking: b, status: "rejected", title: "Decline Booking Request", message: "Declining frees up this slot immediately.", requireReason: false })}
                        >
                          Decline
                        </button>
                      </>
                    )}
                    {b.status === "confirmed" && (
                      <>
                        <button type="button" className="submit-button" onClick={() => updateBookingStatus(b._id, "completed")}>
                          Mark Completed
                        </button>
                        <button
                          type="button"
                          className="delete-button"
                          onClick={() => setActionDialog({ booking: b, status: "cancelled", title: "Cancel Confirmed Booking", message: "Are you sure you want to cancel this confirmed appointment?", requireReason: true })}
                        >
                          Cancel
                        </button>
                      </>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {activeTab === "availability" && (
        <section className="db-tab-panel">
          <div className="profile-two-col">
            <form className="profile-card" onSubmit={handleAddSingleSlot}>
              <h3>Add Single Time Slot (IST)</h3>
              <div className="form-group">
                <label htmlFor="slot-date">Date</label>
                <input id="slot-date" type="date" min={getTodayIST()} value={slotDate} onChange={(e) => setSlotDate(e.target.value)} required />
              </div>
              <div className="two-col-inline">
                <div className="form-group">
                  <label htmlFor="slot-start">Start Time</label>
                  <input id="slot-start" type="time" value={slotStart} onChange={(e) => setSlotStart(e.target.value)} required />
                </div>
                <div className="form-group">
                  <label htmlFor="slot-end">End Time</label>
                  <input id="slot-end" type="time" value={slotEnd} onChange={(e) => setSlotEnd(e.target.value)} required />
                </div>
              </div>
              <button type="submit" className="submit-button" disabled={availSaving}>
                {availSaving ? "Saving..." : "+ Add Single Slot"}
              </button>
            </form>

            <form className="profile-card" onSubmit={handleApplyRecurring}>
              <h3>Recurring Weekly Availability</h3>
              <p className="panel-subtitle">Quickly populate repeating weekly time slots without overriding active bookings.</p>
              <div className="weekday-chips">
                {WEEKDAYS.map((w) => {
                  const active = recurringDays.includes(w.dow);
                  return (
                    <button
                      key={w.dow}
                      type="button"
                      className={`filter-pill ${active ? "active" : ""}`}
                      onClick={() =>
                        setRecurringDays((prev) =>
                          prev.includes(w.dow) ? prev.filter((d) => d !== w.dow) : [...prev, w.dow]
                        )
                      }
                    >
                      {w.label}
                    </button>
                  );
                })}
              </div>
              <div className="two-col-inline">
                <div className="form-group">
                  <label htmlFor="rec-start">Start</label>
                  <input id="rec-start" type="time" value={recStart} onChange={(e) => setRecStart(e.target.value)} required />
                </div>
                <div className="form-group">
                  <label htmlFor="rec-end">End</label>
                  <input id="rec-end" type="time" value={recEnd} onChange={(e) => setRecEnd(e.target.value)} required />
                </div>
                <div className="form-group">
                  <label htmlFor="rec-weeks">Weeks</label>
                  <select id="rec-weeks" value={recWeeks} onChange={(e) => setRecWeeks(Number(e.target.value))}>
                    <option value={2}>2 weeks</option>
                    <option value={4}>4 weeks</option>
                    <option value={8}>8 weeks</option>
                  </select>
                </div>
              </div>
              <button type="submit" className="submit-button" disabled={availSaving}>
                {availSaving ? "Applying..." : "Apply Weekly Schedule"}
              </button>
            </form>
          </div>

          <section className="calendar-agenda-section">
            <h3>Availability Calendar View</h3>
            {calendarGrouped.length === 0 ? (
              <p className="empty-state">No time slots added yet.</p>
            ) : (
              <div className="calendar-days-grid">
                {calendarGrouped.map(([dateKey, daySlots]) => (
                  <div key={dateKey} className="calendar-day-card">
                    <h4>{formatDateDisplay(dateKey)}</h4>
                    <div className="db-slots-list">
                      {daySlots.map((slot) => (
                        <div key={`${slot.date}-${slot.startTime}-${slot.endTime}`} className="db-slot-item">
                          <div>
                            <strong>{slot.startTime} – {slot.endTime}</strong>
                            <span className={`slot-status-tag ${slot.isAvailable ? "open" : "locked"}`}>
                              {slot.isAvailable ? "Open" : "Booked"}
                            </span>
                          </div>
                          {slot.isAvailable && (
                            <button
                              type="button"
                              className="text-button"
                              disabled={availSaving}
                              onClick={() => handleDeleteSlot(slot)}
                            >
                              Remove
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </section>
      )}

      {activeTab === "profile" && (
        <section className="db-tab-panel">
          <form className="profile-card" onSubmit={handleSaveProfile}>
            <h3>Professional Profile &amp; Service Pricing</h3>
            <div className="profile-image-editor">
              {profImage ? (
                <img src={profImage} alt="Provider preview" className="provider-avatar-lg" />
              ) : (
                <div className="provider-avatar-lg-fallback">{profName?.slice(0, 2).toUpperCase() || "PR"}</div>
              )}
              <div className="image-upload-controls">
                <div className="form-group">
                  <label htmlFor="prov-img-upload">Upload Photo (PNG/JPEG/WEBP, max 280 KB)</label>
                  <input id="prov-img-upload" type="file" accept="image/png,image/jpeg,image/webp" onChange={handleImageUpload} />
                </div>
                <div className="form-group">
                  <label htmlFor="prov-img-url">Or Image URL</label>
                  <input id="prov-img-url" type="url" value={profImage} onChange={(e) => setProfImage(e.target.value)} placeholder="https://..." />
                </div>
              </div>
            </div>

            <div className="profile-two-col">
              <div className="form-group">
                <label htmlFor="pd-name">Business / Display Name</label>
                <input id="pd-name" type="text" value={profName} onChange={(e) => setProfName(e.target.value)} required />
              </div>
              <div className="form-group">
                <label htmlFor="pd-cat">Primary Category</label>
                <select id="pd-cat" value={profCategory} onChange={(e) => setProfCategory(e.target.value)}>
                  {categories.map((cat) => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label htmlFor="pd-loc">City / Locality</label>
                <input id="pd-loc" type="text" value={profLocation} onChange={(e) => setProfLocation(e.target.value)} required />
              </div>
              <div className="form-group">
                <label htmlFor="pd-phone">Contact Phone</label>
                <input id="pd-phone" type="tel" value={profPhone} onChange={(e) => setProfPhone(e.target.value)} />
              </div>
              <div className="form-group">
                <label htmlFor="pd-rate">Base Hourly Rate (₹)</label>
                <input id="pd-rate" type="number" min="0" value={profRate} onChange={(e) => setProfRate(e.target.value)} required />
              </div>
              <div className="form-group">
                <label htmlFor="pd-srvs">Services Offered (comma-separated)</label>
                <input id="pd-srvs" type="text" value={profServicesText} onChange={(e) => setProfServicesText(e.target.value)} />
              </div>
            </div>

            <div className="form-group">
              <label htmlFor="pd-desc">Professional Bio</label>
              <textarea id="pd-desc" rows={3} value={profDescription} onChange={(e) => setProfDescription(e.target.value)} />
            </div>

            <div className="service-pricing-builder">
              <div className="section-header-inline">
                <h4>Service-Specific Fixed Pricing (Optional)</h4>
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => setServicePrices((prev) => [...prev, { name: "", price: 0 }])}
                >
                  + Add Service Price
                </button>
              </div>
              {servicePrices.map((row, idx) => (
                <div key={idx} className="price-row-inputs">
                  <input
                    type="text"
                    placeholder="Service name (e.g. Tap Repair)"
                    value={row.name}
                    onChange={(e) =>
                      setServicePrices((prev) => prev.map((it, i) => (i === idx ? { ...it, name: e.target.value } : it)))
                    }
                  />
                  <input
                    type="number"
                    min="0"
                    placeholder="Price (₹)"
                    value={row.price}
                    onChange={(e) =>
                      setServicePrices((prev) => prev.map((it, i) => (i === idx ? { ...it, price: e.target.value } : it)))
                    }
                  />
                  <button
                    type="button"
                    className="delete-button"
                    onClick={() => setServicePrices((prev) => prev.filter((_, i) => i !== idx))}
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>

            <button type="submit" className="submit-button" disabled={profileSaving}>
              {profileSaving ? "Saving Profile..." : "Save All Profile Changes"}
            </button>
          </form>
        </section>
      )}

      {activeTab === "reviews" && (
        <section className="db-tab-panel">
          <h3>Customer Reviews &amp; Official Replies</h3>
          {reviews.length === 0 ? (
            <div className="empty-state-card">
              <p>No customer reviews have been submitted yet.</p>
            </div>
          ) : (
            <div className="review-list">
              {reviews.map((rev) => (
                <article key={rev._id} className="review-item">
                  <div className="review-top-row">
                    <div>
                      <strong>{rev.reviewerName}</strong>
                      <small className="review-date">{formatTimestampIST(rev.createdAt)}</small>
                    </div>
                    <StarRatingDisplay rating={rev.rating} />
                  </div>
                  <p className="review-comment">{rev.comment}</p>

                  {rev.providerReply?.text && (
                    <div className="provider-reply-box">
                      <strong>Your Published Reply</strong>
                      <p>{rev.providerReply.text}</p>
                    </div>
                  )}

                  {replyTargetId === rev._id ? (
                    <div className="review-edit-box">
                      <textarea
                        rows={2}
                        value={replyText}
                        onChange={(e) => setReplyText(e.target.value)}
                        placeholder="Write a helpful public response..."
                      />
                      <div className="booking-actions">
                        <button type="button" className="submit-button" disabled={replySaving} onClick={() => handleReplySubmit(rev._id)}>
                          {replySaving ? "Posting..." : "Post Reply"}
                        </button>
                        <button type="button" className="secondary-button" onClick={() => setReplyTargetId(null)}>
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="secondary-button"
                      onClick={() => {
                        setReplyTargetId(rev._id);
                        setReplyText(rev.providerReply?.text || "");
                      }}
                    >
                      {rev.providerReply?.text ? "Edit Reply" : "Reply to Customer"}
                    </button>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {activeTab === "notifications" && (
        <section className="db-tab-panel">
          <div className="section-header-inline">
            <h3>Provider Notifications</h3>
            {unreadCount > 0 && (
              <button type="button" className="secondary-button" onClick={markAllRead}>
                Mark All Read
              </button>
            )}
          </div>
          {notifications.length === 0 ? (
            <div className="empty-state-card">
              <p>No notifications yet.</p>
            </div>
          ) : (
            <div className="db-notif-list">
              {notifications.map((n) => (
                <article key={n._id} className={`db-notif-item ${!n.isRead ? "is-unread" : ""}`}>
                  <div className="notif-content-col">
                    <strong>{n.title}</strong>
                    <p>{n.message}</p>
                    <small>{formatTimestampIST(n.createdAt)} IST</small>
                  </div>
                  <div className="booking-actions">
                    {!n.isRead && (
                      <button type="button" className="secondary-button" onClick={() => markNotifRead(n._id)}>
                        Mark Read
                      </button>
                    )}
                    <button type="button" className="text-button" onClick={() => deleteNotif(n._id)}>
                      Dismiss
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      <ConfirmDialog
        open={Boolean(actionDialog)}
        title={actionDialog?.title || "Confirm"}
        message={actionDialog?.message || ""}
        confirmLabel={actionDialog?.status === "rejected" ? "Decline Request" : "Cancel Appointment"}
        variant="danger"
        reasonRequired={Boolean(actionDialog?.requireReason)}
        reasonLabel="Reason"
        reasonValue={actionReason}
        onReasonChange={setActionReason}
        onConfirm={() => updateBookingStatus(actionDialog.booking._id, actionDialog.status, actionReason)}
        onCancel={() => {
          setActionDialog(null);
          setActionReason("");
        }}
        loading={actionBusy}
      />
    </div>
  );
}
