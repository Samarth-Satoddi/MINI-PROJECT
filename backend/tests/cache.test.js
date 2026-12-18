const assert = require("node:assert/strict");
const http = require("node:http");
const path = require("node:path");
const mongoose = require("mongoose");

const testDbUri = process.env.TEST_MONGODB_URI || "mongodb://127.0.0.1:27017/localservices_test";
if (!process.env.ALLOW_ATLAS_TESTS && process.env.MONGODB_URI && process.env.MONGODB_URI.startsWith("mongodb+srv://")) {
    throw new Error("Refusing to run cache test against Atlas.");
}
process.env.MONGODB_URI = testDbUri;
require("dotenv").config({ path: path.join(__dirname, "../.env") });

/**
 * Lightweight local Upstash REST protocol mock so @upstash/redis executes real HTTP calls
 * and verifies HIT -> write invalidation -> MISS -> fresh data end-to-end.
 */
function startUpstashRestMock(port = 5088) {
    const kv = new Map();
    const handleCmd = (cmdArr) => {
        if (!Array.isArray(cmdArr) || cmdArr.length === 0) return null;
        const cmd = String(cmdArr[0]).toUpperCase();
        if (cmd === "GET") {
            return kv.has(cmdArr[1]) ? kv.get(cmdArr[1]) : null;
        }
        if (cmd === "SET") {
            kv.set(cmdArr[1], cmdArr[2]);
            return "OK";
        }
        if (cmd === "DEL") {
            let deleted = 0;
            for (let i = 1; i < cmdArr.length; i++) {
                if (kv.delete(cmdArr[i])) deleted += 1;
            }
            return deleted;
        }
        if (cmd === "INCR") {
            const next = (Number(kv.get(cmdArr[1])) || 0) + 1;
            kv.set(cmdArr[1], String(next));
            return next;
        }
        return "OK";
    };

    const server = http.createServer((req, res) => {
        let body = "";
        req.on("data", (c) => { body += c; });
        req.on("end", () => {
            res.setHeader("Content-Type", "application/json");
            try {
                const parsed = body ? JSON.parse(body) : [];
                if (req.url === "/pipeline" && Array.isArray(parsed)) {
                    res.end(JSON.stringify(parsed.map((item) => ({ result: handleCmd(item) }))));
                    return;
                }
                res.end(JSON.stringify({ result: handleCmd(parsed) }));
            } catch {
                res.statusCode = 400;
                res.end(JSON.stringify({ error: "Invalid mock command" }));
            }
        });
    });

    return new Promise((resolve) => server.listen(port, "127.0.0.1", () => resolve(server)));
}

async function runCacheTests() {
    const mockRedis = await startUpstashRestMock(5088);
    process.env.UPSTASH_REDIS_REST_URL = "http://127.0.0.1:5088";
    process.env.UPSTASH_REDIS_REST_TOKEN = "mock-test-token";

    const { resetRedisClientForTests } = require("../config/redis");
    resetRedisClientForTests();
    const app = require("../app");
    const User = require("../models/User");
    const Provider = require("../models/Provider");
    const ADMIN_KEY = process.env.ADMIN_API_KEY || "admin123";

    await mongoose.connect(process.env.MONGODB_URI);
    const apiServer = app.listen(5077);
    await new Promise((r) => setTimeout(r, 300));

    const suffix = Date.now();
    const email = `cache_prov_${suffix}@example.com`;
    let providerId = null;
    let userId = null;

    try {
        // Register & approve a temporary provider
        const regRes = await fetch("http://127.0.0.1:5077/api/auth/register", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                name: `Cache Test Pro ${suffix}`,
                email,
                password: "Password123!",
                role: "provider",
                providerDetails: { category: "Electrician", location: "Bangalore", hourlyRate: 450 }
            })
        });
        const regData = await regRes.json();
        assert.equal(regRes.status, 201);
        providerId = regData.provider._id;
        userId = regData.user._id;
        const provToken = regData.token;

        await fetch(`http://127.0.0.1:5077/api/admin/providers/${providerId}/verification`, {
            method: "PUT",
            headers: { "Content-Type": "application/json", "x-admin-key": ADMIN_KEY },
            body: JSON.stringify({ status: "approved" })
        });

        // 1. First list request -> MISS + public CDN Cache-Control
        const r1 = await fetch(`http://127.0.0.1:5077/api/providers?search=${encodeURIComponent(`Cache Test Pro ${suffix}`)}`);
        assert.equal(r1.status, 200);
        assert.equal(r1.headers.get("x-cache"), "MISS");
        assert.ok(r1.headers.get("cache-control").includes("s-maxage=60"));

        // 2. Second list request -> HIT
        const r2 = await fetch(`http://127.0.0.1:5077/api/providers?search=${encodeURIComponent(`Cache Test Pro ${suffix}`)}`);
        assert.equal(r2.status, 200);
        assert.equal(r2.headers.get("x-cache"), "HIT");

        // 3. Detail MISS then HIT
        const d1 = await fetch(`http://127.0.0.1:5077/api/providers/${providerId}`);
        assert.equal(d1.headers.get("x-cache"), "MISS");
        const d2 = await fetch(`http://127.0.0.1:5077/api/providers/${providerId}`);
        assert.equal(d2.headers.get("x-cache"), "HIT");

        // 4. Availability NEVER cached
        const av = await fetch(`http://127.0.0.1:5077/api/providers/${providerId}/availability`);
        assert.equal(av.headers.get("cache-control"), "private, no-store");
        assert.equal(av.headers.get("x-cache"), null);

        // 5. Write invalidates cache -> next detail & list request are MISS with updated rate!
        const upd = await fetch("http://127.0.0.1:5077/api/providers/me", {
            method: "PUT",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${provToken}` },
            body: JSON.stringify({ hourlyRate: 625 })
        });
        assert.equal(upd.status, 200);

        const dAfter = await fetch(`http://127.0.0.1:5077/api/providers/${providerId}`);
        assert.equal(dAfter.headers.get("x-cache"), "MISS");
        const dAfterJson = await dAfter.json();
        assert.equal(dAfterJson.hourlyRate, 625);

        const rAfter = await fetch(`http://127.0.0.1:5077/api/providers?search=${encodeURIComponent(`Cache Test Pro ${suffix}`)}`);
        assert.equal(rAfter.headers.get("x-cache"), "MISS");
        const rAfterJson = await rAfter.json();
        assert.equal(rAfterJson[0].hourlyRate, 625);

        console.log("REDIS_CACHE_HIT_MISS_AND_INVALIDATION_PASSED=true");
    } finally {
        if (providerId) await Provider.findByIdAndDelete(providerId);
        if (userId) await User.findByIdAndDelete(userId);
        apiServer.close();
        mockRedis.close();
        await mongoose.disconnect();
    }
}

runCacheTests().catch((err) => {
    console.error("CACHE TEST FAILED:", err);
    process.exit(1);
});
