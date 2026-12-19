const Provider = require("../models/Provider");
const Booking = require("../models/Booking");
const Review = require("../models/Review");
const Notification = require("../models/Notification");
const { getOptionalAuthUser } = require("../middleware/auth");
const {
    buildDefaultAvailability,
    findProviderForUser,
    ensureProviderOwnership,
    canViewProvider,
    attachRatingsToProviders,
    validateAvailabilityAgainstActiveBookings,
    expandRecurringAvailability
} = require("../services/providerService");
const {
    isValidObjectIdString,
    escapeRegExp,
    buildLocationRegex,
    validateAvailabilitySlots,
    validateProfileImage,
    validateServicePrices
} = require("../utils/validation");
const { getNowInAppTimezone } = require("../utils/timezone");
const { scoreProvider } = require("../utils/recommendations");
const {
    hashKey,
    getProvidersListVersion,
    cacheGet,
    cacheSet,
    invalidateProviderCaches,
    setPublicCacheHeaders
} = require("../utils/cache");

async function listProviders(req, res) {
    try {
        const filters = {
            verified: true,
            verificationStatus: "approved"
        };

        const rawCategory = typeof req.query.category === "string" ? req.query.category.trim() : "";
        const rawLocation = typeof req.query.location === "string" ? req.query.location.trim() : "";
        const rawCity = typeof req.query.city === "string" ? req.query.city.trim() : "";
        const effectiveArea = rawLocation || rawCity;
        const rawSearch = typeof req.query.search === "string" ? req.query.search.trim() : "";
        const availableDate = typeof req.query.availableDate === "string" ? req.query.availableDate.trim() : "";

        if (rawCategory && rawCategory.toLowerCase() !== "all") {
            filters.category = new RegExp(`^${escapeRegExp(rawCategory)}$`, "i");
        }

        if (effectiveArea) {
            filters.location = buildLocationRegex(effectiveArea);
        }

        if (rawSearch) {
            const rx = new RegExp(escapeRegExp(rawSearch), "i");
            filters.$or = [
                { name: rx },
                { category: rx },
                { services: rx },
                { description: rx }
            ];
        }

        const minPrice = req.query.minPrice !== undefined && req.query.minPrice !== "" ? Number(req.query.minPrice) : null;
        const maxPrice = req.query.maxPrice !== undefined && req.query.maxPrice !== "" ? Number(req.query.maxPrice) : null;
        if (Number.isFinite(minPrice) || Number.isFinite(maxPrice)) {
            filters.hourlyRate = {};
            if (Number.isFinite(minPrice)) filters.hourlyRate.$gte = Math.max(0, minPrice);
            if (Number.isFinite(maxPrice)) filters.hourlyRate.$lte = Math.max(0, maxPrice);
        }

        const isPublicRequest = !req.headers.authorization && !req.get("x-admin-key");
        const cacheKeyParams = JSON.stringify({
            category: rawCategory.toLowerCase(),
            area: effectiveArea.toLowerCase(),
            search: rawSearch.toLowerCase(),
            availableDate,
            minPrice: req.query.minPrice ?? "",
            maxPrice: req.query.maxPrice ?? "",
            minRating: req.query.minRating ?? "",
            availableOnly: req.query.availableOnly ?? "",
            sort: req.query.sort ?? "rating_desc",
            paginated: req.query.paginated ?? "",
            page: req.query.page ?? "",
            limit: req.query.limit ?? ""
        });
        const listVer = await getProvidersListVersion();
        const cacheKey = `lsm:providers:list:v${listVer}:${hashKey(cacheKeyParams)}`;

        if (isPublicRequest) {
            const cached = await cacheGet(cacheKey);
            if (cached.hit && cached.value) {
                const payload = cached.value;
                if (payload?.total !== undefined) {
                    res.set("X-Total-Count", String(payload.total));
                }
                setPublicCacheHeaders(req, res, { sMaxAge: 60, staleWhileRevalidate: 300, cacheStatus: "HIT" });
                return res.json(payload.body);
            }
        }

        const providers = await Provider.find(filters)
            .select("-activeSlotLocks -recurringAvailability -__v -rejectionReason -suspendedReason")
            .lean();
        let enriched = await attachRatingsToProviders(providers);

        const nowInTz = getNowInAppTimezone();
        const nowDate = nowInTz.date;
        const nowTime = nowInTz.time || "00:00";
        enriched = enriched.map(p => {
            const openSlots = (p.availability || [])
                .filter(s => s && s.isAvailable && (s.date > nowDate || (s.date === nowDate && s.startTime > nowTime)))
                .sort((a, b) => (a.date === b.date ? a.startTime.localeCompare(b.startTime) : a.date.localeCompare(b.date)));
            const avg = Number(p.averageRating || 0);
            const revCount = Number(p.reviewCount || 0);
            const rec = scoreProvider(p, {
                preferredCategory: rawCategory && rawCategory !== "All" ? rawCategory : "",
                preferredLocation: effectiveArea,
                availableDate
            });
            return {
                ...p,
                openSlotsCount: openSlots.length,
                soonestSlot: openSlots.length > 0 ? `${openSlots[0].date} ${openSlots[0].startTime}` : null,
                isTopRated: avg >= 4.5 && revCount >= 3,
                recommendationScore: rec.score,
                recommendationReasons: rec.reasons
            };
        });

        const minRating = req.query.minRating !== undefined && req.query.minRating !== "" ? Number(req.query.minRating) : null;
        if (Number.isFinite(minRating) && minRating > 0) {
            enriched = enriched.filter(p => Number(p.reviewCount || 0) > 0 && Number(p.averageRating || 0) >= minRating);
        }

        if (req.query.availableOnly === "true") {
            enriched = enriched.filter(p => p.openSlotsCount > 0);
        }

        if (availableDate) {
            enriched = enriched.filter(p =>
                (p.availability || []).some(s => s && s.isAvailable && s.date === availableDate)
            );
        }

        const stableTie = (a, b) =>
            String(a.name || "").localeCompare(String(b.name || "")) ||
            String(a._id || "").localeCompare(String(b._id || ""));

        const compareHighestRated = (a, b) => {
            const aRated = Number(a.reviewCount || 0) > 0 ? 1 : 0;
            const bRated = Number(b.reviewCount || 0) > 0 ? 1 : 0;
            if (bRated !== aRated) return bRated - aRated;
            const ratingDiff = Number(b.averageRating || 0) - Number(a.averageRating || 0);
            if (ratingDiff !== 0) return ratingDiff;
            const countDiff = Number(b.reviewCount || 0) - Number(a.reviewCount || 0);
            if (countDiff !== 0) return countDiff;
            return stableTie(a, b);
        };

        const sort = typeof req.query.sort === "string" && req.query.sort.trim() ? req.query.sort.trim() : "rating_desc";
        if (sort === "price_asc") {
            enriched.sort((a, b) => (a.hourlyRate || 0) - (b.hourlyRate || 0) || compareHighestRated(a, b));
        } else if (sort === "price_desc") {
            enriched.sort((a, b) => (b.hourlyRate || 0) - (a.hourlyRate || 0) || compareHighestRated(a, b));
        } else if (sort === "reviews_desc") {
            enriched.sort((a, b) => (b.reviewCount || 0) - (a.reviewCount || 0) || (b.averageRating || 0) - (a.averageRating || 0) || stableTie(a, b));
        } else if (sort === "name_asc") {
            enriched.sort(stableTie);
        } else if (sort === "available_soonest") {
            enriched.sort((a, b) => {
                if (a.soonestSlot && b.soonestSlot) {
                    const diff = a.soonestSlot.localeCompare(b.soonestSlot);
                    if (diff !== 0) return diff;
                } else if (a.soonestSlot) {
                    return -1;
                } else if (b.soonestSlot) {
                    return 1;
                }
                return compareHighestRated(a, b);
            });
        } else if (sort === "availability_desc") {
            enriched.sort((a, b) => (b.openSlotsCount || 0) - (a.openSlotsCount || 0) || compareHighestRated(a, b));
        } else if (sort === "recommended") {
            enriched.sort((a, b) => (b.recommendationScore || 0) - (a.recommendationScore || 0) || compareHighestRated(a, b));
        } else {
            // Default: Highest Rated (unrounded average desc -> reviewCount desc -> unrated last -> stable name/id)
            enriched.sort(compareHighestRated);
        }

        const total = enriched.length;
        res.set("X-Total-Count", String(total));

        let responseBody;
        if (req.query.paginated === "true") {
            const page = Math.max(1, parseInt(req.query.page, 10) || 1);
            const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 12));
            const startIndex = (page - 1) * limit;
            responseBody = {
                providers: enriched.slice(startIndex, startIndex + limit),
                pagination: {
                    total,
                    page,
                    limit,
                    totalPages: Math.max(1, Math.ceil(total / limit))
                }
            };
        } else {
            responseBody = enriched;
        }

        if (isPublicRequest) {
            await cacheSet(cacheKey, { total, body: responseBody }, 60);
            setPublicCacheHeaders(req, res, { sMaxAge: 60, staleWhileRevalidate: 300, cacheStatus: "MISS" });
        } else {
            res.set("X-Cache", "BYPASS");
            res.set("Cache-Control", "private, no-store");
        }

        return res.json(responseBody);
    } catch (error) {
        return res.status(500).json({ message: error.message || "Failed to fetch providers." });
    }
}

