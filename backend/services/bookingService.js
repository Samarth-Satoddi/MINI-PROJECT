const crypto = require("crypto");
const mongoose = require("mongoose");
const User = require("../models/User");
const Provider = require("../models/Provider");
const Booking = require("../models/Booking");
const Notification = require("../models/Notification");
const { supportsTransactions } = require("../config/db");
const { VALID_BOOKING_TRANSITIONS } = require("../config/constants");
const { isValidDateString, isValidTimeString, isSlotInPast } = require("../utils/timezone");
const { generateBookingRef, calculateEstimatedCost } = require("../utils/bookingUtils");
const {
    notifyProviderNewBooking,
    notifyCustomerBookingRequested,
    notifyCustomerBookingStatus,
    notifyCustomerReviewReminder,
    notifyProviderBookingRescheduled
} = require("./notificationService");
const { invalidateProviderCaches } = require("../utils/cache");
const { runInBackground } = require("../utils/background");

async function releaseProviderSlot(providerId, { date, startTime, endTime, lockId } = {}, session = null) {
    const opts = session ? { session } : {};
    if (date && startTime && endTime) {
        await Provider.updateOne(
            {
                _id: providerId,
                "availability.date": date,
                "availability.startTime": startTime,
                "availability.endTime": endTime
            },
            { $set: { "availability.$.isAvailable": true } },
            opts
        );
    }

    const pullFilter = lockId
        ? { lockId }
        : { date, startTime, endTime };

    await Provider.updateOne(
        { _id: providerId },
        { $pull: { activeSlotLocks: pullFilter } },
        opts
    );
}

