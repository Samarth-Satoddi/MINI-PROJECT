const { Redis } = require("@upstash/redis");

let cachedRedisClient = null;
let initialized = false;

function getRedisConfig() {
    const url = (process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || "").trim();
    const token = (process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || "").trim();
    if (!url || !token) return null;
    return { url, token };
}

function getRedisClient() {
    if (initialized && cachedRedisClient) {
        return cachedRedisClient;
    }

    const cfg = getRedisConfig();
    if (!cfg) {
        return null;
    }

    try {
        cachedRedisClient = new Redis({
            url: cfg.url,
            token: cfg.token,
            retry: { retries: 0 },
            // Fail open fast (< 450ms) so unreachable Redis never stalls API responses
            signal: () => AbortSignal.timeout(450)
        });
        initialized = true;
        return cachedRedisClient;
    } catch (err) {
        console.warn("Upstash Redis init warning (failing open):", err.message);
        cachedRedisClient = null;
        return null;
    }
}

function resetRedisClientForTests() {
    cachedRedisClient = null;
    initialized = false;
}

module.exports = {
    getRedisConfig,
    getRedisClient,
    resetRedisClientForTests
};
