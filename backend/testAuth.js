const dns = require("dns");
const path = require("path");
const mongoose = require("mongoose");
const dotenv = require("dotenv");

const testDbUri = process.env.TEST_MONGODB_URI || "mongodb://127.0.0.1:27017/localservices_test";
if (!process.env.ALLOW_ATLAS_TESTS && process.env.MONGODB_URI && process.env.MONGODB_URI.startsWith("mongodb+srv://")) {
    throw new Error("Refusing to run testAuth against an Atlas mongodb+srv URI. Use TEST_MONGODB_URI or local MongoDB.");
}
process.env.MONGODB_URI = testDbUri;
dotenv.config({ path: path.join(__dirname, ".env") });
if (process.env.MONGODB_URI && process.env.MONGODB_URI.startsWith("mongodb+srv://")) {
    dns.setServers(["8.8.8.8"]);
}

const User = require("./models/User");
const Provider = require("./models/Provider");

const API_BASE = process.env.TEST_API_BASE || "http://localhost:5000";

async function requestJson(method, pathUrl, body, token) {
    const headers = {};
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (token) headers["Authorization"] = `Bearer ${token}`;
    const res = await fetch(`${API_BASE}${pathUrl}`, {
        method,
        headers,
        ...(body !== undefined ? { body: JSON.stringify(body) } : {})
    });
    const data = await res.json().catch(() => ({}));
    return { status: res.status, data };
}

const post = (pathUrl, body, token) => requestJson("POST", pathUrl, body, token);
const get = (pathUrl, token) => requestJson("GET", pathUrl, undefined, token);
const put = (pathUrl, body, token) => requestJson("PUT", pathUrl, body, token);
const del = (pathUrl, token) => requestJson("DELETE", pathUrl, undefined, token);

function check(name, condition, extra = "") {
    if (!condition) {
        console.error(`${name}: FAIL ${extra}`.trim());
        throw new Error(`Assertion failed: ${name}`);
    }
    console.log(`${name}: PASS ${extra}`.trim());
}

async function testAuth() {
    console.log("=== RUNNING AUTOMATED BACKEND AUTH & CRUD TESTS ===");
    await mongoose.connect(process.env.MONGODB_URI);

    // Clean up test accounts if existing
    const testCustomerEmail = "testcustomer@example.com";
    const testProviderEmail = "testprovider@example.com";
    await User.deleteMany({ email: { $in: [testCustomerEmail, testProviderEmail] } });
    await Provider.deleteMany({ email: testProviderEmail });

    try {
        // 1. Customer Register
        const custReg = await post("/api/auth/register", {
            name: "Test Customer",
            email: testCustomerEmail,
            password: "TestCustomer123!",
            role: "customer"
        });
        check("Customer Register", custReg.status === 201 && !custReg.data.user?.passwordHash, custReg.status);

        // 2. Customer Login
        const custLog = await post("/api/auth/login", {
            email: testCustomerEmail,
            password: "TestCustomer123!"
        });
        check("Customer Login", custLog.status === 200 && Boolean(custLog.data.token) && !custLog.data.user?.passwordHash);
        const customerToken = custLog.data.token;

        // 3. Provider Register
        const provReg = await post("/api/auth/register", {
            name: "Test Provider",
            email: testProviderEmail,
            password: "TestProvider123!",
            role: "provider",
            providerDetails: {
                category: "Electrician",
                location: "Bangalore",
                hourlyRate: 350,
                services: ["Wiring", "Repairs"]
            }
        });
        check("Provider Register", provReg.status === 201 && provReg.data.provider?.verificationStatus === "pending");

        // 4. Provider Login
        const provLog = await post("/api/auth/login", {
            email: testProviderEmail,
            password: "TestProvider123!"
        });
        check("Provider Login", provLog.status === 200 && Boolean(provLog.data.token));
        const providerToken = provLog.data.token;

        // 5. JWT Validation
        const noToken = await get("/api/bookings");
        check("Missing token rejected", noToken.status === 401);

        const badToken = await get("/api/bookings", "invalid-token-xyz");
        check("Invalid token rejected", badToken.status === 401);

        const validCust = await get("/api/auth/me", customerToken);
        check("Valid token accepted", validCust.status === 200 && validCust.data.user?.email === testCustomerEmail && !validCust.data.user?.passwordHash);

        // 6. Role Protection
        const custOnProvRoute = await get("/api/providers/me", customerToken);
        check("Customer accessing provider-only API rejected", custOnProvRoute.status === 403);

        const provOnCustRoute = await post("/api/bookings", {
            providerId: "6aba2b36d946b81e84ef479a",
            date: "2027-10-25",
            startTime: "10:00",
            endTime: "11:00"
        }, providerToken);
        check("Provider accessing customer-only API rejected", provOnCustRoute.status === 403);

        // 7. Public Find Services without login
        const pubProviders = await get("/api/providers");
        check("Find Services without login", pubProviders.status === 200 && Array.isArray(pubProviders.data));
        console.log("Total approved providers accessible publicly:", pubProviders.data.length);

        // 8. Regression: NoSQL injection rejected on login (400, not 500)
        const injLogin = await post("/api/auth/login", {
            email: { $gt: "" },
            password: "anything"
        });
        check("NoSQL injection on login rejected cleanly", injLogin.status === 400);

        // 9. Regression: IDOR protection against modifying/deleting unowned seeded provider
        if (pubProviders.data.length > 0) {
            const targetSeededId = pubProviders.data[0]._id;
            const idorUpdate = await put(`/api/providers/${targetSeededId}`, { hourlyRate: 9999 }, providerToken);
            check("Provider cannot modify unowned provider (IDOR)", idorUpdate.status === 403);

            const idorDelete = await del(`/api/providers/${targetSeededId}`, providerToken);
            check("Provider cannot delete unowned provider (IDOR)", idorDelete.status === 403);
        }

        // 10. Regression: Invalid ObjectId returns 404 (not 500 CastError)
        const badProvId = await get("/api/providers/not-a-valid-object-id");
        check("Invalid provider ObjectId handled cleanly", badProvId.status === 404);
    } finally {
        // Clean up test records
        await User.deleteMany({ email: { $in: [testCustomerEmail, testProviderEmail] } });
        await Provider.deleteMany({ email: testProviderEmail });
        await mongoose.disconnect();
    }

    console.log("=== BACKEND AUTH TESTS COMPLETE ===");
    process.exit(0);
}

testAuth().catch(err => {
    console.error("Test failed:", err);
    process.exit(1);
});