async function createBookingTransactional({ userId, payload, idempotencyKeyHeader }) {
    const { providerId, date, startTime, endTime, service, notes, customerName, customerEmail } = payload;

    const cleanIdempotencyKey = typeof (idempotencyKeyHeader || payload.idempotencyKey) === "string"
        ? (idempotencyKeyHeader || payload.idempotencyKey).trim().slice(0, 100)
        : undefined;

    if (cleanIdempotencyKey) {
        const existingIdempotent = await Booking.findOne({
            customer: userId,
            idempotencyKey: cleanIdempotencyKey
        }).populate("provider", "name category location hourlyRate phone email");
        if (existingIdempotent) {
            return { status: 200, message: "Booking already submitted.", booking: existingIdempotent };
        }
    }

    const approvedProvider = await Provider.findOne({
        _id: providerId,
        verified: true,
        verificationStatus: "approved"
    });

    if (!approvedProvider) {
        const err = new Error("Verified Provider Not Found");
        err.statusCode = 404;
        throw err;
    }

    const useTxn = await supportsTransactions();
    const session = useTxn ? await mongoose.startSession() : null;

    const lockId = crypto.randomUUID();

    const executeCore = async (activeSession) => {
        const sessionOpt = activeSession ? { session: activeSession } : {};

        const reservedProvider = await Provider.findOneAndUpdate(
            {
                _id: approvedProvider._id,
                verified: true,
                verificationStatus: "approved",
                availability: { $elemMatch: { date, startTime, endTime, isAvailable: true } },
                activeSlotLocks: {
                    $not: {
                        $elemMatch: {
                            date,
                            startTime: { $lt: endTime },
                            endTime: { $gt: startTime }
                        }
                    }
                }
            },
            {
                $set: { "availability.$.isAvailable": false },
                $push: { activeSlotLocks: { lockId, date, startTime, endTime } }
            },
            { returnDocument: "after", ...sessionOpt }
        );

        if (!reservedProvider) {
            const existingBooking = await Booking.findOne({
                provider: approvedProvider._id,
                date,
                status: { $in: ["pending", "confirmed"] },
                startTime: { $lt: endTime },
                endTime: { $gt: startTime }
            }, null, sessionOpt);
            const hasActiveLock = approvedProvider.activeSlotLocks?.some(l =>
                l.date === date && l.startTime < endTime && l.endTime > startTime
            );
            const err = new Error((existingBooking || hasActiveLock) ? "This time is already booked" : "This time is not available");
            err.statusCode = 409;
            throw err;
        }

        const conflictingBooking = await Booking.findOne({
            provider: approvedProvider._id,
            date,
            status: { $in: ["pending", "confirmed"] },
            startTime: { $lt: endTime },
            endTime: { $gt: startTime }
        }, null, sessionOpt);

        if (conflictingBooking) {
            if (!activeSession) {
                await releaseProviderSlot(approvedProvider._id, { date, startTime, endTime, lockId });
            }
            const err = new Error("This time is already booked");
            err.statusCode = 409;
            throw err;
        }

        const user = await User.findById(userId, null, sessionOpt);
        const chosenService = typeof service === "string" && service.trim() ? service.trim() : approvedProvider.category;
        const estimatedCost = calculateEstimatedCost({
            service: chosenService,
            hourlyRate: approvedProvider.hourlyRate,
            servicePrices: approvedProvider.servicePrices,
            startTime,
            endTime
        });

        const bookingData = {
            provider: approvedProvider._id,
            customer: userId,
            bookingRef: generateBookingRef(),
            customerName: typeof customerName === "string" && customerName.trim() ? customerName.trim() : (user?.name || "Customer"),
            customerEmail: typeof customerEmail === "string" && customerEmail.trim() ? customerEmail.trim() : (user?.email || "customer@example.com"),
            service: chosenService,
            date,
            startTime,
            endTime,
            estimatedCost,
            notes: typeof notes === "string" ? notes : "",
            status: "pending",
            statusHistory: [{
                status: "pending",
                changedAt: new Date(),
                changedByRole: "customer",
                note: "Booking requested"
            }],
            ...(cleanIdempotencyKey ? { idempotencyKey: cleanIdempotencyKey } : {})
        };

        let createdBooking;
        try {
            if (activeSession) {
                const created = await Booking.create([bookingData], { session: activeSession });
                createdBooking = created[0];
            } else {
                createdBooking = await Booking.create(bookingData);
            }
        } catch (error) {
            if (!activeSession) {
                await releaseProviderSlot(approvedProvider._id, { date, startTime, endTime, lockId });
            }
            if (error.code === 11000) {
                if (cleanIdempotencyKey) {
                    const existingDup = await Booking.findOne({ customer: userId, idempotencyKey: cleanIdempotencyKey });
                    if (existingDup) {
                        return { status: 200, message: "Booking already submitted.", booking: existingDup };
                    }
                }
                const conflictErr = new Error("This time is already booked");
                conflictErr.statusCode = 409;
                throw conflictErr;
            }
            throw error;
        }

        // Link provider.userId by email if needed for legacy seed records
        let notifyProvider = reservedProvider;
        if (!notifyProvider.userId && notifyProvider.email) {
            const matchedUser = await User.findOne({ email: notifyProvider.email }, null, sessionOpt);
            if (matchedUser) {
                await Provider.updateOne({ _id: notifyProvider._id }, { $set: { userId: matchedUser._id } }, sessionOpt);
                notifyProvider = { ...notifyProvider.toObject(), userId: matchedUser._id };
            }
        }

        return { status: 201, booking: createdBooking, notifyProvider };
    };

    try {
        let outcome;
        if (session) {
            await session.withTransaction(async () => {
                outcome = await executeCore(session);
            });
        } else {
            outcome = await executeCore(null);
        }

        await invalidateProviderCaches(approvedProvider._id);
        if (outcome.status === 201 && outcome.notifyProvider) {
            await runInBackground(async () => {
                await notifyProviderNewBooking({
                    provider: outcome.notifyProvider,
                    booking: outcome.booking
                });
                await notifyCustomerBookingRequested({
                    provider: outcome.notifyProvider,
                    booking: outcome.booking
                });
            });
        }

        return {
            status: outcome.status,
            message: outcome.message || "Booking Created Successfully. The provider has been notified.",
            booking: outcome.booking
        };
    } finally {
        if (session) {
            await session.endSession();
        }
    }
}

