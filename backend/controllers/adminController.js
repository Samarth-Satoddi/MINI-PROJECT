const bcrypt = require("bcryptjs");
const User = require("../models/User");
const Provider = require("../models/Provider");
const Booking = require("../models/Booking");
const Review = require("../models/Review");
const Category = require("../models/Category");
const AdminLog = require("../models/AdminLog");
const { signToken } = require("../middleware/auth");
const { DEFAULT_CATEGORIES, PROVIDER_VERIFICATION_STATUSES } = require("../config/constants");
const { isValidObjectIdString, escapeRegExp, sanitizeCsvCell } = require("../utils/validation");
const { recordAdminAction } = require("../services/adminLogService");
const { notifyProviderVerification } = require("../services/notificationService");
const { invalidateProviderCaches, invalidateCategoryCache } = require("../utils/cache");
const { runInBackground } = require("../utils/background");

async function adminLogin(req, res) {
    try {
        const { email, password } = req.body;
        if (typeof email !== "string" || typeof password !== "string" || !email.trim() || !password) {
            return res.status(400).json({ message: "Admin email and password are required." });
        }

        const user = await User.findOne({ email: email.trim().toLowerCase(), role: "admin" });
        if (!user) {
            return res.status(401).json({ message: "Invalid administrator credentials." });
        }
        if (user.isActive === false) {
            return res.status(403).json({ message: "Administrator account is disabled." });
        }

        const isMatch = await bcrypt.compare(password, user.passwordHash);
        if (!isMatch) {
            return res.status(401).json({ message: "Invalid administrator credentials." });
        }

        const token = signToken(user);
        req.adminActor = { actorUserId: user._id, actorEmail: user.email, authMethod: "jwt" };
        await recordAdminAction(req, { action: "ADMIN_LOGIN", targetType: "User", targetId: user._id, details: `Admin ${user.email} signed in` });

        return res.json({
            success: true,
            message: "Admin authenticated successfully.",
            token,
            user: {
                _id: user._id,
                name: user.name,
                email: user.email,
                role: user.role
            }
        });
    } catch (error) {
        return res.status(error.statusCode || 500).json({ message: error.message || "Admin login failed." });
    }
}

function verifyAdmin(req, res) {
    return res.json({
        success: true,
        message: "Admin authenticated successfully.",
        authMethod: req.adminActor?.authMethod || "admin-key",
        actorEmail: req.adminActor?.actorEmail || "legacy-admin-key"
    });
}

async function getAdminStats(req, res) {
    try {
        const [
            totalCustomers,
            activeCustomers,
            providerCounts,
            bookingCounts,
            totalReviews,
            reportedReviews,
            categoryCount,
            monthlyBookingAgg
        ] = await Promise.all([
            User.countDocuments({ role: "customer" }),
            User.countDocuments({ role: "customer", isActive: { $ne: false } }),
            Provider.aggregate([
                { $group: { _id: "$verificationStatus", count: { $sum: 1 } } }
            ]),
            Booking.aggregate([
                { $group: { _id: "$status", count: { $sum: 1 } } }
            ]),
            Review.countDocuments(),
            Review.countDocuments({ reported: true }),
            Category.countDocuments({ isActive: true }),
            Booking.aggregate([
                {
                    $project: {
                        month: { $substr: ["$date", 0, 7] },
                        status: "$status"
                    }
                },
                {
                    $group: {
                        _id: "$month",
                        bookings: { $sum: 1 },
                        completed: { $sum: { $cond: [{ $eq: ["$status", "completed"] }, 1, 0] } }
                    }
                },
                { $sort: { _id: 1 } },
                { $limit: 12 }
            ])
        ]);

        const providerByStatus = { pending: 0, approved: 0, rejected: 0, suspended: 0 };
        providerCounts.forEach(item => {
            if (item._id) providerByStatus[item._id] = item.count;
        });

        const bookingsByStatus = { pending: 0, confirmed: 0, completed: 0, cancelled: 0, rejected: 0 };
        bookingCounts.forEach(item => {
            if (item._id) bookingsByStatus[item._id] = item.count;
        });

        const totalProviders = Object.values(providerByStatus).reduce((a, b) => a + b, 0);
        const totalBookings = Object.values(bookingsByStatus).reduce((a, b) => a + b, 0);

        return res.json({
            totalCustomers,
            activeCustomers,
            totalProviders,
            providerByStatus,
            totalBookings,
            bookingsByStatus,
            totalReviews,
            reportedReviews,
            totalCategories: categoryCount > 0 ? categoryCount : DEFAULT_CATEGORIES.length,
            monthlyBookings: monthlyBookingAgg.map(m => ({
                month: m._id,
                bookings: m.bookings,
                completed: m.completed
            }))
        });
    } catch (error) {
        return res.status(500).json({ message: error.message || "Failed to fetch admin statistics." });
    }
}

