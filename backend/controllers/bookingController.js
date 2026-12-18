const Booking = require("../models/Booking");
const Notification = require("../models/Notification");
const Review = require("../models/Review");
const { findProviderForUser } = require("../services/providerService");
const {
    releaseProviderSlot,
    createBookingTransactional,
    updateBookingStatusFlow,
    rescheduleBookingFlow
} = require("../services/bookingService");
const { isValidObjectIdString } = require("../utils/validation");
const { isValidDateString, isValidTimeString, isSlotInPast } = require("../utils/timezone");

async function listBookings(req, res) {
    try {
        const query = {};
        if (typeof req.query.status === "string" && ["pending", "confirmed", "completed", "cancelled", "rejected"].includes(req.query.status)) {
            query.status = req.query.status;
        }

        if (req.user.role === "customer") {
            query.customer = req.user.userId;
            const bookings = await Booking.find(query)
                .populate("provider", "name category location hourlyRate phone email")
                .sort({ createdAt: -1 });
            const bookingIds = bookings.map(b => b._id);
            const customerReviews = bookingIds.length > 0
                ? await Review.find({ booking: { $in: bookingIds } }).select("booking")
                : [];
            const reviewedSet = new Set(customerReviews.map(r => r.booking.toString()));
            return res.json(bookings.map(b => ({
                ...b.toObject(),
                hasReview: reviewedSet.has(b._id.toString())
            })));
        }

        if (req.user.role === "provider") {
            const provider = await findProviderForUser(req.user.userId);
            if (!provider) {
                return res.json([]);
            }
            query.provider = provider._id;
            const bookings = await Booking.find(query)
                .populate("provider", "name category location hourlyRate")
                .sort({ createdAt: -1 });
            return res.json(bookings);
        }

        return res.status(403).json({ message: "Invalid role." });
    } catch (error) {
        return res.status(500).json({ message: error.message });
    }
}

async function createBooking(req, res) {
    try {
        const { providerId, date, startTime, endTime } = req.body;
        if (!isValidObjectIdString(providerId) || typeof date !== "string" || typeof startTime !== "string" || typeof endTime !== "string") {
            return res.status(400).json({ message: "Valid providerId, date, start time, and end time are required." });
        }
        if (!isValidDateString(date) || !isValidTimeString(startTime) || !isValidTimeString(endTime)) {
            return res.status(400).json({ message: "Valid date (YYYY-MM-DD) and times (HH:MM) are required." });
        }
        if (startTime >= endTime) {
            return res.status(400).json({ message: "End time must be after start time." });
        }
        if (isSlotInPast(date, startTime)) {
            return res.status(400).json({ message: "Cannot book a date or time in the past." });
        }

        const result = await createBookingTransactional({
            userId: req.user.userId,
            payload: req.body,
            idempotencyKeyHeader: req.get("x-idempotency-key")
        });

        return res.status(result.status).json({
            message: result.message,
            booking: result.booking
        });
    } catch (error) {
        return res.status(error.statusCode || 400).json({ message: error.message || "Failed to create booking." });
    }
}

async function updateBookingStatus(req, res) {
    try {
        if (!isValidObjectIdString(req.params.id)) {
            return res.status(404).json({ message: "Booking Not Found" });
        }

        const rawStatus = typeof req.body.status === "string" ? req.body.status.toLowerCase() : "";
        const allowedStatuses = ["confirmed", "completed", "cancelled", "rejected"];
        if (!allowedStatuses.includes(rawStatus)) {
            return res.status(400).json({ message: "Invalid booking status" });
        }

        const booking = await Booking.findById(req.params.id);
        if (!booking) {
            return res.status(404).json({ message: "Booking Not Found" });
        }

        if (["cancelled", "completed", "rejected"].includes(booking.status)) {
            return res.status(400).json({
                message: `${booking.status[0].toUpperCase()}${booking.status.slice(1)} bookings cannot be changed`
            });
        }

        if (req.user.role === "customer") {
            if (!booking.customer || booking.customer.toString() !== req.user.userId) {
                return res.status(403).json({ message: "Forbidden. You can only cancel your own bookings." });
            }
            if (rawStatus !== "cancelled") {
                return res.status(403).json({ message: "Customers are only permitted to cancel bookings." });
            }
        } else if (req.user.role === "provider") {
            const provider = await findProviderForUser(req.user.userId);
            if (!provider || booking.provider.toString() !== provider._id.toString()) {
                return res.status(403).json({ message: "Forbidden. You can only manage bookings for your own provider profile." });
            }
        }

        const updated = await updateBookingStatusFlow({
            booking,
            nextStatus: rawStatus,
            actorRole: req.user.role,
            reason: req.body.reason || req.body.cancellationReason || ""
        });

        return res.json({ message: "Booking Status Updated Successfully", booking: updated });
    } catch (error) {
        return res.status(error.statusCode || 500).json({ message: error.message || "Failed to update booking status." });
    }
}

async function updateBooking(req, res) {
    try {
        if (!isValidObjectIdString(req.params.id)) {
            return res.status(404).json({ message: "Booking Not Found" });
        }
        const booking = await Booking.findById(req.params.id);
        if (!booking) {
            return res.status(404).json({ message: "Booking Not Found" });
        }

        if (req.user.role === "customer") {
            if (!booking.customer || booking.customer.toString() !== req.user.userId) {
                return res.status(403).json({ message: "Forbidden. You can only update your own bookings." });
            }
        } else if (req.user.role === "provider") {
            const provider = await findProviderForUser(req.user.userId);
            if (!provider || booking.provider.toString() !== provider._id.toString()) {
                return res.status(403).json({ message: "Forbidden. You can only update bookings for your own profile." });
            }
        }

        if (["cancelled", "completed", "rejected"].includes(booking.status)) {
            return res.status(400).json({ message: `Cannot update a ${booking.status} booking.` });
        }

        const updatedBooking = await rescheduleBookingFlow({
            booking,
            payload: req.body,
            actorRole: req.user.role
        });

        return res.json({
            message: "Booking Updated Successfully",
            booking: updatedBooking
        });
    } catch (error) {
        return res.status(error.statusCode || 500).json({ message: error.message || "Failed to update booking" });
    }
}

async function deleteBooking(req, res) {
    try {
        if (!isValidObjectIdString(req.params.id)) {
            return res.status(404).json({ message: "Booking Not Found" });
        }
        const booking = await Booking.findById(req.params.id);
        if (!booking) {
            return res.status(404).json({ message: "Booking Not Found" });
        }

        if (req.user.role === "customer") {
            if (!booking.customer || booking.customer.toString() !== req.user.userId) {
                return res.status(403).json({ message: "Forbidden. You can only delete your own bookings." });
            }
        } else if (req.user.role === "provider") {
            const provider = await findProviderForUser(req.user.userId);
            if (!provider || booking.provider.toString() !== provider._id.toString()) {
                return res.status(403).json({ message: "Forbidden. You can only delete bookings for your own profile." });
            }
        }

        if (booking.status !== "completed") {
            await releaseProviderSlot(booking.provider, {
                date: booking.date,
                startTime: booking.startTime,
                endTime: booking.endTime
            });
            await Notification.updateMany(
                { bookingId: booking._id },
                { $set: { "metadata.bookingStatus": "cancelled" } }
            );
        }

        await Booking.findByIdAndDelete(req.params.id);
        return res.json({ message: "Booking deleted successfully" });
    } catch (error) {
        return res.status(500).json({ message: error.message || "Failed to delete booking" });
    }
}

module.exports = {
    listBookings,
    createBooking,
    updateBookingStatus,
    updateBooking,
    deleteBooking
};
