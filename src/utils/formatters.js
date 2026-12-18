export const DEFAULT_TIMEZONE = "Asia/Kolkata";

export function formatCurrency(amount) {
  const numeric = Number(amount);
  if (!Number.isFinite(numeric)) return "₹0";
  return `₹${Math.round(numeric).toLocaleString("en-IN")}`;
}

export function getTodayIST() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: DEFAULT_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date());
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${map.year}-${map.month}-${map.day}`;
}

export function getNowTimeIST() {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: DEFAULT_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).formatToParts(new Date());
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${map.hour}:${map.minute}`;
}

export function isSlotPastIST(dateStr, startTime = "00:00") {
  if (!dateStr) return false;
  const today = getTodayIST();
  if (dateStr < today) return true;
  if (dateStr === today && startTime <= getNowTimeIST()) return true;
  return false;
}

export function formatDateDisplay(dateStr) {
  if (!dateStr) return "N/A";
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr).trim());
  if (!match) {
    const dt = new Date(dateStr);
    if (Number.isNaN(dt.getTime())) return String(dateStr);
    return dt.toLocaleDateString("en-IN", { timeZone: DEFAULT_TIMEZONE, day: "numeric", month: "short", year: "numeric" });
  }
  const dt = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return dt.toLocaleDateString("en-IN", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" });
}

export function formatTimestampIST(dateInput) {
  if (!dateInput) return "";
  const dt = new Date(dateInput);
  if (Number.isNaN(dt.getTime())) return "";
  return dt.toLocaleString("en-IN", {
    timeZone: DEFAULT_TIMEZONE,
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}

export function getSlotDurationHours(startTime, endTime) {
  if (!startTime || !endTime) return 1;
  const [sh, sm] = String(startTime).split(":").map(Number);
  const [eh, em] = String(endTime).split(":").map(Number);
  const diffMins = eh * 60 + em - (sh * 60 + sm);
  if (!Number.isFinite(diffMins) || diffMins <= 0) return 1;
  return Number((diffMins / 60).toFixed(2));
}

export function calculateServiceEstimate({ service, hourlyRate = 0, servicePrices = [], startTime, endTime }) {
  const cleanService = (service || "").trim().toLowerCase();
  if (Array.isArray(servicePrices) && cleanService) {
    const matched = servicePrices.find(
      (item) => item && typeof item.name === "string" && item.name.trim().toLowerCase() === cleanService
    );
    if (matched && Number.isFinite(Number(matched.price))) {
      return Math.max(0, Math.round(Number(matched.price)));
    }
  }
  const hours = getSlotDurationHours(startTime, endTime);
  return Math.max(0, Math.round((Number(hourlyRate) || 0) * hours));
}

export const BOOKING_STATUS_STEPS = ["pending", "confirmed", "completed"];

export function downloadBookingReceipt(booking) {
  if (!booking) return;
  const lines = [
    "====================================================",
    "     LOCAL SERVICES MARKETPLACE - BOOKING RECEIPT   ",
    "====================================================",
    `Booking Reference : ${booking.bookingRef || booking._id}`,
    `Status            : ${String(booking.status || "pending").toUpperCase()}`,
    `Service Provider  : ${booking.provider?.name || "Verified Provider"} (${booking.provider?.category || ""})`,
    `Service Requested : ${booking.service}`,
    `Location          : ${booking.provider?.location || "On-site"}`,
    `Appointment Date  : ${formatDateDisplay(booking.date)} (IST)`,
    `Time Window       : ${booking.startTime} - ${booking.endTime} IST`,
    `Estimated Cost    : ${formatCurrency(booking.estimatedCost ?? booking.provider?.hourlyRate ?? 0)}`,
    `Customer Name     : ${booking.customerName}`,
    `Customer Email    : ${booking.customerEmail}`,
    booking.notes ? `Notes             : ${booking.notes}` : null,
    booking.cancellationReason ? `Reason            : ${booking.cancellationReason}` : null,
    `Booked On         : ${formatTimestampIST(booking.createdAt)} IST`,
    "----------------------------------------------------",
    "Note: Estimated cost is based on listed service rates",
    "and is settled directly after service confirmation.",
    "===================================================="
  ].filter(Boolean);

  const blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${booking.bookingRef || booking._id}-receipt.txt`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