async function getMyProviderProfile(req, res) {
    try {
        const provider = await findProviderForUser(req.user.userId);
        if (!provider) {
            return res.status(404).json({ message: "No provider profile linked to this user." });
        }

        const [providerWithRating] = await attachRatingsToProviders([provider]);
        return res.json(providerWithRating);
    } catch (error) {
        return res.status(500).json({ message: error.message });
    }
}

async function updateMyProviderProfile(req, res) {
    try {
        const provider = await findProviderForUser(req.user.userId);
        if (!provider) {
            return res.status(404).json({ message: "No provider profile linked to this user." });
        }

        const allowedFields = [
            "name", "category", "description", "location", "phone", "email",
            "hourlyRate", "services"
        ];
        allowedFields.forEach(field => {
            if (req.body[field] !== undefined) {
                provider[field] = req.body[field];
            }
        });

        if (req.body.profileImage !== undefined) {
            const imgCheck = validateProfileImage(req.body.profileImage);
            if (!imgCheck.valid) {
                return res.status(400).json({ message: imgCheck.message });
            }
            provider.profileImage = imgCheck.value;
        }

        if (req.body.servicePrices !== undefined) {
            const pricesCheck = validateServicePrices(req.body.servicePrices);
            if (!pricesCheck.valid) {
                return res.status(400).json({ message: pricesCheck.message });
            }
            provider.servicePrices = pricesCheck.value;
        }

        if (req.body.availability !== undefined) {
            const slotError = validateAvailabilitySlots(req.body.availability);
            if (slotError) {
                return res.status(400).json({ message: slotError });
            }
            const conflictMsg = await validateAvailabilityAgainstActiveBookings(provider._id, req.body.availability);
            if (conflictMsg) {
                return res.status(409).json({ message: conflictMsg });
            }
            provider.availability = req.body.availability;
        }

        const updated = await provider.save();
        await invalidateProviderCaches(updated._id);
        const [updatedWithRating] = await attachRatingsToProviders([updated]);
        return res.json({
            message: "Provider Profile Updated Successfully",
            provider: updatedWithRating
        });
    } catch (error) {
        return res.status(500).json({ message: error.message || "Failed to update profile." });
    }
}