async function listAdminProviders(req, res) {
    try {
        const status = req.query.status;
        const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
        const query = {};

        if (typeof status === "string" && status !== "all") {
            if (!PROVIDER_VERIFICATION_STATUSES.includes(status)) {
                return res.status(400).json({ message: "Invalid verification status filter." });
            }
            query.verificationStatus = status;
        }

        if (search) {
            const rx = new RegExp(escapeRegExp(search), "i");
            query.$or = [{ name: rx }, { email: rx }, { category: rx }, { location: rx }];
        }

        const total = await Provider.countDocuments(query);
        res.set("X-Total-Count", String(total));

        if (req.query.paginated === "true") {
            const page = Math.max(1, parseInt(req.query.page, 10) || 1);
            const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
            const providers = await Provider.find(query)
                .sort({ createdAt: -1 })
                .skip((page - 1) * limit)
                .limit(limit);
            return res.json({
                providers,
                pagination: { total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) }
            });
        }

        const providers = await Provider.find(query).sort({ createdAt: -1 });
        return res.json(providers);
    } catch (error) {
        return res.status(500).json({ message: error.message || "Failed to fetch providers." });
    }
}

async function updateProviderVerification(req, res) {
    try {
        if (!isValidObjectIdString(req.params.id)) {
            return res.status(404).json({ message: "Provider Not Found" });
        }
        const { status, reason } = req.body;

        if (!["approved", "rejected", "suspended", "pending"].includes(status)) {
            return res.status(400).json({ message: "Status must be approved, rejected, suspended, or pending." });
        }

        const cleanReason = typeof reason === "string" ? reason.trim().slice(0, 300) : "";
        const updatePayload = {
            verificationStatus: status,
            verified: status === "approved",
            rejectionReason: status === "rejected" ? cleanReason : "",
            suspendedReason: status === "suspended" ? cleanReason : ""
        };

        const provider = await Provider.findByIdAndUpdate(
            req.params.id,
            updatePayload,
            { returnDocument: "after", runValidators: true }
        );

        if (!provider) {
            return res.status(404).json({ message: "Provider Not Found" });
        }

        await invalidateProviderCaches(provider._id);
        await runInBackground(async () => {
            await recordAdminAction(req, {
                action: `PROVIDER_${status.toUpperCase()}`,
                targetType: "Provider",
                targetId: provider._id,
                details: `${provider.name} set to ${status}${cleanReason ? ` (${cleanReason})` : ""}`
            });
            await notifyProviderVerification({ provider, status, reason: cleanReason });
        });

        return res.json({ message: `Provider verification updated to ${status}.`, provider });
    } catch (error) {
        return res.status(500).json({ message: error.message || "Failed to update provider status." });
    }
}

async function listCustomers(req, res) {
    try {
        const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
        const query = { role: "customer" };
        if (search) {
            const rx = new RegExp(escapeRegExp(search), "i");
            query.$or = [{ name: rx }, { email: rx }, { city: rx }];
        }

        const customers = await User.find(query)
            .select("-passwordHash -resetTokenHash -resetTokenExpiresAt")
            .sort({ createdAt: -1 })
            .limit(200);

        const customerIds = customers.map(c => c._id);
        const bookingStats = await Booking.aggregate([
            { $match: { customer: { $in: customerIds } } },
            { $group: { _id: "$customer", bookingCount: { $sum: 1 } } }
        ]);
        const countMap = new Map(bookingStats.map(b => [b._id.toString(), b.bookingCount]));

        return res.json(customers.map(c => ({
            ...c.toObject(),
            bookingCount: countMap.get(c._id.toString()) || 0
        })));
    } catch (error) {
        return res.status(500).json({ message: error.message || "Failed to list customers." });
    }
}

