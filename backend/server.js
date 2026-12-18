const path = require("path");
require("dotenv").config({ path: path.join(__dirname, ".env") });

const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
const app = express();
const dns = require("dns");
const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const User = require("./models/User");
const Provider = require("./models/Provider");
const Booking = require("./models/Booking");
const Review = require("./models/Review");
const Notification = require("./models/Notification");
const { requireAuth, requireRole } = require("./middleware/auth");

const defaultAllowedOrigins = [
    "http://localhost:5173",
    "http://localhost:5174",
    "http://localhost:3000",
    "https://local-services-frontend-eight.vercel.app",
    "https://local-services-frontend-samarth092006s-projects.vercel.app",
];

const scopedVercelPreviewPattern = /^https:\/\/local-services-frontend-[a-z0-9-]+-samarth092006s-projects\.vercel\.app$/;

const getAllowedOrigins = () => {
    const origins = [...defaultAllowedOrigins];
    if (process.env.FRONTEND_URL) {
        process.env.FRONTEND_URL.split(",").forEach(url => {
            const cleanUrl = url.trim().replace(/\/$/, "");
            if (cleanUrl && !origins.includes(cleanUrl)) {
                origins.push(cleanUrl);
            }
        });
    }
    return origins;
};

app.use(cors({
    origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        const allowed = getAllowedOrigins();
        if (allowed.includes(origin)) {
            return callback(null, true);
        }
        if (scopedVercelPreviewPattern.test(origin)) {
            return callback(null, true);
        }
        return callback(null, false);
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "x-admin-key"]
}));

app.use(express.json({ limit: "1mb" }));

function hasMongoOperator(value) {
    if (Array.isArray(value)) {
        return value.some(hasMongoOperator);
    }
    if (value && typeof value === "object") {
        return Object.entries(value).some(([key, nested]) => (
            key.startsWith("$") || key.includes(".") || key.includes("[$") || hasMongoOperator(nested)
        ));
    }
    return false;
}

app.use((req, res, next) => {
    if (hasMongoOperator(req.body) || hasMongoOperator(req.query) || hasMongoOperator(req.params)) {
        return res.status(400).json({ message: "Invalid input payload." });
    }
    next();
});

function createRateLimiter({ windowMs, max, message }) {
    const hits = new Map();
    return (req, res, next) => {
        if (process.env.DISABLE_RATE_LIMIT === "true") {
            return next();
        }
        const now = Date.now();
        const key = `${req.ip || "unknown"}:${req.baseUrl || ""}${req.path}`;
        const timestamps = (hits.get(key) || []).filter(ts => now - ts < windowMs);
        if (timestamps.length >= max) {
            return res.status(429).json({ message });
        }
        timestamps.push(now);
        hits.set(key, timestamps);
        if (hits.size > 5000) {
            for (const [k, list] of hits.entries()) {
                if (!list.some(ts => now - ts < windowMs)) {
                    hits.delete(k);
                }
            }
        }
        next();
    };
}

const authLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 40,
    message: "Too many authentication attempts. Please try again later."
});

const adminLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 40,
    message: "Too many admin requests. Please try again later."
});

const providerCreateLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 25,
    message: "Too many provider submissions. Please try again later."
});

function isValidObjectIdString(value) {
    return typeof value === "string" && mongoose.isValidObjectId(value);
}

function signToken(user) {
    if (!process.env.JWT_SECRET) {
        const err = new Error("Authentication service is not configured.");
        err.statusCode = 503;
        throw err;
    }
    return jwt.sign(
        { userId: user._id.toString(), role: user.role },
        process.env.JWT_SECRET,
        { expiresIn: process.env.JWT_EXPIRES_IN || "7d" }
    );
}

if (process.env.MONGODB_URI && process.env.MONGODB_URI.startsWith("mongodb+srv://")) {
    dns.setServers(["8.8.8.8"]);
}

let cachedDbPromise = null;

async function connectDB() {
    if (mongoose.connection.readyState === 1) {
        return mongoose.connection;
    }
    if (!cachedDbPromise) {
        cachedDbPromise = mongoose.connect(process.env.MONGODB_URI, {
            serverSelectionTimeoutMS: 5000,
        }).then((m) => {
            console.log("MongoDB Connected Successfully!");
            return m;
        }).catch((err) => {
            console.error("MongoDB Connection Error: ", err.message);
            cachedDbPromise = null;
            throw err;
        });
    }
    return cachedDbPromise;
}

connectDB().catch(err => console.log("Initial DB connection warning:", err.message));

app.use("/api", async (req, res, next) => {
    try {
        await connectDB();
        next();
    } catch {
        return res.status(503).json({
            message: "Database is not connected"
        });
    }
});