async function saveRecurringAvailability(req, res) {
    try {
        const provider = await findProviderForUser(req.user.userId);
        if (!provider) {
            return res.status(404).json({ message: "No provider profile linked to this user." });
        }

        const { rules, weeksAhead = 4 } = req.body;
        if (!Array.isArray(rules) || rules.length === 0) {
            return res.status(400).json({ message: "Select at least one weekly availability rule." });
        }

        for (const rule of rules) {
            const dow = Number(rule?.dayOfWeek);
            if (!Number.isInteger(dow) || dow < 0 || dow > 6) {
                return res.status(400).json({ message: "Each rule must specify a weekday (0–6)." });
            }
            if (!rule.startTime || !rule.endTime || rule.startTime >= rule.endTime) {
                return res.status(400).json({ message: "Each recurring slot must have a valid time range." });
            }
        }

        provider.recurringAvailability = rules.map(r => ({
            dayOfWeek: Number(r.dayOfWeek),
            startTime: r.startTime,
            endTime: r.endTime,
            isActive: r.isActive !== false
        }));

        provider.availability = expandRecurringAvailability(
            provider.recurringAvailability,
            provider.availability,
            weeksAhead
        );

        await provider.save();
        await invalidateProviderCaches(provider._id);
        return res.json({
            message: "Recurring weekly schedule applied.",
            availability: provider.availability,
            recurringAvailability: provider.recurringAvailability
        });
    } catch (error) {
        return res.status(500).json({ message: error.message || "Failed to save recurring availability." });
    }
}

