const Notification = require("../models/Notification");

async function safeCreateNotification(payload) {
    try {
        return await Notification.create(payload);
    } catch (error) {
        console.error("Notification creation warning:", error.message);
        return null;
    }
}

async function notifyProviderNewBooking({ provider, booking }) {
    if (!provider?.userId) return null;
    return safeCreateNotification({
        recipientUserId: provider.userId,
        recipientRole: "provider",
        providerId: provider._id,
        bookingId: booking._id,
        type: "NEW_BOOKING",
        title: "New Booking Received",
        message: `${booking.customerName} booked ${booking.service} for ${booking.date} from ${booking.startTime} to ${booking.endTime}.`,
        metadata: {
            customerName: booking.customerName,
            providerName: provider.name || "",
            service: booking.service,
            date: booking.date,
            startTime: booking.startTime,
            endTime: booking.endTime,
            bookingStatus: booking.status,
            bookingRef: booking.bookingRef || "",
            notes: booking.notes || ""
        },
        isRead: false
    });
}

async function notifyCustomerBookingStatus({ booking, providerName, nextStatus, reason = "" }) {
    if (!booking?.customer) return null;
    const labelMap = {
        confirmed: {
            title: "Booking Confirmed",
            type: "BOOKING_CONFIRMED",
            msg: `Your ${booking.service} booking with ${providerName} on ${booking.date} (${booking.startTime}–${booking.endTime}) is confirmed.`
        },
        completed: {
            title: "Service Completed",
            type: "BOOKING_COMPLETED",
            msg: `Your ${booking.service} booking with ${providerName} on ${booking.date} has been marked completed. You can now submit a review.`
        },
        rejected: {
            title: "Booking Declined",
            type: "BOOKING_REJECTED",
            msg: `${providerName} declined your ${booking.service} request for ${booking.date} (${booking.startTime}–${booking.endTime}).${reason ? ` Reason: ${reason}` : ""}`
        },
        cancelled: {
            title: "Booking Cancelled",
            type: "BOOKING_CANCELLED",
            msg: `Your ${booking.service} booking with ${providerName} for ${booking.date} (${booking.startTime}–${booking.endTime}) was cancelled.${reason ? ` Reason: ${reason}` : ""}`
        }
    };

    const meta = labelMap[nextStatus];
    if (!meta) return null;

    return safeCreateNotification({
        recipientUserId: booking.customer,
        recipientRole: "customer",
        providerId: booking.provider,
        bookingId: booking._id,
        type: meta.type,
        title: meta.title,
        message: meta.msg,
        metadata: {
            customerName: booking.customerName,
            providerName: providerName || "",
            service: booking.service,
            date: booking.date,
            startTime: booking.startTime,
            endTime: booking.endTime,
            bookingStatus: nextStatus,
            bookingRef: booking.bookingRef || "",
            notes: reason || booking.notes || ""
        },
        isRead: false
    });
}

async function notifyProviderVerification({ provider, status, reason = "" }) {
    if (!provider?.userId) return null;
    const titles = {
        approved: "Provider Profile Approved",
        rejected: "Provider Application Rejected",
        suspended: "Provider Account Suspended"
    };
    const messages = {
        approved: `Congratulations! "${provider.name}" has been approved and is now visible in public search.`,
        rejected: `Your profile "${provider.name}" was rejected.${reason ? ` Reason: ${reason}` : ""}`,
        suspended: `Your profile "${provider.name}" has been temporarily suspended.${reason ? ` Reason: ${reason}` : ""}`
    };

    return safeCreateNotification({
        recipientUserId: provider.userId,
        recipientRole: "provider",
        providerId: provider._id,
        bookingId: null,
        type: `PROVIDER_${status.toUpperCase()}`,
        title: titles[status] || "Verification Update",
        message: messages[status] || `Verification status changed to ${status}.`,
        metadata: {
            providerName: provider.name || "",
            bookingStatus: status,
            notes: reason || ""
        },
        isRead: false
    });
}

async function notifyCustomerBookingRequested({ provider, booking }) {
    if (!booking?.customer) return null;
    return safeCreateNotification({
        recipientUserId: booking.customer,
        recipientRole: "customer",
        providerId: provider?._id || booking.provider,
        bookingId: booking._id,
        type: "BOOKING_REQUESTED",
        title: "Booking Request Submitted",
        message: `Your ${booking.service} request with ${provider?.name || "the provider"} for ${booking.date} (${booking.startTime}–${booking.endTime}) is pending confirmation.`,
        metadata: {
            customerName: booking.customerName,
            providerName: provider?.name || "",
            service: booking.service,
            date: booking.date,
            startTime: booking.startTime,
            endTime: booking.endTime,
            bookingStatus: "pending",
            bookingRef: booking.bookingRef || "",
            notes: booking.notes || ""
        },
        isRead: false
    });
}

async function notifyProviderBookingRescheduled({ provider, booking, oldDate, oldStartTime, oldEndTime }) {
    if (!provider?.userId) return null;
    return safeCreateNotification({
        recipientUserId: provider.userId,
        recipientRole: "provider",
        providerId: provider._id,
        bookingId: booking._id,
        type: "BOOKING_RESCHEDULED",
        title: "Booking Rescheduled",
        message: `${booking.customerName} rescheduled ${booking.service} from ${oldDate} (${oldStartTime}–${oldEndTime}) to ${booking.date} (${booking.startTime}–${booking.endTime}).`,
        metadata: {
            customerName: booking.customerName,
            providerName: provider.name || "",
            service: booking.service,
            date: booking.date,
            startTime: booking.startTime,
            endTime: booking.endTime,
            bookingStatus: booking.status,
            bookingRef: booking.bookingRef || "",
            notes: booking.notes || ""
        },
        isRead: false
    });
}

async function notifyProviderNewReview({ provider, review, bookingId }) {
    if (!provider?.userId) return null;
    return safeCreateNotification({
        recipientUserId: provider.userId,
        recipientRole: "provider",
        providerId: provider._id,
        bookingId: bookingId || null,
        type: "NEW_REVIEW",
        title: "New Customer Review",
        message: `${review.reviewerName} rated your service ${Number(review.rating).toFixed(1)}/5${review.comment ? `: "${review.comment.slice(0, 120)}"` : "."}`,
        metadata: {
            customerName: review.reviewerName,
            providerName: provider.name || "",
            service: "",
            date: "",
            bookingStatus: "completed",
            notes: review.comment || ""
        },
        isRead: false
    });
}

async function notifyCustomerReviewReminder({ booking, providerName }) {
    if (!booking?.customer) return null;
    return safeCreateNotification({
        recipientUserId: booking.customer,
        recipientRole: "customer",
        providerId: booking.provider,
        bookingId: booking._id,
        type: "REVIEW_REMINDER",
        title: "Share Your Experience",
        message: `How was your ${booking.service} with ${providerName}? Leave a rating and review from My Bookings.`,
        metadata: {
            customerName: booking.customerName,
            providerName: providerName || "",
            service: booking.service,
            date: booking.date,
            startTime: booking.startTime,
            endTime: booking.endTime,
            bookingStatus: "completed",
            bookingRef: booking.bookingRef || ""
        },
        isRead: false
    });
}

module.exports = {
    safeCreateNotification,
    notifyProviderNewBooking,
    notifyCustomerBookingRequested,
    notifyCustomerBookingStatus,
    notifyCustomerReviewReminder,
    notifyProviderBookingRescheduled,
    notifyProviderNewReview,
    notifyProviderVerification
};