const APP_TIMEZONE = process.env.APP_TIMEZONE || "Asia/Kolkata";

function getNowInAppTimezone() {
    const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: APP_TIMEZONE,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false
    }).formatToParts(new Date());
    const map = Object.fromEntries(parts.map(p => [p.type, p.value]));
    return {
        date: `${map.year}-${map.month}-${map.day}`,
        time: `${map.hour === "24" ? "00" : map.hour}:${map.minute}`
    };
}

function formatOffsetDate(daysAhead) {
    const now = getNowInAppTimezone();
    const [y, m, d] = now.date.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, d + daysAhead)).toISOString().slice(0, 10);
}

function isValidDateString(dateStr) {
    if (typeof dateStr !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
    const [y, m, d] = dateStr.split("-").map(Number);
    const parsed = new Date(Date.UTC(y, m - 1, d));
    return parsed.getUTCFullYear() === y && parsed.getUTCMonth() + 1 === m && parsed.getUTCDate() === d;
}

function isValidTimeString(timeStr) {
    return typeof timeStr === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(timeStr);
}

function isSlotInPast(dateStr, startTimeStr) {
    const now = getNowInAppTimezone();
    if (dateStr < now.date) return true;
    if (dateStr === now.date && startTimeStr <= now.time) return true;
    return false;
}

function validateAvailabilitySlots(slots) {
    if (!Array.isArray(slots)) return "Availability must be an array.";
    for (const slot of slots) {
        if (!slot || typeof slot !== "object") {
            return "Each availability slot must be an object.";
        }
        if (!isValidDateString(slot.date) || !isValidTimeString(slot.startTime) || !isValidTimeString(slot.endTime)) {
            return "Each availability slot must include valid date (YYYY-MM-DD) and times (HH:MM).";
        }
        if (slot.startTime >= slot.endTime) {
            return "Slot end time must be after start time.";
        }
    }
    return null;
}

function escapeRegExp(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function canViewProvider(req, provider) {
    if (!provider) return false;
    if (provider.verified === true && provider.verificationStatus === "approved") {
        return true;
    }
    const adminApiKey = process.env.ADMIN_API_KEY;
    if (adminApiKey && safeKeyEquals(req.get("x-admin-key"), adminApiKey)) {
        return true;
    }
    const authUser = getOptionalAuthUser(req);
    if (authUser && authUser.role === "provider" && provider.userId && provider.userId.toString() === authUser.userId) {
        return true;
    }
    return false;
}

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

async function attachRatingsToProviders(providers) {
    if (!providers.length) return [];
    const ratings = await Review.aggregate([
        { $match: { provider: { $in: providers.map(p => p._id) } } },
        {
            $group: {
                _id: "$provider",
                averageRating: { $avg: "$rating" },
                reviewCount: { $sum: 1 }
            }
        }
    ]);
    const ratingsByProvider = new Map(
        ratings.map(r => [r._id.toString(), r])
    );

    return providers.map(provider => {
        const stats = ratingsByProvider.get(provider._id.toString());
        return {
            ...provider.toObject(),
            averageRating: stats?.averageRating || 0,
            reviewCount: stats?.reviewCount || 0
        };
    });
}

function getOptionalAuthUser(req) {
    const authHeader = req.get("Authorization");
    if (!authHeader || !authHeader.startsWith("Bearer ")) return null;
    const token = authHeader.split(" ")[1];
    if (!token || !process.env.JWT_SECRET) return null;
    try {
        return jwt.verify(token, process.env.JWT_SECRET);
    } catch {
        return null;
    }
}

function safeKeyEquals(providedKey, expectedKey) {
    if (typeof providedKey !== "string" || typeof expectedKey !== "string" || !providedKey || !expectedKey) {
        return false;
    }
    const providedHash = crypto.createHash("sha256").update(providedKey).digest();
    const expectedHash = crypto.createHash("sha256").update(expectedKey).digest();
    return crypto.timingSafeEqual(providedHash, expectedHash);
}

function requireAdmin(req, res, next) {
    const adminApiKey = process.env.ADMIN_API_KEY;

    if (!adminApiKey) {
        return res.status(503).json({ message: "Admin API is not configured" });
    }

    if (!safeKeyEquals(req.get("x-admin-key"), adminApiKey)) {
        return res.status(401).json({ message: "Unauthorized" });
    }

    next();
}

app.get("/", async (req, res) => {
    try {
        await connectDB();
    } catch {
        // Handled below via connection readyState check
    }
    const databaseConnected = mongoose.connection.readyState === 1;

    res.status(databaseConnected ? 200 : 503).json({
        status: databaseConnected ? "ready" : "database_disconnected"
    });
});

// ==========================================
// AUTHENTICATION ROUTES
// ==========================================

app.post("/api/auth/register", authLimiter, async (req, res) => {
    try {
        const { name, email, password, role, providerDetails } = req.body;

        if (typeof name !== "string" || typeof email !== "string" || typeof password !== "string" || typeof role !== "string" || !name.trim() || !email.trim()) {
            return res.status(400).json({ message: "Name, email, password, and role are required." });
        }

        if (!["customer", "provider"].includes(role)) {
            return res.status(400).json({ message: "Role must be either 'customer' or 'provider'." });
        }

        if (password.length < 6) {
            return res.status(400).json({ message: "Password must be at least 6 characters long." });
        }

        const normalizedEmail = email.trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
            return res.status(400).json({ message: "Please provide a valid email address." });
        }

        const existingUser = await User.findOne({ email: normalizedEmail });
        if (existingUser) {
            return res.status(409).json({ message: "An account with this email already exists." });
        }

        const salt = await bcrypt.genSalt(10);
        const passwordHash = await bcrypt.hash(password, salt);

        const user = await User.create({
            name: name.trim(),
            email: normalizedEmail,
            passwordHash,
            role
        });

        let provider = null;
        if (role === "provider") {
            const details = providerDetails && typeof providerDetails === "object" ? providerDetails : req.body;
            const category = typeof details?.category === "string" && details.category.trim() ? details.category.trim() : "Other";
            const location = typeof details?.location === "string" && details.location.trim()
                ? details.location.trim()
                : (typeof details?.city === "string" && details.city.trim() ? details.city.trim() : "Bangalore");
            const hourlyRate = Math.max(0, Number(details?.hourlyRate ?? details?.pricePerHour) || 0);
            const services = Array.isArray(details?.services)
                ? details.services.map(s => String(s).trim()).filter(Boolean)
                : (typeof details?.services === "string"
                    ? details.services.split(",").map(s => s.trim()).filter(Boolean)
                    : [category]);
            const availability = Array.isArray(details?.availability) && details.availability.length > 0
                ? details.availability
                : buildDefaultAvailability();

            provider = await Provider.create({
                name: user.name,
                category,
                description: typeof details?.description === "string" ? details.description : `Professional ${category} service in ${location}.`,
                location,
                phone: typeof details?.phone === "string" ? details.phone : "",
                email: user.email,
                hourlyRate,
                services,
                verified: false,
                verificationStatus: "pending",
                userId: user._id,
                availability
            });
        }

        const token = signToken(user);

        return res.status(201).json({
            message: "Registration successful.",
            token,
            user: {
                _id: user._id,
                name: user.name,
                email: user.email,
                role: user.role
            },
            provider
        });
    } catch (error) {
        return res.status(error.statusCode || 500).json({ message: error.message || "Registration failed." });
    }
});

app.post("/api/auth/login", authLimiter, async (req, res) => {
    try {
        const { email, password } = req.body;

        if (typeof email !== "string" || typeof password !== "string" || !email.trim() || !password) {
            return res.status(400).json({ message: "Email and password are required." });
        }

        const normalizedEmail = email.trim().toLowerCase();
        const user = await User.findOne({ email: normalizedEmail });

        if (!user) {
            return res.status(401).json({ message: "Invalid email or password." });
        }

        const isMatch = await bcrypt.compare(password, user.passwordHash);
        if (!isMatch) {
            return res.status(401).json({ message: "Invalid email or password." });
        }

        const token = signToken(user);

        let provider = null;
        if (user.role === "provider") {
            provider = await findProviderForUser(user._id);
        }

        return res.json({
            message: "Login successful.",
            token,
            user: {
                _id: user._id,
                name: user.name,
                email: user.email,
                role: user.role
            },
            provider
        });
    } catch (error) {
        return res.status(error.statusCode || 500).json({ message: error.message || "Login failed." });
    }
});

app.get("/api/auth/me", requireAuth, async (req, res) => {
    try {
        const user = await User.findById(req.user.userId).select("-passwordHash");
        if (!user) {
            return res.status(404).json({ message: "User not found." });
        }

        let provider = null;
        if (user.role === "provider") {
            provider = await findProviderForUser(user._id);
        }

        return res.json({ user, provider });
    } catch (error) {
        return res.status(500).json({ message: error.message });
    }
});

// ==========================================
// PUBLIC PROVIDER ROUTES (Browse & Filter)
// ==========================================

app.get("/api/providers", async (req, res) => {
    try {
        const filters = {
            verified: true,
            verificationStatus: "approved"
        };

        if (typeof req.query.category === "string" && req.query.category.trim()) {
            filters.category = new RegExp(`^${escapeRegExp(req.query.category.trim())}$`, "i");
        }

        if (typeof req.query.location === "string" && req.query.location.trim()) {
            filters.location = new RegExp(`^${escapeRegExp(req.query.location.trim())}$`, "i");
        }

        const providers = await Provider.find(filters);
        const providersWithRatings = await attachRatingsToProviders(providers);
        return res.json(providersWithRatings);
    } catch (error) {
        return res.status(500).json({ message: error.message || "Failed to fetch providers." });
    }
});

// ==========================================
// AUTHENTICATED PROVIDER DASHBOARD PROFILE ROUTE
// ==========================================

app.get("/api/providers/me", requireAuth, requireRole("provider"), async (req, res) => {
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
});

app.put("/api/providers/me", requireAuth, requireRole("provider"), async (req, res) => {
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

        if (req.body.availability !== undefined) {
            const slotError = validateAvailabilitySlots(req.body.availability);
            if (slotError) {
                return res.status(400).json({ message: slotError });
            }
            provider.availability = req.body.availability;
        }

        const updated = await provider.save();
        const [updatedWithRating] = await attachRatingsToProviders([updated]);
        return res.json({
            message: "Provider Profile Updated Successfully",
            provider: updatedWithRating
        });
    } catch (error) {
        return res.status(500).json({ message: error.message || "Failed to update profile." });
    }
});