async function getMyProviderAnalytics(req, res) {
    try {
        const provider = await findProviderForUser(req.user.userId);
        if (!provider) {
            return res.status(404).json({ message: "No provider profile linked to this user." });
        }

        const [bookings, reviews] = await Promise.all([
            Booking.find({ provider: provider._id }).select("date status estimatedCost startTime endTime createdAt"),
            Review.find({ provider: provider._id, isHidden: { $ne: true } }).select("rating createdAt")
        ]);

        const byStatus = { pending: 0, confirmed: 0, completed: 0, cancelled: 0, rejected: 0 };
        const monthMap = new Map();
        let estimatedEarnings = 0;

        for (const b of bookings) {
            byStatus[b.status] = (byStatus[b.status] || 0) + 1;
            const monthKey = typeof b.date === "string" && b.date.length >= 7
                ? b.date.slice(0, 7)
                : new Date(b.createdAt).toISOString().slice(0, 7);
            const currentMonth = monthMap.get(monthKey) || { month: monthKey, bookings: 0, completed: 0, estimatedEarnings: 0 };
            currentMonth.bookings += 1;
            if (b.status === "completed") {
                const amt = Number(b.estimatedCost) || Number(provider.hourlyRate) || 0;
                estimatedEarnings += amt;
                currentMonth.completed += 1;
                currentMonth.estimatedEarnings += amt;
            }
            monthMap.set(monthKey, currentMonth);
        }

        const monthlyStats = Array.from(monthMap.values())
            .sort((a, b) => a.month.localeCompare(b.month))
            .slice(-6);

        const totalReviews = reviews.length;
        const averageRating = totalReviews > 0
            ? Math.round((reviews.reduce((acc, r) => acc + r.rating, 0) / totalReviews) * 100) / 100
            : 0;

        return res.json({
            totalBookings: bookings.length,
            byStatus,
            completionRate: bookings.length > 0 ? Math.round((byStatus.completed / bookings.length) * 100) : 0,
            estimatedEarnings,
            earningsDisclaimer: "Estimated from completed bookings using listed service rates; does not reflect actual settled payments.",
            averageRating,
            totalReviews,
            monthlyStats
        });
    } catch (error) {
        return res.status(500).json({ message: error.message || "Failed to load analytics." });
    }
}