async function updateBookingStatusFlow({ booking, nextStatus, actorRole, reason = "" }) {
    if (!VALID_BOOKING_TRANSITIONS[booking.status]?.includes(nextStatus)) {
        const err = new Error(`Cannot change booking status from ${booking.status} to ${nextStatus}.`);
        err.statusCode = 400;
        throw err;
    }

    booking.status = nextStatus;
    if (nextStatus === "cancelled" || nextStatus === "rejected") {
        booking.cancellationReason = typeof reason === "string" ? reason.trim().slice(0, 300) : "";
        booking.cancelledByRole = actorRole;
    }
    booking.statusHistory = Array.isArray(booking.statusHistory) ? booking.statusHistory : [];
    booking.statusHistory.push({
        status: nextStatus,
        changedAt: new Date(),
        changedByRole: actorRole,
        note: typeof reason === "string" && reason.trim() ? reason.trim().slice(0, 300) : `Status updated to ${nextStatus}`
    });

    await booking.save();

    if (nextStatus === "cancelled" || nextStatus === "rejected") {
        await releaseProviderSlot(booking.provider, {
            date: booking.date,
            startTime: booking.startTime,
            endTime: booking.endTime
        });
    } else if (nextStatus === "completed") {
        await Provider.updateOne(
            { _id: booking.provider },
            { $pull: { activeSlotLocks: { date: booking.date, startTime: booking.startTime, endTime: booking.endTime } } }
        );
    }

    await invalidateProviderCaches(booking.provider);
    await runInBackground(() => Notification.updateMany(
        { bookingId: booking._id },
        { $set: { "metadata.bookingStatus": booking.status } }
    ));

    const providerDoc = await Provider.findById(booking.provider).select("name userId").lean();
    if (actorRole === "provider") {
        await runInBackground(async () => {
            await notifyCustomerBookingStatus({
                booking,
                providerName: providerDoc?.name || "Service Provider",
                nextStatus,
                reason
            });
            if (nextStatus === "completed") {
                await notifyCustomerReviewReminder({
                    booking,
                    providerName: providerDoc?.name || "Service Provider"
                });
            }
        });
    } else if (actorRole === "customer" && nextStatus === "cancelled" && providerDoc?.userId) {
        await runInBackground(() => Notification.create({
            recipientUserId: providerDoc.userId,
            recipientRole: "provider",
            providerId: providerDoc._id,
            bookingId: booking._id,
            type: "BOOKING_CANCELLED",
            title: "Booking Cancelled by Customer",
            message: `${booking.customerName} cancelled their ${booking.service} booking for ${booking.date} (${booking.startTime}–${booking.endTime}).${reason ? ` Reason: ${reason}` : ""}`,
            metadata: {
                customerName: booking.customerName,
                providerName: providerDoc.name || "",
                service: booking.service,
                date: booking.date,
                startTime: booking.startTime,
                endTime: booking.endTime,
                bookingStatus: "cancelled",
                bookingRef: booking.bookingRef || "",
                notes: reason || ""
            },
            isRead: false
        }).catch(() => {}));
    }

    return booking;
}