app.get("/api/providers/:id", async (req, res) => {
    try {
        if (!isValidObjectIdString(req.params.id)) {
            return res.status(404).json({ message: "Provider Not Found" });
        }
        const provider = await Provider.findById(req.params.id);

        if (!canViewProvider(req, provider)) {
            return res.status(404).json({
                message: "Provider Not Found"
            });
        }

        const [providerWithRating] = await attachRatingsToProviders([provider]);
        return res.json(providerWithRating);
    } catch (error) {
        return res.status(500).json({ message: error.message || "Failed to fetch provider." });
    }
});

app.post("/api/providers", providerCreateLimiter, async (req, res) => {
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
});

app.put("/api/providers/:id", requireAuth, requireRole("provider"), async (req, res) => {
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
        if (req.body.availability !== undefined) {
            const slotError = validateAvailabilitySlots(req.body.availability);
            if (slotError) {
                return res.status(400).json({ message: slotError });
            }
            updates.availability = req.body.availability;
        }

        const updated = await Provider.findByIdAndUpdate(
            req.params.id,
            updates,
            { returnDocument: "after", runValidators: true }
        );

        return res.json({
            message: "Provider Profile Updated Successfully",
            provider: updated
        });
    } catch (error) {
        return res.status(400).json({ message: error.message || "Failed to update provider profile." });
    }
});