async function getProviderById(req, res) {
    try {
        if (!isValidObjectIdString(req.params.id)) {
            return res.status(404).json({ message: "Provider Not Found" });
        }
        const isPublicRequest = !req.headers.authorization && !req.get("x-admin-key");
        const cacheKey = `lsm:providers:detail:${req.params.id}`;

        if (isPublicRequest) {
            const cached = await cacheGet(cacheKey);
            if (cached.hit && cached.value) {
                setPublicCacheHeaders(req, res, { sMaxAge: 60, staleWhileRevalidate: 300, cacheStatus: "HIT" });
                return res.json(cached.value);
            }
        }

        const provider = await Provider.findById(req.params.id)
            .select("-activeSlotLocks -__v")
            .lean();

        if (!canViewProvider(req, provider, getOptionalAuthUser)) {
            return res.status(404).json({ message: "Provider Not Found" });
        }

        const [providerWithRating] = await attachRatingsToProviders([provider]);
        if (isPublicRequest && provider.verified && provider.verificationStatus === "approved") {
            await cacheSet(cacheKey, providerWithRating, 300);
            setPublicCacheHeaders(req, res, { sMaxAge: 60, staleWhileRevalidate: 300, cacheStatus: "MISS" });
        } else {
            res.set("X-Cache", "BYPASS");
            res.set("Cache-Control", "private, no-store");
        }
        return res.json(providerWithRating);
    } catch (error) {
        return res.status(500).json({ message: error.message || "Failed to fetch provider." });
    }
}

async function createProvider(req, res) {
    try {
        const { name, category, location } = req.body;
        if (typeof name !== "string" || typeof category !== "string" || typeof location !== "string" || !name.trim() || !category.trim() || !location.trim()) {
            return res.status(400).json({ message: "Name, category, and location are required." });
        }

        let availability;
        if (Array.isArray(req.body.availability) && req.body.availability.length > 0) {
            const slotError = validateAvailabilitySlots(req.body.availability);
            if (slotError) {
                return res.status(400).json({ message: slotError });
            }
            availability = req.body.availability;
        } else {
            availability = buildDefaultAvailability();
        }

        const authUser = getOptionalAuthUser(req);
        const services = Array.isArray(req.body.services)
            ? req.body.services.map(s => String(s).trim()).filter(Boolean)
            : (typeof req.body.services === "string"
                ? req.body.services.split(",").map(s => s.trim()).filter(Boolean)
                : [category.trim()]);

        const provider = await Provider.create({
            name: name.trim(),
            category: category.trim(),
            description: typeof req.body.description === "string" ? req.body.description : "",
            location: location.trim(),
            phone: typeof req.body.phone === "string" ? req.body.phone : "",
            email: typeof req.body.email === "string" ? req.body.email : "",
            hourlyRate: Math.max(0, Number(req.body.hourlyRate) || 0),
            services,
            availability,
            userId: authUser?.role === "provider" ? authUser.userId : null,
            verified: false,
            verificationStatus: "pending"
        });

        return res.status(201).json({
            message: "Provider profile created successfully. Pending admin approval.",
            provider
        });
    } catch (error) {
        return res.status(400).json({ message: error.message || "Failed to create provider profile." });
    }
}

async function updateProvider(req, res) {
    try {
        if (!isValidObjectIdString(req.params.id)) {
            return res.status(404).json({ message: "Provider Not Found" });
        }
        const provider = await Provider.findById(req.params.id);
        if (!provider) {
            return res.status(404).json({ message: "Provider Not Found" });
        }

        const ownsProvider = await ensureProviderOwnership(provider, req.user.userId);
        if (!ownsProvider) {
            return res.status(403).json({ message: "Forbidden. You can only update your own provider profile." });
        }

        const allowedFields = [
            "name", "category", "description", "location", "phone", "email",
            "hourlyRate", "services"
        ];
        const updates = Object.fromEntries(
            allowedFields
                .filter(field => req.body[field] !== undefined)
                .map(field => [field, req.body[field]])
        );

        if (req.body.profileImage !== undefined) {
            const imgCheck = validateProfileImage(req.body.profileImage);
            if (!imgCheck.valid) {
                return res.status(400).json({ message: imgCheck.message });
            }
            updates.profileImage = imgCheck.value;
        }

        if (req.body.servicePrices !== undefined) {
            const pricesCheck = validateServicePrices(req.body.servicePrices);
            if (!pricesCheck.valid) {
                return res.status(400).json({ message: pricesCheck.message });
            }
            updates.servicePrices = pricesCheck.value;
        }

        if (req.body.availability !== undefined) {
            const slotError = validateAvailabilitySlots(req.body.availability);
            if (slotError) {
                return res.status(400).json({ message: slotError });
            }
            const conflictMsg = await validateAvailabilityAgainstActiveBookings(provider._id, req.body.availability);
            if (conflictMsg) {
                return res.status(409).json({ message: conflictMsg });
            }
            updates.availability = req.body.availability;
        }

        const updated = await Provider.findByIdAndUpdate(
            req.params.id,
            updates,
            { returnDocument: "after", runValidators: true }
        );
        await invalidateProviderCaches(req.params.id);

        return res.json({
            message: "Provider Profile Updated Successfully",
            provider: updated
        });
    } catch (error) {
        return res.status(400).json({ message: error.message || "Failed to update provider profile." });
    }
}

