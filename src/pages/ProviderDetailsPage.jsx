import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router";
import ProviderForm from "../components/ProviderForm";
import ProviderChatbot from "../components/ProviderChatbot";
import ConfirmDialog from "../components/ConfirmDialog";
import { FeedbackToast } from "../components/FeedbackToast";
import { StarRatingDisplay, StarRatingInput } from "../components/StarRating";
import { CalendarIcon, HeartIcon, MapPinIcon, ShieldCheckIcon } from "../components/Icons";
import { API_URL, handleAuthResponseStatus } from "../config/api";
import { useAuth } from "../context/AuthContext";
import { useDocumentTitle } from "../hooks/useDocumentTitle";
import { useRecentlyViewed } from "../hooks/useRecentlyViewed";
import { formatCurrency, formatDateDisplay, formatTimestampIST, isSlotPastIST } from "../utils/formatters";

export default function ProviderDetailsPage() {
  const params = useParams();
  const providerId = params.providerId || params.id;
  const { user, token, isAuthenticated, favouriteIds, toggleFavourite } = useAuth();
  const { recordViewedProvider } = useRecentlyViewed();

  const [provider, setProvider] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedSlot, setSelectedSlot] = useState(null);
  const [toast, setToast] = useState({ message: "", type: "success" });

  // Customer edit review state
  const [editingReviewId, setEditingReviewId] = useState(null);
  const [editRating, setEditRating] = useState(5);
  const [editComment, setEditComment] = useState("");
  const [editSaving, setEditSaving] = useState(false);

  // Report inappropriate review dialog state
  const [reportTargetId, setReportTargetId] = useState(null);
  const [reportReason, setReportReason] = useState("");
  const [reportSubmitting, setReportSubmitting] = useState(false);

  useDocumentTitle(provider?.name ? `${provider.name} — Provider Profile` : "Provider Profile");

  const loadProviderAndReviews = useCallback(async () => {
    try {
      const [provRes, revRes] = await Promise.all([
        fetch(`${API_URL}/api/providers/${providerId}`),
        fetch(`${API_URL}/api/providers/${providerId}/reviews`)
      ]);

      if (!provRes.ok) {
        throw new Error(provRes.status === 404 ? "Provider profile not found or unavailable." : "Failed to load provider details.");
      }

      const provData = await provRes.json();
      setProvider(provData);
      setError("");
      recordViewedProvider(provData);

      if (revRes.ok) {
        const revData = await revRes.json();
        setReviews(Array.isArray(revData) ? revData : []);
      }
    } catch (err) {
      setError(err.message || "Error loading provider.");
    } finally {
      setLoading(false);
    }
  }, [providerId, recordViewedProvider]);

  useEffect(() => {
    if (!providerId) return;
    let active = true;
    Promise.all([
      fetch(`${API_URL}/api/providers/${providerId}`),
      fetch(`${API_URL}/api/providers/${providerId}/reviews`)
    ])
      .then(async ([provRes, revRes]) => {
        if (!provRes.ok) {
          throw new Error(provRes.status === 404 ? "Provider profile not found or unavailable." : "Failed to load provider details.");
        }
        const provData = await provRes.json();
        if (!active) return;
        setProvider(provData);
        setError("");
        recordViewedProvider(provData);
        if (revRes.ok) {
          const revData = await revRes.json();
          if (active) setReviews(Array.isArray(revData) ? revData : []);
        }
      })
      .catch((err) => {
        if (active) setError(err.message || "Error loading provider.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [providerId, recordViewedProvider]);

  const upcomingSlots = useMemo(() => {
    if (!Array.isArray(provider?.availability)) return [];
    return [...provider.availability]
      .filter((slot) => !isSlotPastIST(slot.date, slot.startTime))
      .sort((a, b) => (a.date === b.date ? a.startTime.localeCompare(b.startTime) : a.date.localeCompare(b.date)));
  }, [provider]);

  const isFavourite = provider ? favouriteIds.includes(String(provider._id)) : false;

  async function handleToggleFavourite() {
    try {
      const res = await toggleFavourite(provider._id);
      setToast({ message: res.message, type: "success" });
    } catch (err) {
      setToast({ message: err.message || "Please log in to bookmark providers.", type: "error" });
    }
  }

  async function handleSaveReviewEdit(reviewId) {
    setEditSaving(true);
    try {
      const res = await fetch(`${API_URL}/api/reviews/${reviewId}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ rating: editRating, comment: editComment })
      });
      handleAuthResponseStatus(res.status);
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Could not update review.");
      setEditingReviewId(null);
      setToast({ message: "Review updated successfully.", type: "success" });
      await loadProviderAndReviews();
    } catch (err) {
      setToast({ message: err.message, type: "error" });
    } finally {
      setEditSaving(false);
    }
  }

  async function handleReportSubmit() {
    if (!reportTargetId) return;
    setReportSubmitting(true);
    try {
      const res = await fetch(`${API_URL}/api/reviews/${reportTargetId}/report`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ reason: reportReason || "Inappropriate content" })
      });
      handleAuthResponseStatus(res.status);
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Could not submit report.");
      setToast({ message: "Review flagged for administrator moderation.", type: "success" });
      setReportTargetId(null);
      setReportReason("");
    } catch (err) {
      setToast({ message: err.message, type: "error" });
    } finally {
      setReportSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="page-container">
        <div className="loading-banner">Loading provider profile &amp; schedule...</div>
      </div>
    );
  }

  if (error || !provider) {
    return (
      <div className="page-container">
        <div className="empty-state-card">
          <h2>Provider Unavailable</h2>
          <p>{error || "This provider could not be found."}</p>
          <Link to="/services" className="submit-button">Back to Services</Link>
        </div>
      </div>
    );
  }

  const breakdown = provider.ratingBreakdown || { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  const totalRevCount = provider.reviewCount || reviews.length || 0;

  return (
    <div className="page-container page-enter">
      {toast.message && (
        <FeedbackToast message={toast.message} type={toast.type} onDone={() => setToast({ message: "", type: "success" })} />
      )}

      <div className="breadcrumb-row">
        <Link to="/services" className="text-link">← Back to Find Services</Link>
      </div>

      <div className="details-layout">
        <div className="details-main-col">
          <section className="provider-hero-card">
            <div className="provider-profile-top">
              <div className="provider-card-identity">
                {provider.profileImage ? (
                  <img src={provider.profileImage} alt={provider.name} className="provider-avatar-lg" />
                ) : (
                  <div className="provider-avatar-lg-fallback" aria-hidden="true">
                    {provider.name?.slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div>
                  <div className="provider-card-badges">
                    <span className="provider-badge">{provider.category}</span>
                    {provider.verified && (
                      <span className="verified-chip">
                        <ShieldCheckIcon size={14} /> Verified Professional
                      </span>
                    )}
                  </div>
                  <h1>{provider.name}</h1>
                  <div className="provider-rating-line">
                    <StarRatingDisplay rating={provider.averageRating || 0} count={totalRevCount} />
                    <span><MapPinIcon size={14} /> {provider.location}</span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                className={`secondary-button fav-btn-outline ${isFavourite ? "is-fav" : ""}`}
                onClick={handleToggleFavourite}
                aria-pressed={isFavourite}
              >
                <HeartIcon size={16} filled={isFavourite} />
                {isFavourite ? "Saved" : "Save"}
              </button>
            </div>

            <p className="provider-bio">{provider.description}</p>

            <div className="provider-facts-grid">
              <div className="fact-box">
                <span>Standard Rate</span>
                <strong>{formatCurrency(provider.hourlyRate || 0)}/hr</strong>
              </div>
              <div className="fact-box">
                <span>Contact Phone</span>
                <strong>{provider.phone || "Available after booking"}</strong>
              </div>
              <div className="fact-box">
                <span>Timezone</span>
                <strong>Asia/Kolkata (IST)</strong>
              </div>
            </div>

            <div className="services-offered-block">
              <h3>Services &amp; Indicative Pricing</h3>
              <div className="services-tags-grid">
                {(provider.services || [provider.category]).map((srv) => {
                  const customPrice = provider.servicePrices?.find(
                    (sp) => sp.name.trim().toLowerCase() === srv.trim().toLowerCase()
                  );
                  return (
                    <div key={srv} className="service-price-chip">
                      <span>{srv}</span>
                      <strong>
                        {customPrice ? formatCurrency(customPrice.price) : `${formatCurrency(provider.hourlyRate || 0)}/hr`}
                      </strong>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          <section className="availability-panel" aria-label="Select appointment slot">
            <h2>
              <CalendarIcon size={20} /> Available Time Slots (IST)
            </h2>
            <p className="panel-subtitle">Choose a green available slot below to unlock the booking form.</p>

            {upcomingSlots.length === 0 ? (
              <p className="empty-state">No upcoming slots are currently open for this provider.</p>
            ) : (
              <div className="slots-grid">
                {upcomingSlots.map((slot) => {
                  const key = `${slot.date}-${slot.startTime}-${slot.endTime}`;
                  const isSelected =
                    selectedSlot &&
                    selectedSlot.date === slot.date &&
                    selectedSlot.startTime === slot.startTime &&
                    selectedSlot.endTime === slot.endTime;

                  return (
                    <button
                      key={key}
                      type="button"
                      disabled={!slot.isAvailable}
                      onClick={() => setSelectedSlot(slot)}
                      className={`availability-slot ${slot.isAvailable ? "is-open" : "is-booked"} ${isSelected ? "selected-slot" : ""}`}
                    >
                      <span className="slot-date">{formatDateDisplay(slot.date)}</span>
                      <span className="slot-time">{slot.startTime} – {slot.endTime}</span>
                      <span className="slot-state">{slot.isAvailable ? (isSelected ? "Selected" : "Available") : "Booked"}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          <section className="reviews-panel" aria-label="Verified customer reviews">
            <div className="reviews-header-grid">
              <div>
                <h2>Customer Ratings &amp; Reviews</h2>
                <div className="rating-big-summary">
                  <strong>{(Number(provider.averageRating) || 0).toFixed(1)}</strong>
                  <div>
                    <StarRatingDisplay rating={provider.averageRating || 0} showNumeric={false} />
                    <small>{totalRevCount} verified customer review{totalRevCount === 1 ? "" : "s"}</small>
                  </div>
                </div>
              </div>

              <div className="rating-distribution-bars">
                {[5, 4, 3, 2, 1].map((star) => {
                  const starCount = breakdown[star] || 0;
                  const pct = totalRevCount > 0 ? Math.round((starCount / totalRevCount) * 100) : 0;
                  return (
                    <div key={star} className="rating-dist-row">
                      <span>{star} ★</span>
                      <div className="rating-dist-track">
                        <div className="rating-dist-fill" style={{ width: `${pct}%` }} />
                      </div>
                      <small>{starCount}</small>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="ai-summary-box" aria-label="What customers say">
              <div className="ai-summary-header">
                <h3>What customers say</h3>
                {provider.aiSummary?.summary && Number(provider.aiSummary.reviewCount) >= 3 && (
                  <span className="ai-summary-badge">
                    AI-generated summary of {provider.aiSummary.reviewCount} reviews
                  </span>
                )}
              </div>

              {provider.aiSummary?.summary && Number(provider.aiSummary.reviewCount) >= 3 ? (
                <>
                  <p className="ai-summary-text">{provider.aiSummary.summary}</p>
                  {(provider.aiSummary.pros?.length > 0 || provider.aiSummary.cons?.length > 0) && (
                    <div className="ai-summary-lists">
                      {provider.aiSummary.pros?.length > 0 && (
                        <div>
                          <h4>Pros</h4>
                          <ul>
                            {provider.aiSummary.pros.slice(0, 3).map((pro, idx) => (
                              <li key={idx}>{pro}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {provider.aiSummary.cons?.length > 0 && (
                        <div>
                          <h4>Cons</h4>
                          <ul>
                            {provider.aiSummary.cons.slice(0, 3).map((con, idx) => (
                              <li key={idx}>{con}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}
                  {provider.aiSummary.verdict && (
                    <p className="ai-summary-verdict">
                      <strong>Verdict:</strong> {provider.aiSummary.verdict}
                    </p>
                  )}
                </>
              ) : (
                <p className="ai-summary-empty">
                  {totalRevCount < 3
                    ? "Not enough reviews for an AI summary yet."
                    : "AI summary is being prepared from verified customer reviews."}
                </p>
              )}
            </div>

            {reviews.length === 0 ? (
              <p className="empty-state">No reviews yet. Complete a booking to leave the first verified review.</p>
            ) : (
              <div className="review-list">
                {reviews.map((rev) => {
                  const isOwner = Boolean(user?._id && rev.customer && String(rev.customer) === String(user._id));
                  const isEditing = editingReviewId === rev._id;

                  return (
                    <article key={rev._id} className="review-item">
                      <div className="review-top-row">
                        <div>
                          <strong>{rev.reviewerName}</strong>
                          <small className="review-date">
                            {formatTimestampIST(rev.createdAt)} {rev.editedAt ? "(edited)" : ""}
                          </small>
                        </div>
                        <StarRatingDisplay rating={rev.rating} />
                      </div>

                      {isEditing ? (
                        <div className="review-edit-box">
                          <StarRatingInput value={editRating} onChange={setEditRating} disabled={editSaving} />
                          <textarea
                            rows={2}
                            value={editComment}
                            onChange={(e) => setEditComment(e.target.value)}
                            disabled={editSaving}
                          />
                          <div className="review-inline-actions">
                            <button type="button" className="submit-button" onClick={() => handleSaveReviewEdit(rev._id)} disabled={editSaving}>
                              {editSaving ? "Saving..." : "Save Review"}
                            </button>
                            <button type="button" className="secondary-button" onClick={() => setEditingReviewId(null)} disabled={editSaving}>
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <p className="review-comment">{rev.comment || "Rated this service."}</p>
                      )}

                      {rev.providerReply?.text && (
                        <div className="provider-reply-box">
                          <strong>Provider Response</strong>
                          <p>{rev.providerReply.text}</p>
                        </div>
                      )}

                      {!isEditing && (
                        <div className="review-footer-actions">
                          {isOwner && (
                            <button
                              type="button"
                              className="text-button"
                              onClick={() => {
                                setEditingReviewId(rev._id);
                                setEditRating(rev.rating);
                                setEditComment(rev.comment || "");
                              }}
                            >
                              Edit My Review
                            </button>
                          )}
                          {isAuthenticated && !isOwner && (
                            <button
                              type="button"
                              className="text-button"
                              onClick={() => setReportTargetId(rev._id)}
                            >
                              Report Review
                            </button>
                          )}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        <aside className="details-sidebar">
          <div className="booking-sidebar-card">
            <h2>Book Appointment</h2>
            {selectedSlot && (
              <div className="selected-slot-summary">
                <strong>Selected Window:</strong>
                <span>{formatDateDisplay(selectedSlot.date)} • {selectedSlot.startTime} – {selectedSlot.endTime} IST</span>
              </div>
            )}
            <ProviderForm
              provider={provider}
              selectedSlot={selectedSlot}
              onSlotCleared={() => setSelectedSlot(null)}
              onBooked={() => loadProviderAndReviews()}
            />
          </div>
        </aside>
      </div>

      <ConfirmDialog
        open={Boolean(reportTargetId)}
        title="Report Inappropriate Review"
        message="Flag this customer review for administrator moderation?"
        confirmLabel="Submit Report"
        variant="danger"
        reasonLabel="Reason"
        reasonRequired
        reasonValue={reportReason}
        onReasonChange={setReportReason}
        onConfirm={handleReportSubmit}
        onCancel={() => {
          setReportTargetId(null);
          setReportReason("");
        }}
        loading={reportSubmitting}
      />

      <ProviderChatbot provider={provider} />
    </div>
  );
}
