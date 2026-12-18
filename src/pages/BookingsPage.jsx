import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import ConfirmDialog from "../components/ConfirmDialog";
import { FeedbackToast } from "../components/FeedbackToast";
import { StarRatingInput } from "../components/StarRating";
import { BookingsListSkeleton } from "../components/LoadingSkeletons";
import { BellIcon, CalendarIcon, DownloadIcon } from "../components/Icons";
import { API_URL, handleAuthResponseStatus } from "../config/api";
import { useAuth } from "../context/AuthContext";
import { useDocumentTitle } from "../hooks/useDocumentTitle";
import {
  BOOKING_STATUS_STEPS,
  downloadBookingReceipt,
  formatCurrency,
  formatDateDisplay,
  formatTimestampIST,
  isSlotPastIST
} from "../utils/formatters";

export default function BookingsPage() {
  useDocumentTitle("My Bookings & Notifications");
  const { token, user } = useAuth();

  const [bookings, setBookings] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [activeTab, setActiveTab] = useState("bookings");
  const [statusFilter, setStatusFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [toast, setToast] = useState({ message: "", type: "success" });

  // Cancel confirmation dialog
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelSubmitting, setCancelSubmitting] = useState(false);

  // Reschedule modal/panel state
  const [rescheduleBooking, setRescheduleBooking] = useState(null);
  const [availableSlots, setAvailableSlots] = useState([]);
  const [selectedNewSlotKey, setSelectedNewSlotKey] = useState("");
  const [reschedNotes, setReschedNotes] = useState("");
  const [reschedLoading, setReschedLoading] = useState(false);

  // Review state keyed by bookingId
  const [reviewFormOpenId, setReviewFormOpenId] = useState(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState("");
  const [reviewedBookingIds, setReviewedBookingIds] = useState(new Set());
  const [reviewSubmitting, setReviewSubmitting] = useState(false);

  const fetchAndApplyData = useCallback(async () => {
    const [bookRes, notifRes] = await Promise.all([
      fetch(`${API_URL}/api/bookings`, {
        headers: { Authorization: `Bearer ${token}` }
      }),
      fetch(`${API_URL}/api/notifications`, {
        headers: { Authorization: `Bearer ${token}` }
      })
    ]);

    handleAuthResponseStatus(bookRes.status);
    if (!bookRes.ok) throw new Error("Failed to fetch your bookings.");
    const bookData = await bookRes.json();
    const notifData = notifRes.ok ? await notifRes.json() : [];
    return {
      bookings: Array.isArray(bookData) ? bookData : [],
      notifications: Array.isArray(notifData) ? notifData : []
    };
  }, [token]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await fetchAndApplyData();
      setBookings(result.bookings);
      setNotifications(result.notifications);
    } catch (err) {
      setError(err.message || "Error loading dashboard.");
    } finally {
      setLoading(false);
    }
  }, [fetchAndApplyData]);

  useEffect(() => {
    if (!token) return;
    let active = true;
    fetchAndApplyData()
      .then((result) => {
        if (!active) return;
        setBookings(result.bookings);
        setNotifications(result.notifications);
        setError("");
      })
      .catch((err) => {
        if (active) setError(err.message || "Error loading dashboard.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token, fetchAndApplyData]);

  async function confirmCancelBooking() {
    if (!cancelTarget) return;
    setCancelSubmitting(true);
    try {
      const res = await fetch(`${API_URL}/api/bookings/${cancelTarget._id}/status`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ status: "cancelled", reason: cancelReason })
      });
      handleAuthResponseStatus(res.status);
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Could not cancel booking.");
      setToast({ message: "Booking cancelled and slot released.", type: "success" });
      setCancelTarget(null);
      setCancelReason("");
      await loadData();
    } catch (err) {
      setToast({ message: err.message, type: "error" });
    } finally {
      setCancelSubmitting(false);
    }
  }

  async function openReschedulePanel(booking) {
    setRescheduleBooking(booking);
    setReschedNotes(booking.notes || "");
    setSelectedNewSlotKey("");
    setAvailableSlots([]);
    try {
      const providerId = booking.provider?._id || booking.provider;
      const res = await fetch(`${API_URL}/api/providers/${providerId}/availability`);
      if (res.ok) {
        const slots = await res.json();
        const openFuture = (Array.isArray(slots) ? slots : []).filter(
          (s) => s.isAvailable && !isSlotPastIST(s.date, s.startTime)
        );
        setAvailableSlots(openFuture);
      }
    } catch {
      setAvailableSlots([]);
    }
  }

  async function submitReschedule(e) {
    e.preventDefault();
    if (!rescheduleBooking) return;
    const chosenSlot = availableSlots.find(
      (s) => `${s.date}|${s.startTime}|${s.endTime}` === selectedNewSlotKey
    );
    if (!chosenSlot) {
      setToast({ message: "Select a new available time slot first.", type: "error" });
      return;
    }

    setReschedLoading(true);
    try {
      const res = await fetch(`${API_URL}/api/bookings/${rescheduleBooking._id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          date: chosenSlot.date,
          startTime: chosenSlot.startTime,
          endTime: chosenSlot.endTime,
          notes: reschedNotes
        })
      });
      handleAuthResponseStatus(res.status);
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Could not reschedule appointment.");
      setToast({ message: "Appointment rescheduled safely.", type: "success" });
      setRescheduleBooking(null);
      await loadData();
    } catch (err) {
      setToast({ message: err.message, type: "error" });
    } finally {
      setReschedLoading(false);
    }
  }

  async function submitReview(booking) {
    const providerId = booking.provider?._id || booking.provider;
    setReviewSubmitting(true);
    try {
      const res = await fetch(`${API_URL}/api/providers/${providerId}/reviews`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          bookingId: booking._id,
          rating: reviewRating,
          comment: reviewComment.trim(),
          reviewerName: user?.name
        })
      });
      handleAuthResponseStatus(res.status);
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Could not submit review.");
      setReviewedBookingIds((prev) => new Set([...prev, booking._id]));
      setReviewFormOpenId(null);
      setReviewComment("");
      setToast({ message: "Thank you! Your verified review has been published.", type: "success" });
    } catch (err) {
      if (err.message?.toLowerCase().includes("already submitted")) {
        setReviewedBookingIds((prev) => new Set([...prev, booking._id]));
      }
      setToast({ message: err.message, type: "error" });
    } finally {
      setReviewSubmitting(false);
    }
  }

  async function markNotifRead(id) {
    try {
      await fetch(`${API_URL}/api/notifications/${id}/read`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${token}` }
      });
      setNotifications((prev) => prev.map((n) => (n._id === id ? { ...n, isRead: true } : n)));
    } catch {
      // Ignore transient error
    }
  }

  async function markAllNotifsRead() {
    try {
      await fetch(`${API_URL}/api/notifications/read-all`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${token}` }
      });
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setToast({ message: "All notifications marked as read.", type: "success" });
    } catch {
      // Ignore transient error
    }
  }

  const filteredBookings = useMemo(() => {
    if (statusFilter === "all") return bookings;
    return bookings.filter((b) => b.status === statusFilter);
  }, [bookings, statusFilter]);

  const unreadNotifsCount = notifications.filter((n) => !n.isRead).length;
  const customerStats = useMemo(() => {
    const total = bookings.length;
    const upcoming = bookings.filter((b) => b.status === "pending" || b.status === "confirmed").length;
    const completed = bookings.filter((b) => b.status === "completed").length;
    const cancelled = bookings.filter((b) => b.status === "cancelled" || b.status === "rejected").length;
    const reviewsSubmitted = bookings.filter((b) => b.hasReview || reviewedBookingIds.has(b._id)).length;
    return { total, upcoming, completed, cancelled, reviewsSubmitted };
  }, [bookings, reviewedBookingIds]);

  return (
    <div className="page-container page-enter">
      {toast.message && (
        <FeedbackToast message={toast.message} type={toast.type} onDone={() => setToast({ message: "", type: "success" })} />
      )}

      <div className="page-header-row">
        <div>
          <h1>My Bookings</h1>
          <p>Manage appointments, track booking progress, reschedule slots, and review completed services.</p>
        </div>
        <div className="customer-quick-links">
          <Link to="/services" className="submit-button">+ Book Another Service</Link>
        </div>
      </div>

      <div className="db-stats-grid customer-stats-grid" aria-label="Customer booking summary">
        <div className="db-stat-card">
          <span>Total Bookings</span>
          <strong>{customerStats.total}</strong>
        </div>
        <div className="db-stat-card">
          <span>Upcoming</span>
          <strong>{customerStats.upcoming}</strong>
        </div>
        <div className="db-stat-card">
          <span>Completed</span>
          <strong>{customerStats.completed}</strong>
        </div>
        <div className="db-stat-card">
          <span>Cancelled</span>
          <strong>{customerStats.cancelled}</strong>
        </div>
        <div className="db-stat-card">
          <span>Submitted Reviews</span>
          <strong>{customerStats.reviewsSubmitted}</strong>
        </div>
      </div>

      <div className="db-tabs" role="tablist" aria-label="Customer workspace sections">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "bookings"}
          className={`db-tab-btn ${activeTab === "bookings" ? "active" : ""}`}
          onClick={() => setActiveTab("bookings")}
        >
          <CalendarIcon size={16} /> Appointments ({bookings.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "notifications"}
          className={`db-tab-btn ${activeTab === "notifications" ? "active" : ""}`}
          onClick={() => setActiveTab("notifications")}
        >
          <BellIcon size={16} /> Notifications ({unreadNotifsCount} unread)
        </button>
      </div>

      {loading ? (
        <BookingsListSkeleton count={3} />
      ) : error ? (
        <div className="error-state-box">
          <p className="error-text">{error}</p>
          <button type="button" className="secondary-button" onClick={loadData}>Retry</button>
        </div>
      ) : activeTab === "notifications" ? (
        <section className="notif-panel-box">
          <div className="section-header-inline">
            <h3>Booking Activity Notifications</h3>
            {unreadNotifsCount > 0 && (
              <button type="button" className="secondary-button" onClick={markAllNotifsRead}>
                Mark All Read
              </button>
            )}
          </div>
          {notifications.length === 0 ? (
            <div className="empty-state-card">
              <p>No notifications yet. You will be notified when providers confirm, complete, or update bookings.</p>
            </div>
          ) : (
            <div className="db-notif-list">
              {notifications.map((n) => (
                <article key={n._id} className={`db-notif-item ${!n.isRead ? "is-unread" : ""}`}>
                  <div className="notif-content-col">
                    <div className="notif-title-line">
                      <strong>{n.title}</strong>
                      {!n.isRead && <span className="db-notif-dot" aria-label="Unread" />}
                    </div>
                    <p>{n.message}</p>
                    <small>{formatTimestampIST(n.createdAt)} IST</small>
                  </div>
                  {!n.isRead && (
                    <button type="button" className="secondary-button" onClick={() => markNotifRead(n._id)}>
                      Mark Read
                    </button>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      ) : (
        <>
          <div className="status-filter-pills" role="group" aria-label="Filter bookings by status">
            {["all", "pending", "confirmed", "completed", "cancelled", "rejected"].map((st) => (
              <button
                key={st}
                type="button"
                className={`filter-pill ${statusFilter === st ? "active" : ""}`}
                onClick={() => setStatusFilter(st)}
              >
                {st === "all" ? "All Bookings" : st[0].toUpperCase() + st.slice(1)}
              </button>
            ))}
          </div>

          {filteredBookings.length === 0 ? (
            <div className="empty-state-card">
              <h3>No bookings in this view</h3>
              <p>Browse verified local professionals to schedule your next appointment.</p>
              <Link to="/services" className="submit-button">Find Services</Link>
            </div>
          ) : (
            <div className="booking-list">
              {filteredBookings.map((booking) => {
                const canModify = ["pending", "confirmed"].includes(booking.status);
                const isCompleted = booking.status === "completed";
                const isClosedNegative = ["cancelled", "rejected"].includes(booking.status);
                const isReviewed = reviewedBookingIds.has(booking._id) || Boolean(booking.hasReview);

                return (
                  <article key={booking._id} className="booking-item">
                    <div className="booking-header-row">
                      <div>
                        <span className="booking-ref-tag">{booking.bookingRef || "BOOKING"}</span>
                        <h3>{booking.provider?.name || "Service Provider"} — {booking.service}</h3>
                      </div>
                      <span className={`bstatus bstatus-${booking.status}`}>{booking.status}</span>
                    </div>

                    <div className="booking-timeline" aria-label="Booking progress timeline">
                      {isClosedNegative ? (
                        <div className="timeline-closed-banner">
                          <span>Status: {booking.status.toUpperCase()}</span>
                          {booking.cancellationReason && <small>• {booking.cancellationReason}</small>}
                        </div>
                      ) : (
                        BOOKING_STATUS_STEPS.map((step, idx) => {
                          const currentIdx = BOOKING_STATUS_STEPS.indexOf(booking.status);
                          const done = idx <= currentIdx;
                          return (
                            <div key={step} className={`timeline-step ${done ? "is-done" : ""}`}>
                              <span className="timeline-dot" />
                              <span>{step[0].toUpperCase() + step.slice(1)}</span>
                            </div>
                          );
                        })
                      )}
                    </div>

                    <div className="booking-details-grid">
                      <p><strong>Date:</strong> {formatDateDisplay(booking.date)} (IST)</p>
                      <p><strong>Time:</strong> {booking.startTime} – {booking.endTime}</p>
                      <p><strong>Estimated Cost:</strong> {formatCurrency(booking.estimatedCost ?? booking.provider?.hourlyRate ?? 0)}</p>
                      <p><strong>Location:</strong> {booking.provider?.location || "Listed on profile"}</p>
                    </div>
                    {booking.notes && <p className="booking-notes"><strong>Notes:</strong> {booking.notes}</p>}

                    {rescheduleBooking?._id === booking._id && (
                      <form className="inline-update-box" onSubmit={submitReschedule}>
                        <h4>Reschedule Appointment</h4>
                        {availableSlots.length === 0 ? (
                          <p className="empty-state">No alternate open slots are currently available for this provider.</p>
                        ) : (
                          <div className="form-group">
                            <label htmlFor={`resched-slot-${booking._id}`}>Choose New Available IST Slot</label>
                            <select
                              id={`resched-slot-${booking._id}`}
                              value={selectedNewSlotKey}
                              onChange={(e) => setSelectedNewSlotKey(e.target.value)}
                              required
                            >
                              <option value="">-- Select slot --</option>
                              {availableSlots.map((s) => {
                                const key = `${s.date}|${s.startTime}|${s.endTime}`;
                                return (
                                  <option key={key} value={key}>
                                    {formatDateDisplay(s.date)} ({s.startTime} – {s.endTime})
                                  </option>
                                );
                              })}
                            </select>
                          </div>
                        )}
                        <div className="form-group">
                          <label htmlFor={`resched-notes-${booking._id}`}>Updated Notes</label>
                          <input
                            id={`resched-notes-${booking._id}`}
                            type="text"
                            value={reschedNotes}
                            onChange={(e) => setReschedNotes(e.target.value)}
                          />
                        </div>
                        <div className="booking-actions">
                          {availableSlots.length > 0 && (
                            <button type="submit" className="submit-button" disabled={reschedLoading}>
                              {reschedLoading ? "Updating..." : "Save New Slot"}
                            </button>
                          )}
                          <button type="button" className="secondary-button" onClick={() => setRescheduleBooking(null)}>
                            Close
                          </button>
                        </div>
                      </form>
                    )}

                    {reviewFormOpenId === booking._id && (
                      <div className="inline-update-box">
                        <h4>Leave a Verified Review</h4>
                        <StarRatingInput value={reviewRating} onChange={setReviewRating} disabled={reviewSubmitting} />
                        <div className="form-group">
                          <label htmlFor={`rev-comment-${booking._id}`}>Share Your Experience</label>
                          <textarea
                            id={`rev-comment-${booking._id}`}
                            rows={2}
                            value={reviewComment}
                            onChange={(e) => setReviewComment(e.target.value)}
                            placeholder="How was timeliness, pricing transparency, and quality?"
                          />
                        </div>
                        <div className="booking-actions">
                          <button
                            type="button"
                            className="submit-button"
                            disabled={reviewSubmitting}
                            onClick={() => submitReview(booking)}
                          >
                            {reviewSubmitting ? "Submitting..." : "Publish Review"}
                          </button>
                          <button type="button" className="secondary-button" onClick={() => setReviewFormOpenId(null)}>
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="booking-actions">
                      <button type="button" className="secondary-button" onClick={() => downloadBookingReceipt(booking)}>
                        <DownloadIcon size={15} /> Receipt
                      </button>

                      {booking.provider?._id && (
                        <Link to={`/provider/${booking.provider._id}`} className="edit-provider-btn">
                          View Provider
                        </Link>
                      )}

                      {canModify && (
                        <>
                          <button type="button" className="secondary-button" onClick={() => openReschedulePanel(booking)}>
                            Reschedule
                          </button>
                          <button
                            type="button"
                            className="delete-button"
                            onClick={() => setCancelTarget(booking)}
                          >
                            Cancel
                          </button>
                        </>
                      )}

                      {isCompleted && !isReviewed && (
                        <button
                          type="button"
                          className="submit-button"
                          onClick={() => {
                            setReviewFormOpenId(booking._id);
                            setReviewRating(5);
                            setReviewComment("");
                          }}
                        >
                          Write Review
                        </button>
                      )}
                      {isCompleted && isReviewed && (
                        <span className="reviewed-pill">✓ Review Submitted</span>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title="Cancel Appointment"
        message={`Are you sure you want to cancel your ${cancelTarget?.service || "service"} booking for ${formatDateDisplay(cancelTarget?.date)}? This will immediately release the time slot.`}
        confirmLabel="Yes, Cancel Booking"
        cancelLabel="Keep Appointment"
        variant="danger"
        reasonLabel="Cancellation Reason"
        reasonValue={cancelReason}
        onReasonChange={setCancelReason}
        onConfirm={confirmCancelBooking}
        onCancel={() => {
          setCancelTarget(null);
          setCancelReason("");
        }}
        loading={cancelSubmitting}
      />
    </div>
  );
}