async function updateCustomerStatus(req, res) {
    try {
        if (!isValidObjectIdString(req.params.id)) {
            return res.status(404).json({ message: "Customer Not Found" });
        }
        const { isActive } = req.body;
        if (typeof isActive !== "boolean") {
            return res.status(400).json({ message: "isActive boolean flag is required." });
        }

        const user = await User.findOneAndUpdate(
            { _id: req.params.id, role: "customer" },
            { isActive },
            { returnDocument: "after" }
        ).select("-passwordHash -resetTokenHash -resetTokenExpiresAt");

        if (!user) {
            return res.status(404).json({ message: "Customer Not Found" });
        }

        await recordAdminAction(req, {
            action: isActive ? "CUSTOMER_ACTIVATED" : "CUSTOMER_DEACTIVATED",
            targetType: "User",
            targetId: user._id,
            details: `Customer ${user.email} isActive=${isActive}`
        });

        return res.json({
            message: `Customer account ${isActive ? "activated" : "deactivated"}.`,
            customer: user
        });
    } catch (error) {
        return res.status(500).json({ message: error.message || "Failed to update customer status." });
    }
}

async function listAdminBookings(req, res) {
    try {
        const status = typeof req.query.status === "string" ? req.query.status.trim().toLowerCase() : "";
        const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
        const query = {};

        if (status && status !== "all") {
            if (!["pending", "confirmed", "completed", "cancelled", "rejected"].includes(status)) {
                return res.status(400).json({ message: "Invalid booking status filter." });
            }
            query.status = status;
        }
        if (search) {
            const rx = new RegExp(escapeRegExp(search), "i");
            query.$or = [
                { customerName: rx },
                { customerEmail: rx },
                { service: rx },
                { bookingRef: rx }
            ];
        }

        const page = Math.max(1, parseInt(req.query.page, 10) || 1);
        const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 25));
        const [total, bookings] = await Promise.all([
            Booking.countDocuments(query),
            Booking.find(query)
                .populate("provider", "name category location hourlyRate")
                .sort({ createdAt: -1 })
                .skip((page - 1) * limit)
                .limit(limit)
        ]);

        return res.json({
            bookings,
            pagination: { total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) }
        });
    } catch (error) {
        return res.status(500).json({ message: error.message || "Failed to list bookings." });
    }
}

async function exportProvidersCsv(req, res) {
    try {
        const providers = await Provider.find().sort({ createdAt: -1 });
        const headers = ["ID", "Name", "Category", "Location", "HourlyRate", "Status", "Phone", "Email", "CreatedAt"];
        const rows = providers.map(p => [
            p._id, p.name, p.category, p.location, p.hourlyRate, p.verificationStatus, p.phone, p.email, p.createdAt?.toISOString() || ""
        ].map(sanitizeCsvCell).join(","));
        const csv = [headers.join(","), ...rows].join("\n");

        await recordAdminAction(req, { action: "EXPORT_PROVIDERS_CSV", targetType: "Provider", details: `Exported ${providers.length} provider records` });
        res.set("Content-Type", "text/csv; charset=utf-8");
        res.set("Content-Disposition", "attachment; filename=\"providers-report.csv\"");
        return res.send(csv);
    } catch (error) {
        return res.status(500).json({ message: error.message || "Failed to export providers CSV." });
    }
}

async function exportBookingsCsv(req, res) {
    try {
        const bookings = await Booking.find().populate("provider", "name category").sort({ createdAt: -1 });
        const headers = ["BookingRef", "CustomerName", "CustomerEmail", "ProviderName", "Service", "Date", "StartTime", "EndTime", "EstimatedCost", "Status"];
        const rows = bookings.map(b => [
            b.bookingRef || b._id, b.customerName, b.customerEmail, b.provider?.name || "N/A",
            b.service, b.date, b.startTime, b.endTime, b.estimatedCost ?? "", b.status
        ].map(sanitizeCsvCell).join(","));
        const csv = [headers.join(","), ...rows].join("\n");

        await recordAdminAction(req, { action: "EXPORT_BOOKINGS_CSV", targetType: "Booking", details: `Exported ${bookings.length} booking records` });
        res.set("Content-Type", "text/csv; charset=utf-8");
        res.set("Content-Disposition", "attachment; filename=\"bookings-report.csv\"");
        return res.send(csv);
    } catch (error) {
        return res.status(500).json({ message: error.message || "Failed to export bookings CSV." });
    }
}

async function listAdminReviews(req, res) {
    try {
        const reportedOnly = req.query.reported === "true";
        const query = reportedOnly ? { reported: true } : {};
        const reviews = await Review.find(query)
            .populate("provider", "name category location")
            .sort({ reported: -1, createdAt: -1 })
            .limit(200);
        return res.json(reviews);
    } catch (error) {
        return res.status(500).json({ message: error.message || "Failed to fetch reviews." });
    }
}