app.delete("/api/providers/:id", requireAuth, requireRole("provider"), async (req, res) => {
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

        return res.json({
            message: "Provider Deleted Successfully",
            id: req.params.id
        });
    } catch (error) {
        return res.status(500).json({ message: error.message || "Failed to delete provider." });
    }
});

app.get("/api/providers/:id/availability", async (req, res) => {
    try {
        if (!isValidObjectIdString(req.params.id)) {
            return res.status(404).json({ message: "Provider Not Found" });
        }
        const provider = await Provider.findById(req.params.id, "availability verified verificationStatus userId");

        if (!canViewProvider(req, provider)) {
            return res.status(404).json({ message: "Provider Not Found" });
        }

        return res.json(provider.availability);
    } catch (error) {
        return res.status(500).json({ message: error.message || "Failed to fetch availability." });
    }
});

app.put("/api/providers/:id/availability", requireAuth, requireRole("provider"), async (req, res) => {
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

        const updated = await Provider.findByIdAndUpdate(
            req.params.id,
            { availability: req.body.availability },
            { returnDocument: "after", runValidators: true }
        );

        return res.json({
            message: "Availability Updated Successfully",
            availability: updated.availability
        });
    } catch (error) {
        return res.status(400).json({ message: error.message || "Failed to update availability." });
    }
});

// ==========================================
// REVIEWS ROUTES
// ==========================================

app.get("/api/providers/:id/reviews", async (req, res) => {
    try {
        const provider = await Provider.findOne(
            { _id: req.params.id, verified: true },
            "_id"
        );

        if (!provider) {
            return res.status(404).json({ message: "Provider Not Found" });
        }

        const reviews = await Review.find({ provider: provider._id }).sort({ createdAt: -1 });
        return res.json(reviews);
    } catch (error) {
        if (error.name === "CastError") {
            return res.status(404).json({ message: "Provider Not Found" });
        }
        return res.status(500).json({ message: error.message || "Failed to fetch reviews." });
    }
});

