const crypto = require("crypto");
const { getRedisClient } = require("../config/redis");

const LIST_VERSION_KEY = "lsm:providers:list:version";

function hashKey(raw) {
    return crypto.createHash("sha256").update(String(raw)).digest("hex").slice(0, 20);
}

async function getProvidersListVersion() {
    const redis = getRedisClient();
    if (!redis) return "0";
    try {
        const ver = await redis.get(LIST_VERSION_KEY);
        return ver ? String(ver) : "1";
    } catch {
        return "0";
    }
}

async function cacheGet(key) {
    const redis = getRedisClient();
    if (!redis) return { hit: false, value: null };
    try {
        const value = await redis.get(key);
        if (value !== null && value !== undefined) {
            return { hit: true, value };
        }
        return { hit: false, value: null };
    } catch {
        return { hit: false, value: null };
    }
}

async function cacheSet(key, value, ttlSeconds = 60) {
    const redis = getRedisClient();
    if (!redis) return false;
    try {
        await redis.set(key, value, { ex: ttlSeconds });
        return true;
    } catch {
        return false;
    }
}

async function invalidateProviderCaches(providerId = null) {
    const redis = getRedisClient();
    if (!redis) return;
    try {
        const ops = [redis.incr(LIST_VERSION_KEY)];
        if (providerId) {
            const idStr = String(providerId);
            ops.push(redis.del(`lsm:providers:detail:${idStr}`));
            ops.push(redis.del(`lsm:providers:reviews:${idStr}`));
        }
        await Promise.all(ops);
    } catch {
        // Fail open silently if Redis is unreachable
    }
}

async function invalidateCategoryCache() {
    const redis = getRedisClient();
    if (!redis) return;
    try {
        await redis.del("lsm:categories:public");
    } catch {
        // Fail open silently
    }
}

function setPublicCacheHeaders(req, res, { sMaxAge = 60, staleWhileRevalidate = 300, cacheStatus = "MISS" } = {}) {
    res.set("X-Cache", cacheStatus);
    if (req.headers.authorization || req.get("x-admin-key")) {
        res.set("Cache-Control", "private, no-store");
        return;
    }
    res.set("Cache-Control", `public, s-maxage=${sMaxAge}, stale-while-revalidate=${staleWhileRevalidate}`);
}

module.exports = {
    hashKey,
    getProvidersListVersion,
    cacheGet,
    cacheSet,
    invalidateProviderCaches,
    invalidateCategoryCache,
    setPublicCacheHeaders
};
