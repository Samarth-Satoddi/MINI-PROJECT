let vercelWaitUntil = null;
try {
    ({ waitUntil: vercelWaitUntil } = require("@vercel/functions"));
} catch {
    vercelWaitUntil = null;
}

/**
 * Offloads non-critical side effects (notifications, audit logs) on Vercel serverless
 * via `waitUntil`, while executing inline in local dev/tests for deterministic assertions.
 */
async function runInBackground(promiseOrFn) {
    const promise = typeof promiseOrFn === "function" ? promiseOrFn() : promiseOrFn;
    if (!promise || typeof promise.then !== "function") return null;

    if (process.env.VERCEL && typeof vercelWaitUntil === "function") {
        try {
            vercelWaitUntil(
                promise.catch((err) => {
                    console.error("Background task warning:", err?.message || err);
                })
            );
            return null;
        } catch {
            // Fall through to inline execution if waitUntil is unavailable outside request context
        }
    }

    return promise;
}

module.exports = {
    runInBackground
};