app.post("/api/providers/:id/reviews", requireAuth, requireRole("customer"), async (req, res) => {
    try {
        if (!isValidObjectIdString(req.params.id)) {
            return res.status(404).json({ message: "Provider Not Found" });
        }
        const provider = await Provider.findOne(
            { _id: req.params.id, verified: true, verificationStatus: "approved" },
            "_id"
        );

        if (!provider) {
            return res.status(404).json({ message: "Provider Not Found" });
        }

        if (!isValidObjectIdString(req.body.bookingId)) {
            return res.status(400).json({
                message: "A valid completed booking ID is required to leave a review"
            });
        }

        const rating = Number(req.body.rating);
        if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
            return res.status(400).json({ message: "Rating must be between 1 and 5." });
        }

        const booking = await Booking.findOne({
            _id: req.body.bookingId,
            provider: provider._id,
            customer: req.user.userId,
            status: "completed"
        });

        if (!booking) {
            return res.status(400).json({
                message: "A completed booking belonging to your account is required to leave a review"
            });
        }

        const existingReview = await Review.findOne({ booking: booking._id });
        if (existingReview) {
            return res.status(409).json({
                message: "You have already submitted a review for this booking."
            });
        }

        const user = await User.findById(req.user.userId);
        const review = await Review.create({
            provider: provider._id,
            booking: booking._id,
            reviewerName: req.body.reviewerName || user?.name || "Customer",
            rating,
            comment: req.body.comment || ""
        });

        return res.status(201).json({
            message: "Review Added Successfully",
            review
        });
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({ message: "You have already submitted a review for this booking." });
        }
        return res.status(400).json({ message: error.message || "Failed to submit review." });
    }
});

// ==========================================
// BOOKINGS ROUTES (PROTECTED)
// ==========================================

app.get("/api/bookings", requireAuth, async (req, res)=>{
    try {
        if (req.user.role === "customer") {
            const bookings = await Booking.find({ customer: req.user.userId })
                .populate("provider", "name category location hourlyRate phone email");
            return res.json(bookings);
        }

        if (req.user.role === "provider") {
            const provider = await findProviderForUser(req.user.userId);
            if (!provider) {
                return res.json([]);
            }
            const bookings = await Booking.find({ provider: provider._id })
                .populate("provider", "name category location");
            return res.json(bookings);
        }

        return res.status(403).json({ message: "Invalid role." });
    } catch (error) {
        return res.status(500).json({ message: error.message });
    }
});

app.post("/api/bookings", requireAuth, requireRole("customer"), async (req, res) => {
    try {
        const { providerId, date, startTime, endTime, service, notes, customerName, customerEmail } = req.body;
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

        const approvedProvider = await Provider.findOne({ _id: providerId, verified: true, verificationStatus: "approved" });

        if (!approvedProvider) {
            return res.status(404).json({ message: "Verified Provider Not Found" });
        }

        // Atomically claim the exact availability slot AND ensure no overlapping active lock exists
        const lockId = crypto.randomUUID();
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
            { returnDocument: "after" }
        );

        if (!reservedProvider) {
            const existingBooking = await Booking.findOne({
                provider: approvedProvider._id,
                date,
                status: { $in: ["pending", "confirmed"] },
                startTime: { $lt: endTime },
                endTime: { $gt: startTime }
            });
            const hasActiveLock = approvedProvider.activeSlotLocks?.some(l =>
                l.date === date && l.startTime < endTime && l.endTime > startTime
            );
            return res.status(409).json({
                message: (existingBooking || hasActiveLock) ? "This time is already booked" : "This time is not available"
            });
        }

        const releaseReservedSlot = async () => {
            await Provider.updateOne(
                { _id: approvedProvider._id, "availability.date": date, "availability.startTime": startTime, "availability.endTime": endTime },
                { $set: { "availability.$.isAvailable": true } }
            );
            await Provider.updateOne(
                { _id: approvedProvider._id },
                { $pull: { activeSlotLocks: { lockId } } }
            );
        };

        try {
            const conflictingBooking = await Booking.findOne({
                provider: approvedProvider._id,
                date,
                status: { $in: ["pending", "confirmed"] },
                startTime: { $lt: endTime },
                endTime: { $gt: startTime }
            });

            if (conflictingBooking) {
                await releaseReservedSlot();
                return res.status(409).json({ message: "This time is already booked" });
            }

            const user = await User.findById(req.user.userId);
            const booking = await Booking.create({
                provider: approvedProvider._id,
                customer: req.user.userId,
                customerName: typeof customerName === "string" && customerName.trim() ? customerName.trim() : (user?.name || "Customer"),
                customerEmail: typeof customerEmail === "string" && customerEmail.trim() ? customerEmail.trim() : (user?.email || "customer@example.com"),
                service: typeof service === "string" && service.trim() ? service.trim() : approvedProvider.category,
                date,
                startTime,
                endTime,
                notes: typeof notes === "string" ? notes : "",
                status: "pending"
            });

            // Provider notification
            let recipientUserId = approvedProvider.userId;
            if (!recipientUserId && approvedProvider.email) {
                const matchedUser = await User.findOne({ email: approvedProvider.email });
                if (matchedUser) {
                    recipientUserId = matchedUser._id;
                    approvedProvider.userId = matchedUser._id;
                    await approvedProvider.save();
                }
            }

            if (recipientUserId) {
                try {
                    await Notification.create({
                        recipientUserId,
                        providerId: approvedProvider._id,
                        bookingId: booking._id,
                        type: "NEW_BOOKING",
                        title: "New Booking Received",
                        message: `${booking.customerName} booked ${booking.service} for ${booking.date} from ${booking.startTime} to ${booking.endTime}.`,
                        metadata: {
                            customerName: booking.customerName,
                            service: booking.service,
                            date: booking.date,
                            startTime: booking.startTime,
                            endTime: booking.endTime,
                            bookingStatus: booking.status,
                            notes: booking.notes || ""
                        },
                        isRead: false
                    });
                } catch (notifErr) {
                    console.error("Failed to create provider notification:", notifErr.message);
                }
            }

            return res.status(201).json({
                message: "Booking Created Successfully. The provider has been notified.",
                booking
            });
        } catch (error) {
            await releaseReservedSlot();
            if (error.code === 11000) {
                return res.status(409).json({ message: "This time is already booked" });
            }
            throw error;
        }
    } catch (error) {
        return res.status(400).json({ message: error.message || "Failed to create booking." });
    }
});