async function deleteProvider(req, res) {
    try {
        if (!isValidObjectIdString(req.params.id)) {
            return res.status(404).json({ message: "Provider Not Found" });
        }
        const provider = await Provider.findById(req.params.id);
        if (!provider) {
            return res.status(404).json({ message: "Provider Not Found" });
        }

        const ownsProvider = await ensureProviderOwnership(provider, req.user.userId);
        if (!ownsProvider) {
            return res.status(403).json({ message: "Forbidden. You can only delete your own provider profile." });
        }

        await Provider.findByIdAndDelete(req.params.id);
        await Booking.deleteMany({ provider: req.params.id });
        await Review.deleteMany({ provider: req.params.id });
        await Notification.deleteMany({ providerId: req.params.id });
        await invalidateProviderCaches(req.params.id);

        return res.json({
            message: "Provider Deleted Successfully",
            id: req.params.id
        });
    } catch (error) {
        return res.status(500).json({ message: error.message || "Failed to delete provider." });
    }
}

async function getProviderAvailability(req, res) {
    try {
        if (!isValidObjectIdString(req.params.id)) {
            return res.status(404).json({ message: "Provider Not Found" });
        }
        const provider = await Provider.findById(req.params.id, "availability verified verificationStatus userId").lean();
        if (!canViewProvider(req, provider, getOptionalAuthUser)) {
            return res.status(404).json({ message: "Provider Not Found" });
        }
        res.set("Cache-Control", "private, no-store");
        return res.json(provider.availability);
    } catch (error) {
        return res.status(500).json({ message: error.message || "Failed to fetch availability." });
    }
}

async function updateProviderAvailability(req, res) {
    try {
        if (!isValidObjectIdString(req.params.id)) {
            return res.status(404).json({ message: "Provider Not Found" });
        }
        const slotError = validateAvailabilitySlots(req.body.availability);
        if (slotError) {
            return res.status(400).json({ message: slotError });
        }

        const provider = await Provider.findById(req.params.id);
        if (!provider) {
            return res.status(404).json({ message: "Provider Not Found" });
        }

        const ownsProvider = await ensureProviderOwnership(provider, req.user.userId);
        if (!ownsProvider) {
            return res.status(403).json({ message: "Forbidden. You can only update your own availability." });
        }

        const conflictMsg = await validateAvailabilityAgainstActiveBookings(provider._id, req.body.availability);
        if (conflictMsg) {
            return res.status(409).json({ message: conflictMsg });
        }

        const updated = await Provider.findByIdAndUpdate(
            req.params.id,
            { availability: req.body.availability },
            { returnDocument: "after", runValidators: true }
        );
        await invalidateProviderCaches(req.params.id);

        return res.json({
            message: "Availability Updated Successfully",
            availability: updated.availability
        });
    } catch (error) {
        return res.status(400).json({ message: error.message || "Failed to update availability." });
    }
}

module.exports = {
    listProviders,
    getMyProviderProfile,
    updateMyProviderProfile,
    saveRecurringAvailability,
    getMyProviderAnalytics,
    getProviderById,
    createProvider,
    updateProvider,
    deleteProvider,
    getProviderAvailability,
    updateProviderAvailability
};