async function rescheduleBookingFlow({ booking, payload, actorRole }) {
    const { date, startTime, endTime, notes, customerName } = payload;

    const isSlotChanged = (date && date !== booking.date) ||
        (startTime && startTime !== booking.startTime) ||
        (endTime && endTime !== booking.endTime);

    const oldDate = booking.date;
    const oldStartTime = booking.startTime;
    const oldEndTime = booking.endTime;
    let reservedNewProviderSlot = false;
    let newLockId = null;
    let targetDate = oldDate;
    let targetStartTime = oldStartTime;
    let targetEndTime = oldEndTime;

    const provider = await Provider.findById(booking.provider);
    if (!provider) {
        const err = new Error("Provider Not Found");
        err.statusCode = 404;
        throw err;
    }

    if (isSlotChanged) {
        targetDate = typeof date === "string" && date ? date : oldDate;
        targetStartTime = typeof startTime === "string" && startTime ? startTime : oldStartTime;
        targetEndTime = typeof endTime === "string" && endTime ? endTime : oldEndTime;

        if (!isValidDateString(targetDate) || !isValidTimeString(targetStartTime) || !isValidTimeString(targetEndTime)) {
            const err = new Error("Valid date (YYYY-MM-DD) and times (HH:MM) are required.");
            err.statusCode = 400;
            throw err;
        }
        if (targetStartTime >= targetEndTime) {
            const err = new Error("End time must be after start time.");
            err.statusCode = 400;
            throw err;
        }
        if (isSlotInPast(targetDate, targetStartTime)) {
            const err = new Error("Cannot reschedule a booking to a date or time in the past.");
            err.statusCode = 400;
            throw err;
        }

        const matchedNewSlot = provider.availability?.find(s =>
            s.date === targetDate && s.startTime === targetStartTime && s.endTime === targetEndTime
        );
        if (!matchedNewSlot) {
            const err = new Error("This appointment slot is not available in the provider's schedule.");
            err.statusCode = 409;
            throw err;
        }

        newLockId = crypto.randomUUID();
        const overlapGuard = {
            $not: {
                $elemMatch: {
                    date: targetDate,
                    startTime: { $lt: targetEndTime },
                    endTime: { $gt: targetStartTime },
                    $nor: [{ date: oldDate, startTime: oldStartTime, endTime: oldEndTime }]
                }
            }
        };

        const reserved = await Provider.findOneAndUpdate(
            {
                _id: booking.provider,
                availability: { $elemMatch: { date: targetDate, startTime: targetStartTime, endTime: targetEndTime, isAvailable: true } },
                activeSlotLocks: overlapGuard
            },
            {
                $set: { "availability.$.isAvailable": false },
                $push: { activeSlotLocks: { lockId: newLockId, date: targetDate, startTime: targetStartTime, endTime: targetEndTime } }
            },
            { returnDocument: "after" }
        );
        if (!reserved) {
            const err = new Error("This appointment slot is not available.");
            err.statusCode = 409;
            throw err;
        }
        reservedNewProviderSlot = true;

        const rollbackNewReservation = async () => {
            if (reservedNewProviderSlot) {
                await Provider.updateOne(
                    { _id: booking.provider, "availability.date": targetDate, "availability.startTime": targetStartTime, "availability.endTime": targetEndTime },
                    { $set: { "availability.$.isAvailable": true } }
                );
            }
            await Provider.updateOne(
                { _id: booking.provider },
                { $pull: { activeSlotLocks: { lockId: newLockId } } }
            );
        };

        const conflictingBooking = await Booking.findOne({
            _id: { $ne: booking._id },
            provider: booking.provider,
            date: targetDate,
            status: { $in: ["pending", "confirmed"] },
            startTime: { $lt: targetEndTime },
            endTime: { $gt: targetStartTime }
        });

        if (conflictingBooking) {
            await rollbackNewReservation();
            const err = new Error("This appointment slot is already booked.");
            err.statusCode = 409;
            throw err;
        }

        booking.date = targetDate;
        booking.startTime = targetStartTime;
        booking.endTime = targetEndTime;
        booking.estimatedCost = calculateEstimatedCost({
            service: booking.service,
            hourlyRate: provider.hourlyRate,
            servicePrices: provider.servicePrices,
            startTime: targetStartTime,
            endTime: targetEndTime
        });
        booking.statusHistory = Array.isArray(booking.statusHistory) ? booking.statusHistory : [];
        booking.statusHistory.push({
            status: booking.status,
            changedAt: new Date(),
            changedByRole: actorRole,
            note: `Rescheduled from ${oldDate} ${oldStartTime}–${oldEndTime} to ${targetDate} ${targetStartTime}–${targetEndTime}`
        });
    }

    if (typeof notes === "string") booking.notes = notes;
    if (typeof customerName === "string" && customerName.trim()) booking.customerName = customerName.trim();

    try {
        await booking.save();
    } catch (saveError) {
        if (isSlotChanged && newLockId) {
            if (reservedNewProviderSlot) {
                await Provider.updateOne(
                    { _id: booking.provider, "availability.date": targetDate, "availability.startTime": targetStartTime, "availability.endTime": targetEndTime },
                    { $set: { "availability.$.isAvailable": true } }
                );
            }
            await Provider.updateOne(
                { _id: booking.provider },
                { $pull: { activeSlotLocks: { lockId: newLockId } } }
            );
        }
        if (saveError.code === 11000) {
            const err = new Error("This appointment slot is already booked.");
            err.statusCode = 409;
            throw err;
        }
        throw saveError;
    }

    if (isSlotChanged) {
        await releaseProviderSlot(booking.provider, {
            date: oldDate,
            startTime: oldStartTime,
            endTime: oldEndTime
        });
        await invalidateProviderCaches(booking.provider);
        await runInBackground(() => notifyProviderBookingRescheduled({
            provider,
            booking,
            oldDate,
            oldStartTime,
            oldEndTime
        }));
    }

    await Notification.updateMany(
        { bookingId: booking._id },
        {
            $set: {
                "metadata.customerName": booking.customerName,
                "metadata.date": booking.date,
                "metadata.startTime": booking.startTime,
                "metadata.endTime": booking.endTime,
                "metadata.notes": booking.notes || ""
            }
        }
    );

    const populatedBooking = await Booking.findById(booking._id).populate("provider", "name category location hourlyRate");
    return populatedBooking || booking;
}

module.exports = {
    releaseProviderSlot,
    createBookingTransactional,
    updateBookingStatusFlow,
    rescheduleBookingFlow
};