const VALID_BOOKING_TRANSITIONS = {
    pending: ["confirmed", "cancelled"],
    confirmed: ["completed", "cancelled"],
    completed: [],
    cancelled: []
};

app.put("/api/bookings/:id/status", requireAuth, async (req, res) => {
    try {
        if (!isValidObjectIdString(req.params.id)) {
            return res.status(404).json({ message: "Booking Not Found" });
        }
        const allowedStatuses = ["confirmed", "completed", "cancelled"];

        if (!allowedStatuses.includes(req.body.status)) {
            return res.status(400).json({ message: "Invalid booking status" });
        }

        const booking = await Booking.findById(req.params.id);

        if (!booking) {
            return res.status(404).json({ message: "Booking Not Found" });
        }

        if (booking.status === "cancelled" || booking.status === "completed") {
            return res.status(400).json({ message: `${booking.status[0].toUpperCase()}${booking.status.slice(1)} bookings cannot be changed` });
        }

        if (!VALID_BOOKING_TRANSITIONS[booking.status]?.includes(req.body.status)) {
            return res.status(400).json({ message: `Cannot change booking status from ${booking.status} to ${req.body.status}.` });
        }

        if (req.user.role === "customer") {
            if (!booking.customer || booking.customer.toString() !== req.user.userId) {
                return res.status(403).json({ message: "Forbidden. You can only cancel your own bookings." });
            }
            if (req.body.status !== "cancelled") {
                return res.status(403).json({ message: "Customers are only permitted to cancel bookings." });
            }
        } else if (req.user.role === "provider") {
            const provider = await findProviderForUser(req.user.userId);
            if (!provider || booking.provider.toString() !== provider._id.toString()) {
                return res.status(403).json({ message: "Forbidden. You can only manage bookings for your own provider profile." });
            }
        }

        booking.status = req.body.status;
        await booking.save();

        if (booking.status === "cancelled") {
            await Provider.updateOne(
                { _id: booking.provider, "availability.date": booking.date, "availability.startTime": booking.startTime, "availability.endTime": booking.endTime },
                { $set: { "availability.$.isAvailable": true } }
            );
        }

        if (booking.status === "cancelled" || booking.status === "completed") {
            await Provider.updateOne(
                { _id: booking.provider },
                { $pull: { activeSlotLocks: { date: booking.date, startTime: booking.startTime, endTime: booking.endTime } } }
            );
        }

        await Notification.updateMany(
            { bookingId: booking._id },
            { $set: { "metadata.bookingStatus": booking.status } }
        );

        return res.json({ message: "Booking Status Updated Successfully", booking });
    } catch (error) {
        return res.status(500).json({ message: error.message || "Failed to update booking status." });
    }
});

