const cors = require("cors");
const {
    DEFAULT_ALLOWED_ORIGINS,
    SCOPED_VERCEL_PREVIEW_PATTERN
} = require("../config/constants");
const { hasMongoOperator } = require("../utils/validation");

function getAllowedOrigins() {
    const origins = [...DEFAULT_ALLOWED_ORIGINS];
    if (process.env.FRONTEND_URL) {
        process.env.FRONTEND_URL.split(",").forEach(url => {
            const cleanUrl = url.trim().replace(/\/$/, "");
            if (cleanUrl && !origins.includes(cleanUrl)) {
                origins.push(cleanUrl);
            }
        });
    }
    return origins;
}

const corsMiddleware = cors({
    origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        const allowed = getAllowedOrigins();
        if (allowed.includes(origin)) {
            return callback(null, true);
        }
        if (SCOPED_VERCEL_PREVIEW_PATTERN.test(origin)) {
            return callback(null, true);
        }
        return callback(null, false);
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "x-admin-key", "x-idempotency-key"],
    exposedHeaders: ["X-Total-Count"]
});

function sanitizeInputs(req, res, next) {
    if (hasMongoOperator(req.body) || hasMongoOperator(req.query) || hasMongoOperator(req.params)) {
        return res.status(400).json({ message: "Invalid input payload." });
    }
    next();
}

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
    max: 60,
    message: "Too many admin requests. Please try again later."
});

const providerCreateLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 25,
    message: "Too many provider submissions. Please try again later."
});

const bookingLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 60,
    message: "Too many booking requests. Please wait a moment."
});

module.exports = {
    corsMiddleware,
    sanitizeInputs,
    createRateLimiter,
    authLimiter,
    adminLimiter,
    providerCreateLimiter,
    bookingLimiter
};