async function moderateReview(req, res) {
    try {
        if (!isValidObjectIdString(req.params.id)) {
            return res.status(404).json({ message: "Review not found." });
        }
        const { action } = req.body;
        if (!["hide", "unhide", "dismiss_report", "delete"].includes(action)) {
            return res.status(400).json({ message: "Invalid moderation action." });
        }

        if (action === "delete") {
            const deleted = await Review.findByIdAndDelete(req.params.id);
            if (!deleted) return res.status(404).json({ message: "Review not found." });
            await invalidateProviderCaches(deleted.provider);
            await runInBackground(() => recordAdminAction(req, { action: "REVIEW_DELETED", targetType: "Review", targetId: req.params.id, details: `Removed review by ${deleted.reviewerName}` }));
            return res.json({ message: "Review deleted permanently.", deletedId: req.params.id });
        }

        const updates = action === "hide"
            ? { isHidden: true }
            : (action === "unhide" ? { isHidden: false } : { reported: false, reportReason: "" });

        const review = await Review.findByIdAndUpdate(req.params.id, updates, { returnDocument: "after" });
        if (!review) return res.status(404).json({ message: "Review not found." });

        await invalidateProviderCaches(review.provider);
        await runInBackground(() => recordAdminAction(req, { action: `REVIEW_${action.toUpperCase()}`, targetType: "Review", targetId: review._id }));
        return res.json({ message: `Review moderation applied (${action}).`, review });
    } catch (error) {
        return res.status(500).json({ message: error.message || "Failed to moderate review." });
    }
}

async function ensureCategoriesSeeded() {
    const existingCount = await Category.countDocuments();
    if (existingCount === 0) {
        await Category.insertMany(
            DEFAULT_CATEGORIES.map(name => ({
                name,
                slug: name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
                isActive: true
            })),
            { ordered: false }
        ).catch(() => {});
    }
}

async function listAdminCategories(req, res) {
    try {
        await ensureCategoriesSeeded();
        const categories = await Category.find().sort({ name: 1 });
        return res.json(categories);
    } catch (error) {
        return res.status(500).json({ message: error.message || "Failed to list categories." });
    }
}

async function createAdminCategory(req, res) {
    try {
        const { name, description } = req.body;
        if (typeof name !== "string" || !name.trim()) {
            return res.status(400).json({ message: "Category name is required." });
        }
        await ensureCategoriesSeeded();
        const cleanName = name.trim();
        const slug = cleanName.toLowerCase().replace(/[^a-z0-9]+/g, "-");

        const existing = await Category.findOne({ $or: [{ name: new RegExp(`^${escapeRegExp(cleanName)}$`, "i") }, { slug }] });
        if (existing) {
            return res.status(409).json({ message: "Category already exists." });
        }

        const category = await Category.create({
            name: cleanName,
            slug,
            description: typeof description === "string" ? description.trim() : "",
            isActive: true
        });
        await invalidateCategoryCache();
        await runInBackground(() => recordAdminAction(req, { action: "CATEGORY_CREATED", targetType: "Category", targetId: category._id, details: cleanName }));
        return res.status(201).json({ message: "Category added successfully.", category });
    } catch (error) {
        return res.status(500).json({ message: error.message || "Failed to create category." });
    }
}

async function toggleAdminCategory(req, res) {
    try {
        if (!isValidObjectIdString(req.params.id)) {
            return res.status(404).json({ message: "Category not found." });
        }
        const category = await Category.findById(req.params.id);
        if (!category) return res.status(404).json({ message: "Category not found." });

        category.isActive = !category.isActive;
        await category.save();
        await invalidateCategoryCache();
        await runInBackground(() => recordAdminAction(req, {
            action: category.isActive ? "CATEGORY_ENABLED" : "CATEGORY_DISABLED",
            targetType: "Category",
            targetId: category._id,
            details: category.name
        }));
        return res.json({ message: "Category status updated.", category });
    } catch (error) {
        return res.status(500).json({ message: error.message || "Failed to update category." });
    }
}

async function listAdminLogs(req, res) {
    try {
        const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 40));
        const logs = await AdminLog.find().sort({ createdAt: -1 }).limit(limit);
        return res.json(logs);
    } catch (error) {
        return res.status(500).json({ message: error.message || "Failed to load activity logs." });
    }
}

module.exports = {
    adminLogin,
    verifyAdmin,
    getAdminStats,
    listAdminProviders,
    updateProviderVerification,
    listCustomers,
    updateCustomerStatus,
    listAdminBookings,
    exportProvidersCsv,
    exportBookingsCsv,
    listAdminReviews,
    moderateReview,
    listAdminCategories,
    createAdminCategory,
    toggleAdminCategory,
    listAdminLogs
};
