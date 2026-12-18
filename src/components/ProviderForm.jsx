import { useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import { API_URL, handleAuthResponseStatus } from "../config/api";
import { useAuth } from "../context/AuthContext";
import { calculateServiceEstimate, downloadBookingReceipt, formatCurrency, formatDateDisplay, isSlotPastIST } from "../utils/formatters";
import { DownloadIcon } from "./Icons";

export default function ProviderForm({ provider, selectedSlot, onSlotCleared, onBooked }) {
  const { user, token, isAuthenticated, isCustomer, logout } = useAuth();

  const serviceOptions = useMemo(() => {
    const base = Array.isArray(provider?.services) && provider.services.length > 0
      ? provider.services
      : [provider?.category || "General Service"];
    return [...new Set(base.map((s) => String(s).trim()).filter(Boolean))];
  }, [provider]);

  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [selectedService, setSelectedService] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [confirmedBooking, setConfirmedBooking] = useState(null);

  const effectiveName = customerName || user?.name || "";
  const effectiveEmail = customerEmail || user?.email || "";
  const service = serviceOptions.includes(selectedService)
    ? selectedService
    : (serviceOptions[0] || provider?.category || "");

  const slotKey = selectedSlot ? `${selectedSlot.date}|${selectedSlot.startTime}|${selectedSlot.endTime}` : "";
  const keyMapRef = useRef({});

  const getIdempotencyKeyForSlot = () => {
    if (!slotKey) return "";
    if (!keyMapRef.current[slotKey]) {
      keyMapRef.current[slotKey] =
        typeof crypto !== "undefined" && crypto.randomUUID
          ? crypto.randomUUID()
          : `bk-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    }
    return keyMapRef.current[slotKey];
  };

  const estimatedCost = useMemo(() => {
    return calculateServiceEstimate({
      service,
      hourlyRate: provider?.hourlyRate || 0,
      servicePrices: provider?.servicePrices || [],
      startTime: selectedSlot?.startTime,
      endTime: selectedSlot?.endTime
    });
  }, [service, provider?.hourlyRate, provider?.servicePrices, selectedSlot]);

  async function handleSubmit(e) {
    e.preventDefault();
    setErrorMsg("");

    if (!isAuthenticated) {
      setErrorMsg("Please sign in as a customer to book this appointment.");
      return;
    }
    if (!isCustomer) {
      setErrorMsg("Only customer accounts can request bookings.");
      return;
    }
    if (!selectedSlot) {
      setErrorMsg("Please select an available time slot from the schedule first.");
      return;
    }
    if (isSlotPastIST(selectedSlot.date, selectedSlot.startTime)) {
      setErrorMsg("This time slot is already in the past. Please choose an upcoming slot.");
      return;
    }
    if (!effectiveName.trim() || !effectiveEmail.trim()) {
      setErrorMsg("Your name and email address are required.");
      return;
    }
    if (submitting) return;

    const idempotencyKey = getIdempotencyKeyForSlot();
    setSubmitting(true);
    try {
      const response = await fetch(`${API_URL}/api/bookings`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
          "x-idempotency-key": idempotencyKey
        },
        body: JSON.stringify({
          providerId: provider._id,
          service: service || provider.category,
          date: selectedSlot.date,
          startTime: selectedSlot.startTime,
          endTime: selectedSlot.endTime,
          customerName: effectiveName.trim(),
          customerEmail: effectiveEmail.trim(),
          notes: notes.trim(),
          idempotencyKey
        })
      });
      handleAuthResponseStatus(response.status);
      const data = await response.json();
      if (!response.ok) {
        setErrorMsg(data.message || "Could not complete booking.");
        return;
      }

      delete keyMapRef.current[slotKey];
      setConfirmedBooking(data.booking);
      setNotes("");
      onSlotCleared?.();
      onBooked?.(data.booking);
    } catch {
      setErrorMsg("Network error while submitting your booking. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  if (confirmedBooking && !selectedSlot) {
    return (
      <div className="booking-confirmation-card">
        <div className="form-success">
          <span>Booking request submitted ({confirmedBooking.bookingRef || confirmedBooking._id})!</span>
        </div>
        <div className="booking-receipt-summary">
          <p><strong>Service:</strong> {confirmedBooking.service}</p>
          <p><strong>Schedule:</strong> {formatDateDisplay(confirmedBooking.date)} ({confirmedBooking.startTime} – {confirmedBooking.endTime} IST)</p>
          <p><strong>Estimated Cost:</strong> {formatCurrency(confirmedBooking.estimatedCost ?? estimatedCost)}</p>
        </div>
        <div className="booking-confirm-actions">
          <button type="button" className="secondary-button" onClick={() => downloadBookingReceipt(confirmedBooking)}>
            <DownloadIcon size={15} /> Download Confirmation
          </button>
          <Link to="/bookings" className="details-button">
            Go to My Bookings
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form className="booking-form" onSubmit={handleSubmit} noValidate>
      {errorMsg && <p className="form-error" role="alert">{errorMsg}</p>}

      {!isAuthenticated && (
        <div className="auth-prompt-banner">
          <p>Sign in with your customer account to reserve this slot.</p>
          <div className="auth-prompt-links">
            <Link to="/customer/login" className="submit-button">Customer Login</Link>
            <Link to="/customer/register" className="secondary-button">Create Account</Link>
          </div>
        </div>
      )}

      {isAuthenticated && !isCustomer && (
        <div className="auth-prompt-banner" role="status">
          <p>
            You are signed in as a <strong>{user?.role}</strong> account ({user?.email}). Only customer accounts can book appointments.
          </p>
          <div className="auth-prompt-links">
            <Link to="/customer/login" className="submit-button" onClick={logout}>
              Switch to Customer Login
            </Link>
            <Link to="/customer/register" className="secondary-button" onClick={logout}>
              Create Customer Account
            </Link>
          </div>
        </div>
      )}

      <div className="form-group">
        <label htmlFor="booking-service">Service Needed</label>
        <select
          id="booking-service"
          value={service}
          onChange={(e) => setSelectedService(e.target.value)}
          disabled={submitting}
        >
          {serviceOptions.map((srv) => (
            <option key={srv} value={srv}>
              {srv}
            </option>
          ))}
        </select>
      </div>

      <div className="cost-estimate-box" aria-live="polite">
        <div className="cost-estimate-row">
          <span>Estimated Service Cost</span>
          <strong>{formatCurrency(estimatedCost)}</strong>
        </div>
        <small>
          Estimate based on listed rates ({formatCurrency(provider?.hourlyRate || 0)}/hr or service flat rate). Payment is settled directly after service confirmation.
        </small>
      </div>

      <div className="form-group">
        <label htmlFor="booking-name">Your Full Name</label>
        <input
          id="booking-name"
          type="text"
          value={effectiveName}
          onChange={(e) => setCustomerName(e.target.value)}
          placeholder="Enter your name"
          required
          disabled={submitting}
        />
      </div>

      <div className="form-group">
        <label htmlFor="booking-email">Contact Email</label>
        <input
          id="booking-email"
          type="email"
          value={effectiveEmail}
          onChange={(e) => setCustomerEmail(e.target.value)}
          placeholder="you@example.com"
          required
          disabled={submitting}
        />
      </div>

      <div className="form-group">
        <label htmlFor="booking-notes">Work Description / Address Notes (optional)</label>
        <textarea
          id="booking-notes"
          rows={3}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Briefly describe the work or landmark..."
          disabled={submitting}
        />
      </div>

      <button
        type="submit"
        className="submit-button"
        disabled={submitting || !selectedSlot}
      >
        {submitting ? "Reserving Slot..." : selectedSlot ? `Confirm Booking (${selectedSlot.startTime}–${selectedSlot.endTime})` : "Select a Time Slot First"}
      </button>
    </form>
  );
}
