const cors = require("cors");
const { Ratelimit } = require("@upstash/ratelimit");
const {
    DEFAULT_ALLOWED_ORIGINS,
    SCOPED_VERCEL_PREVIEW_PATTERN
} = require("../config/constants");
const { getRedisClient } = require("../config/redis");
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
    exposedHeaders: ["X-Total-Count", "X-Cache"]
});

function sanitizeInputs(req, res, next) {
    if (hasMongoOperator(req.body) || hasMongoOperator(req.query) || hasMongoOperator(req.params)) {
        return res.status(400).json({ message: "Invalid input payload." });
    }
    next();
}

function createRateLimiter({ windowMs, max, message, prefix = "lsm_rl" }) {
    const hits = new Map();
    const windowStr = `${Math.max(1, Math.round(windowMs / 1000))} s`;
    let upstashLimiter = null;

    const getUpstashLimiter = () => {
        if (upstashLimiter) return upstashLimiter;
        const redis = getRedisClient();
        if (!redis) return null;
        try {
            upstashLimiter = new Ratelimit({
                redis,
                limiter: Ratelimit.slidingWindow(max, windowStr),
                prefix,
                analytics: false
            });
            return upstashLimiter;
        } catch {
            return null;
        }
    };

    return async (req, res, next) => {
        if (process.env.DISABLE_RATE_LIMIT === "true") {
            return next();
        }
        const key = `${req.ip || "unknown"}:${req.baseUrl || ""}${req.path}`;
        const limiter = getUpstashLimiter();
        if (limiter) {
            try {
                const { success, limit, remaining, reset } = await limiter.limit(key);
                res.set("X-RateLimit-Limit", String(limit));
                res.set("X-RateLimit-Remaining", String(remaining));
                res.set("X-RateLimit-Reset", String(reset));
                if (!success) {
                    return res.status(429).json({ message });
                }
                return next();
            } catch {
                // Fail open to in-memory limiter if Upstash Redis is temporarily unavailable
            }
        }

        const now = Date.now();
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
        return next();
    };
}

const authLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 40,
    prefix: "lsm_rl_auth",
    message: "Too many authentication attempts. Please try again later."
});

const adminLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 60,
    prefix: "lsm_rl_admin",
    message: "Too many admin requests. Please try again later."
});

const providerCreateLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 25,
    prefix: "lsm_rl_prov",
    message: "Too many provider submissions. Please try again later."
});

const bookingLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 60,
    prefix: "lsm_rl_booking",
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
