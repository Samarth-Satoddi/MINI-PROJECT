const User = require("../models/User");
const Provider = require("../models/Provider");
const Booking = require("../models/Booking");
const Review = require("../models/Review");
const { formatOffsetDate, getDayOfWeek, isSlotInPast } = require("../utils/timezone");
const { safeKeyEquals } = require("../utils/validation");

function buildDefaultAvailability() {
    return [
        { date: formatOffsetDate(1), startTime: "09:00", endTime: "11:00", isAvailable: true },
        { date: formatOffsetDate(2), startTime: "11:30", endTime: "13:30", isAvailable: true },
        { date: formatOffsetDate(3), startTime: "15:00", endTime: "17:00", isAvailable: true }
    ];
}

async function findProviderForUser(userId) {
    let provider = await Provider.findOne({ userId });
    if (!provider) {
        const user = await User.findById(userId);
        if (user) {
            provider = await Provider.findOne({ email: user.email });
            if (provider && !provider.userId) {
                provider.userId = user._id;
                await provider.save();
            }
        }
    }
    return provider;
}

async function ensureProviderOwnership(provider, userId) {
    if (provider.userId) {
        return provider.userId.toString() === userId;
    }
    const user = await User.findById(userId);
    if (user && provider.email && provider.email.toLowerCase() === user.email.toLowerCase()) {
        provider.userId = user._id;
        await provider.save();
        return true;
    }
    return false;
}

function canViewProvider(req, provider, getOptionalAuthUser) {
    if (!provider) return false;
    if (provider.verified === true && provider.verificationStatus === "approved") {
        return true;
    }
    const adminApiKey = process.env.ADMIN_API_KEY;
    if (adminApiKey && safeKeyEquals(req.get("x-admin-key"), adminApiKey)) {
        return true;
    }
    const authUser = getOptionalAuthUser(req);
    if (authUser && authUser.role === "admin") {
        return true;
    }
    if (authUser && authUser.role === "provider" && provider.userId && provider.userId.toString() === authUser.userId) {
        return true;
    }
    return false;
}

async function attachRatingsToProviders(providers) {
    if (!providers.length) return [];
    const ratings = await Review.aggregate([
        {
            $match: {
                provider: { $in: providers.map(p => p._id) },
                isHidden: { $ne: true }
            }
        },
        {
            $group: {
                _id: "$provider",
                averageRating: { $avg: "$rating" },
                reviewCount: { $sum: 1 },
                stars5: { $sum: { $cond: [{ $eq: ["$rating", 5] }, 1, 0] } },
                stars4: { $sum: { $cond: [{ $eq: ["$rating", 4] }, 1, 0] } },
                stars3: { $sum: { $cond: [{ $eq: ["$rating", 3] }, 1, 0] } },
                stars2: { $sum: { $cond: [{ $eq: ["$rating", 2] }, 1, 0] } },
                stars1: { $sum: { $cond: [{ $eq: ["$rating", 1] }, 1, 0] } }
            }
        }
    ]);
    const ratingsByProvider = new Map(ratings.map(r => [r._id.toString(), r]));

    return providers.map(provider => {
        const docObj = typeof provider.toObject === "function" ? provider.toObject() : { ...provider };
        const stats = ratingsByProvider.get(provider._id.toString());
        return {
            ...docObj,
            averageRating: stats?.averageRating || 0,
            reviewCount: stats?.reviewCount || 0,
            ratingBreakdown: {
                5: stats?.stars5 || 0,
                4: stats?.stars4 || 0,
                3: stats?.stars3 || 0,
                2: stats?.stars2 || 0,
                1: stats?.stars1 || 0
            }
        };
    });
}

async function validateAvailabilityAgainstActiveBookings(providerId, incomingSlots) {
    const activeBookings = await Booking.find({
        provider: providerId,
        status: { $in: ["pending", "confirmed"] }
    }).select("date startTime endTime bookingRef status");

    for (const active of activeBookings) {
        const stillExists = incomingSlots.find(slot =>
            slot.date === active.date &&
            slot.startTime === active.startTime &&
            slot.endTime === active.endTime
        );
        if (!stillExists) {
            return `Cannot remove time slot ${active.date} (${active.startTime}–${active.endTime}) because an active ${active.status} appointment exists.`;
        }
        // Keep booked slot unavailable regardless of client flag tampering
        stillExists.isAvailable = false;
    }

    return null;
}

function expandRecurringAvailability(rules, existingSlots = [], weeksAhead = 4) {
    const clampedWeeks = Math.min(Math.max(Number(weeksAhead) || 4, 1), 8);
    const totalDays = clampedWeeks * 7;
    const generated = [...existingSlots.map(s => ({
        date: s.date,
        startTime: s.startTime,
        endTime: s.endTime,
        isAvailable: s.isAvailable !== false
    }))];

    const activeRules = (rules || []).filter(r => r && r.isActive !== false);
    for (let offset = 0; offset < totalDays; offset++) {
        const dateStr = formatOffsetDate(offset);
        const dow = getDayOfWeek(dateStr);
        for (const rule of activeRules) {
            if (Number(rule.dayOfWeek) !== dow) continue;
            if (isSlotInPast(dateStr, rule.startTime)) continue;

            const conflictsWithExisting = generated.some(slot =>
                slot.date === dateStr &&
                slot.startTime < rule.endTime &&
                slot.endTime > rule.startTime
            );
            if (!conflictsWithExisting) {
                generated.push({
                    date: dateStr,
                    startTime: rule.startTime,
                    endTime: rule.endTime,
                    isAvailable: true
                });
            }
        }
    }

    generated.sort((a, b) => (a.date === b.date ? a.startTime.localeCompare(b.startTime) : a.date.localeCompare(b.date)));
    return generated;
}

module.exports = {
    buildDefaultAvailability,
    findProviderForUser,
    ensureProviderOwnership,
    canViewProvider,
    attachRatingsToProviders,
    validateAvailabilityAgainstActiveBookings,
    expandRecurringAvailability
};