app.put("/api/bookings/:id", requireAuth, async (req, res) => {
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

        if (booking.status === "cancelled" || booking.status === "completed") {
            return res.status(400).json({ message: `Cannot update a ${booking.status} booking.` });
        }

        const { date, startTime, endTime, notes, customerName } = req.body;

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

        if (isSlotChanged) {
            targetDate = typeof date === "string" && date ? date : oldDate;
            targetStartTime = typeof startTime === "string" && startTime ? startTime : oldStartTime;
            targetEndTime = typeof endTime === "string" && endTime ? endTime : oldEndTime;

            if (!isValidDateString(targetDate) || !isValidTimeString(targetStartTime) || !isValidTimeString(targetEndTime)) {
                return res.status(400).json({ message: "Valid date (YYYY-MM-DD) and times (HH:MM) are required." });
            }
            if (targetStartTime >= targetEndTime) {
                return res.status(400).json({ message: "End time must be after start time." });
            }
            if (isSlotInPast(targetDate, targetStartTime)) {
                return res.status(400).json({ message: "Cannot reschedule a booking to a date or time in the past." });
            }

            const provider = await Provider.findById(booking.provider);
            const matchedNewSlot = provider?.availability?.find(s =>
                s.date === targetDate && s.startTime === targetStartTime && s.endTime === targetEndTime
            );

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

            if (matchedNewSlot) {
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
                    return res.status(409).json({ message: "This appointment slot is not available." });
                }
                reservedNewProviderSlot = true;
            } else {
                const locked = await Provider.findOneAndUpdate(
                    { _id: booking.provider, activeSlotLocks: overlapGuard },
                    { $push: { activeSlotLocks: { lockId: newLockId, date: targetDate, startTime: targetStartTime, endTime: targetEndTime } } },
                    { returnDocument: "after" }
                );
                if (!locked) {
                    return res.status(409).json({ message: "This appointment slot is already booked." });
                }
            }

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
                return res.status(409).json({ message: "This appointment slot is already booked." });
            }

            booking.date = targetDate;
            booking.startTime = targetStartTime;
            booking.endTime = targetEndTime;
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
                return res.status(409).json({ message: "This appointment slot is already booked." });
            }
            throw saveError;
        }

        if (isSlotChanged) {
            await Provider.updateOne(
                { _id: booking.provider, "availability.date": oldDate, "availability.startTime": oldStartTime, "availability.endTime": oldEndTime },
                { $set: { "availability.$.isAvailable": true } }
            );
            await Provider.updateOne(
                { _id: booking.provider },
                { $pull: { activeSlotLocks: { date: oldDate, startTime: oldStartTime, endTime: oldEndTime } } }
            );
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

        const populatedBooking = await Booking.findById(booking._id).populate("provider", "name category location");

        res.json({
            message: "Booking Updated Successfully",
            booking: populatedBooking || booking
        });
    } catch (error) {
        res.status(500).json({ message: error.message || "Failed to update booking" });
    }
});

app.delete("/api/bookings/:id", requireAuth, async (req, res) => {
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

        // Free up the provider availability slot if not completed
        if (booking.status !== "completed") {
            await Provider.updateOne(
                { _id: booking.provider, "availability.date": booking.date, "availability.startTime": booking.startTime, "availability.endTime": booking.endTime },
                { $set: { "availability.$.isAvailable": true } }
            );
            await Provider.updateOne(
                { _id: booking.provider },
                { $pull: { activeSlotLocks: { date: booking.date, startTime: booking.startTime, endTime: booking.endTime } } }
            );
            await Notification.updateMany(
                { bookingId: booking._id },
                { $set: { "metadata.bookingStatus": "cancelled" } }
            );
        }

        await Booking.findByIdAndDelete(req.params.id);
        res.json({ message: "Booking deleted successfully" });
    } catch (error) {
        res.status(500).json({ message: error.message || "Failed to delete booking" });
    }
});


// ==========================================
// NOTIFICATIONS ROUTES (PROTECTED - PROVIDER ONLY)
// ==========================================

app.get("/api/notifications", requireAuth, requireRole("provider"), async (req, res) => {
    try {
        const notifications = await Notification.find({
            recipientUserId: req.user.userId
        }).sort({ createdAt: -1 });

        return res.json(notifications);
    } catch (error) {
        return res.status(500).json({ message: error.message || "Failed to fetch notifications." });
    }
});

app.get("/api/notifications/unread-count", requireAuth, requireRole("provider"), async (req, res) => {
    try {
        const count = await Notification.countDocuments({
            recipientUserId: req.user.userId,
            isRead: false
        });
        return res.json({ unreadCount: count });
    } catch (error) {
        return res.status(500).json({ message: error.message || "Failed to get unread notification count." });
    }
});

const handleMarkNotificationRead = async (req, res) => {
    try {
        if (!isValidObjectIdString(req.params.id)) {
            return res.status(404).json({ message: "Notification not found." });
        }
        const notification = await Notification.findById(req.params.id);
        if (!notification) {
            return res.status(404).json({ message: "Notification not found." });
        }

        if (notification.recipientUserId.toString() !== req.user.userId) {
            return res.status(403).json({ message: "Forbidden. You cannot modify notifications belonging to another provider." });
        }

        notification.isRead = true;
        await notification.save();

        return res.json({
            message: "Notification marked as read.",
            notification
        });
    } catch (error) {
        return res.status(500).json({ message: error.message || "Failed to mark notification as read." });
    }
};

app.patch("/api/notifications/:id/read", requireAuth, requireRole("provider"), handleMarkNotificationRead);
app.put("/api/notifications/:id/read", requireAuth, requireRole("provider"), handleMarkNotificationRead);

const handleMarkAllNotificationsRead = async (req, res) => {
    try {
        await Notification.updateMany(
            { recipientUserId: req.user.userId, isRead: false },
            { $set: { isRead: true } }
        );
        return res.json({ message: "All notifications marked as read." });
    } catch (error) {
        return res.status(500).json({ message: error.message || "Failed to mark all notifications as read." });
    }
};

app.patch("/api/notifications/read-all", requireAuth, requireRole("provider"), handleMarkAllNotificationsRead);
app.put("/api/notifications/read-all", requireAuth, requireRole("provider"), handleMarkAllNotificationsRead);

app.delete("/api/notifications/:id", requireAuth, requireRole("provider"), async (req, res) => {
    try {
        if (!isValidObjectIdString(req.params.id)) {
            return res.status(404).json({ message: "Notification not found." });
        }
        const notification = await Notification.findById(req.params.id);
        if (!notification) {
            return res.status(404).json({ message: "Notification not found." });
        }

        if (notification.recipientUserId.toString() !== req.user.userId) {
            return res.status(403).json({ message: "Forbidden. You cannot delete notifications belonging to another provider." });
        }

        await Notification.findByIdAndDelete(req.params.id);
        return res.json({ message: "Notification deleted successfully." });
    } catch (error) {
        return res.status(500).json({ message: error.message || "Failed to delete notification." });
    }
});

// ==========================================
// ADMIN VERIFICATION ROUTES
// ==========================================

app.post("/api/admin/verify", adminLimiter, requireAdmin, (req, res) => {
    res.json({ success: true, message: "Admin authenticated successfully." });
});

app.get("/api/admin/providers", adminLimiter, requireAdmin, async (req, res) => {
    try {
        const status = req.query.status;
        const query = {};
        if (typeof status === "string" && status !== "all") {
            if (!["pending", "approved", "rejected"].includes(status)) {
                return res.status(400).json({ message: "Invalid verification status filter." });
            }
            query.verificationStatus = status;
        }
        const providers = await Provider.find(query).sort({ createdAt: -1 });
        res.json(providers);
    } catch (error) {
        res.status(500).json({ message: error.message || "Failed to fetch providers." });
    }
});

const handleAdminVerification = async (req, res) => {
    try {
        if (!isValidObjectIdString(req.params.id)) {
            return res.status(404).json({ message: "Provider Not Found" });
        }
        const { status } = req.body;

        if (!["approved", "rejected"].includes(status)) {
            return res.status(400).json({ message: "Status must be approved or rejected" });
        }

        const provider = await Provider.findByIdAndUpdate(
            req.params.id,
            { verificationStatus: status, verified: status === "approved" },
            { returnDocument: 'after', runValidators: true }
        );

        if (!provider) {
            return res.status(404).json({ message: "Provider Not Found" });
        }

        res.json({ message: `Provider verification updated to ${status}.`, provider });
    } catch (error) {
        res.status(500).json({ message: error.message || "Failed to update provider status." });
    }
};

app.put("/api/admin/providers/:id/verification", adminLimiter, requireAdmin, handleAdminVerification);
app.patch("/api/admin/providers/:id/verification", adminLimiter, requireAdmin, handleAdminVerification);

app.patch("/api/admin/providers/:id/approve", adminLimiter, requireAdmin, async (req, res) => {
    req.body = { status: "approved" };
    return handleAdminVerification(req, res);
});

app.patch("/api/admin/providers/:id/reject", adminLimiter, requireAdmin, async (req, res) => {
    req.body = { status: "rejected" };
    return handleAdminVerification(req, res);
});

if (!process.env.VERCEL && require.main === module) {
    const PORT = process.env.PORT || 5000;
    app.listen(PORT, () => {
        console.log(`Server is running on port ${PORT}`);
    });
}

module.exports = app;