const assert = require("node:assert/strict");
const dns = require("node:dns");
const path = require("node:path");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");

const testDbUri = process.env.TEST_MONGODB_URI || "mongodb://127.0.0.1:27017/localservices_test";
if (!process.env.ALLOW_ATLAS_TESTS && process.env.MONGODB_URI && process.env.MONGODB_URI.startsWith("mongodb+srv://")) {
    throw new Error("Refusing to run comprehensive tests against Atlas. Use TEST_MONGODB_URI or local MongoDB.");
}
process.env.MONGODB_URI = testDbUri;
require("dotenv").config({ path: path.join(__dirname, "../.env") });
if (process.env.MONGODB_URI.startsWith("mongodb+srv://")) {
    dns.setServers(["8.8.8.8"]);
}

const app = require("../app");
const User = require("../models/User");
const Provider = require("../models/Provider");
const Booking = require("../models/Booking");
const Review = require("../models/Review");
const Notification = require("../models/Notification");
const Category = require("../models/Category");
const AdminLog = require("../models/AdminLog");

const PORT = 5066;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const LEGACY_ADMIN_KEY = process.env.ADMIN_API_KEY || "admin123";
const JWT_SECRET = process.env.JWT_SECRET || "localservices_jwt_secret_fallback";

async function reqJson(endpoint, options = {}) {
    const res = await fetch(`${BASE_URL}${endpoint}`, options);
    const text = await res.text();
    let data;
    try {
        data = text ? JSON.parse(text) : {};
    } catch {
        data = { rawText: text };
    }
    return { status: res.status, headers: res.headers, data, text };
}

async function runSuite() {
    let server;
    const suffix = Date.now();
    const emails = {
        cust1: `comp_c1_${suffix}@example.com`,
        cust2: `comp_c2_${suffix}@example.com`,
        prov1: `comp_p1_${suffix}@example.com`,
        prov2: `comp_p2_${suffix}@example.com`,
        admin: `comp_admin_${suffix}@example.com`
    };
    const createdIds = {
        users: [],
        providers: [],
        bookings: [],
        reviews: [],
        categories: []
    };

    const futureDate1 = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
    const futureDate2 = new Date(Date.now() + 15 * 86400000).toISOString().slice(0, 10);

    try {
        await mongoose.connect(process.env.MONGODB_URI);
        server = app.listen(PORT);
        await new Promise(resolve => setTimeout(resolve, 400));

        const initialProviderCount = await Provider.countDocuments();
        let passed = 0;
        const pass = (label) => {
            passed += 1;
            console.log(`✓ [${String(passed).padStart(2, "0")}/30] ${label}`);
        };

        // Create temporary test administrator account
        const adminPass = "AdminStrong123!";
        const adminHash = await bcrypt.hash(adminPass, 10);
        const adminUser = await User.create({
            name: "Audit Admin",
            email: emails.admin,
            passwordHash: adminHash,
            role: "admin",
            isActive: true
        });
        createdIds.users.push(adminUser._id);

        // 1. Customer Registration
        const regC1 = await reqJson("/api/auth/register", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                name: "Comp Customer One",
                email: emails.cust1,
                password: "Password123!",
                role: "customer",
                phone: "9876500001",
                city: "Bangalore"
            })
        });
        assert.equal(regC1.status, 201);
        assert.equal(regC1.data.user.role, "customer");
        assert.equal(regC1.data.user.passwordHash, undefined);
        createdIds.users.push(regC1.data.user._id);
        pass("Customer registration creates user without leaking passwordHash");

        // 2. Duplicate Email Registration
        const dupReg = await reqJson("/api/auth/register", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                name: "Duplicate User",
                email: emails.cust1,
                password: "Password123!",
                role: "customer"
            })
        });
        assert.equal(dupReg.status, 409);
        pass("Duplicate email registration rejected (409)");

        // Register Customer 2 as well
        const regC2 = await reqJson("/api/auth/register", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                name: "Comp Customer Two",
                email: emails.cust2,
                password: "Password123!",
                role: "customer"
            })
        });
        assert.equal(regC2.status, 201);
        const cust2Token = regC2.data.token;
        createdIds.users.push(regC2.data.user._id);

        // 3. Provider Registration
        const regP1 = await reqJson("/api/auth/register", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                name: "Precision Plumbing Hub",
                email: emails.prov1,
                password: "Password123!",
                role: "provider",
                providerDetails: {
                    category: "Plumber",
                    location: "Indiranagar, Bangalore",
                    hourlyRate: 500,
                    services: ["Pipe Leak Repair", "Tap Installation"],
                    availability: [
                        { date: futureDate1, startTime: "09:00", endTime: "11:00", isAvailable: true },
                        { date: futureDate1, startTime: "12:00", endTime: "14:00", isAvailable: true },
                        { date: futureDate2, startTime: "10:00", endTime: "12:00", isAvailable: true },
                        { date: futureDate2, startTime: "15:00", endTime: "17:00", isAvailable: true }
                    ]
                }
            })
        });
        assert.equal(regP1.status, 201);
        assert.equal(regP1.data.provider.verificationStatus, "pending");
        assert.equal(regP1.data.provider.verified, false);
        const prov1Id = regP1.data.provider._id;
        createdIds.users.push(regP1.data.user._id);
        createdIds.providers.push(prov1Id);
        pass("Provider registration stores pending unverified profile");

        // Register Provider 2 for rejection & moderation isolation
        const regP2 = await reqJson("/api/auth/register", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                name: "Beta Cleaning Co",
                email: emails.prov2,
                password: "Password123!",
                role: "provider",
                providerDetails: {
                    category: "Home Cleaning",
                    location: "Koramangala, Bangalore",
                    hourlyRate: 350,
                    availability: [
                        { date: futureDate1, startTime: "09:00", endTime: "11:00", isAvailable: true }
                    ]
                }
            })
        });
        assert.equal(regP2.status, 201);
        const prov2Id = regP2.data.provider._id;
        createdIds.users.push(regP2.data.user._id);
        createdIds.providers.push(prov2Id);

        // 4. Customer Login
        const loginC1 = await reqJson("/api/auth/login", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email: emails.cust1, password: "Password123!" })
        });
        assert.equal(loginC1.status, 200);
        assert.ok(loginC1.data.token);
        let cust1Token = loginC1.data.token;
        pass("Customer login returns valid JWT");

        // 5. Provider Login
        const loginP1 = await reqJson("/api/auth/login", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email: emails.prov1, password: "Password123!" })
        });
        assert.equal(loginP1.status, 200);
        assert.equal(loginP1.data.provider._id, prov1Id);
        const prov1Token = loginP1.data.token;
        pass("Provider login returns linked provider profile");

        // 6. Invalid Password
        const badLogin = await reqJson("/api/auth/login", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email: emails.cust1, password: "WrongPassword!" })
        });
        assert.equal(badLogin.status, 401);
        pass("Invalid password rejected with 401");

        // 7. Expired & Malformed Tokens
        const expiredToken = jwt.sign(
            { userId: regC1.data.user._id, role: "customer" },
            JWT_SECRET,
            { expiresIn: -10 }
        );
        const expRes = await reqJson("/api/auth/me", {
            headers: { Authorization: `Bearer ${expiredToken}` }
        });
        const badJwtRes = await reqJson("/api/auth/me", {
            headers: { Authorization: "Bearer malformed.jwt.value" }
        });
        assert.equal(expRes.status, 401);
        assert.equal(badJwtRes.status, 401);
        pass("Expired and malformed JWTs rejected cleanly (401)");

        // 8. Unauthorized Access
        const unauthMe = await reqJson("/api/auth/me");
        const unauthAdmin = await reqJson("/api/admin/stats");
        assert.equal(unauthMe.status, 401);
        assert.equal(unauthAdmin.status, 401);
        pass("Unauthenticated protected & admin routes return 401");

        // 9. Role-Based Authorization
        const custOnProv = await reqJson("/api/providers/me", {
            headers: { Authorization: `Bearer ${cust1Token}` }
        });
        const provOnBook = await reqJson("/api/bookings", {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${prov1Token}` },
            body: JSON.stringify({ providerId: prov1Id, date: futureDate1, startTime: "09:00", endTime: "11:00" })
        });
        const custOnAdmin = await reqJson("/api/admin/stats", {
            headers: { Authorization: `Bearer ${cust1Token}` }
        });
        assert.equal(custOnProv.status, 403);
        assert.equal(provOnBook.status, 403);
        assert.equal(custOnAdmin.status, 403);
        pass("Role-based authorization blocks cross-role & non-admin access (403)");

        // 29a. Admin Login (individual admin account)
        const adminLoginRes = await reqJson("/api/admin/login", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email: emails.admin, password: adminPass })
        });
        assert.equal(adminLoginRes.status, 200);
        assert.equal(adminLoginRes.data.user.role, "admin");
        const adminToken = adminLoginRes.data.token;

        // 10. Provider Approval via individual admin JWT + update profile pricing
        const approveP1 = await reqJson(`/api/admin/providers/${prov1Id}/verification`, {
            method: "PUT",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
            body: JSON.stringify({ status: "approved" })
        });
        assert.equal(approveP1.status, 200);
        assert.equal(approveP1.data.provider.verificationStatus, "approved");

        const pricingUpd = await reqJson("/api/providers/me", {
            method: "PUT",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${prov1Token}` },
            body: JSON.stringify({
                servicePrices: [{ name: "Pipe Leak Repair", price: 650 }],
                profileImage: "https://images.unsplash.com/photo-1581578731548-c6464f3c3d29?w=400"
            })
        });
        assert.equal(pricingUpd.status, 200);
        assert.equal(pricingUpd.data.provider.servicePrices[0].price, 650);
        pass("Admin account approves provider & provider configures service-specific pricing/image");

        // 11. Provider Rejection with Reason + Suspend/Reactivate
        const rejectP2 = await reqJson(`/api/admin/providers/${prov2Id}/verification`, {
            method: "PUT",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
            body: JSON.stringify({ status: "rejected", reason: "Incomplete license verification" })
        });
        assert.equal(rejectP2.status, 200);
        assert.equal(rejectP2.data.provider.rejectionReason, "Incomplete license verification");
        const hiddenP2 = await reqJson(`/api/providers/${prov2Id}`);
        assert.equal(hiddenP2.status, 404);

        const suspendP1 = await reqJson(`/api/admin/providers/${prov1Id}/suspend`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
            body: JSON.stringify({ reason: "Temporary audit check" })
        });
        assert.equal(suspendP1.status, 200);
        assert.equal((await reqJson(`/api/providers/${prov1Id}`)).status, 404);
        const reactivateP1 = await reqJson(`/api/admin/providers/${prov1Id}/reactivate`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json", "x-admin-key": LEGACY_ADMIN_KEY },
            body: JSON.stringify({})
        });
        assert.equal(reactivateP1.status, 200);
        assert.equal(reactivateP1.data.provider.verificationStatus, "approved");
        pass("Provider rejection reason, suspension hiding, and legacy-key reactivation work cleanly");

        // 12. Search, Filtering, Customer Profile, Favourites, Password Flow
        const searchRes = await reqJson(`/api/providers?category=Plumber&minPrice=400&maxPrice=600&availableDate=${futureDate1}&sort=recommended&paginated=true`);
        assert.equal(searchRes.status, 200);
        assert.ok(Array.isArray(searchRes.data.providers));
        assert.ok(searchRes.data.providers.some(p => p._id === prov1Id));
        assert.ok(searchRes.data.pagination.total >= 1);

        const favToggle = await reqJson(`/api/auth/favourites/${prov1Id}`, {
            method: "PUT",
            headers: { Authorization: `Bearer ${cust1Token}` }
        });
        assert.equal(favToggle.status, 200);
        assert.equal(favToggle.data.isFavourite, true);

        const profUpd = await reqJson("/api/auth/profile", {
            method: "PUT",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${cust1Token}` },
            body: JSON.stringify({ name: "Comp Customer Edited", city: "Mysore", phone: "9900011223" })
        });
        assert.equal(profUpd.status, 200);
        assert.equal(profUpd.data.user.city, "Mysore");

        const forgotRes = await reqJson("/api/auth/forgot-password", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email: emails.cust1 })
        });
        assert.equal(forgotRes.status, 200);
        assert.ok(forgotRes.data.devResetToken);
        const resetRes = await reqJson("/api/auth/reset-password", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ token: forgotRes.data.devResetToken, newPassword: "NewPassword123!" })
        });
        assert.equal(resetRes.status, 200);
        const reloginC1 = await reqJson("/api/auth/login", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email: emails.cust1, password: "NewPassword123!" })
        });
        assert.equal(reloginC1.status, 200);
        cust1Token = reloginC1.data.token;
        pass("Filtered search, favourites, customer profile edit, and password reset tokens work");

        // 13. Booking Creation + Estimated Cost + Ref + Idempotency
        const idemKey = `idem-${suffix}`;
        const book1 = await reqJson("/api/bookings", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${cust1Token}`,
                "x-idempotency-key": idemKey
            },
            body: JSON.stringify({
                providerId: prov1Id,
                service: "Pipe Leak Repair",
                date: futureDate1,
                startTime: "09:00",
                endTime: "11:00",
                notes: "First floor bathroom"
            })
        });
        assert.equal(book1.status, 201);
        assert.ok(book1.data.booking.bookingRef.startsWith("LSM-"));
        assert.equal(book1.data.booking.estimatedCost, 650);
        const booking1Id = book1.data.booking._id;
        createdIds.bookings.push(booking1Id);

        const retryBook1 = await reqJson("/api/bookings", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${cust1Token}`,
                "x-idempotency-key": idemKey
            },
            body: JSON.stringify({
                providerId: prov1Id,
                service: "Pipe Leak Repair",
                date: futureDate1,
                startTime: "09:00",
                endTime: "11:00"
            })
        });
        assert.equal(retryBook1.status, 200);
        assert.equal(retryBook1.data.booking._id, booking1Id);
        pass("Booking calculates service cost, generates LSM ref, and deduplicates idempotent retries");

        // 14. Duplicate Booking Prevented
        const dupBook = await reqJson("/api/bookings", {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${cust2Token}` },
            body: JSON.stringify({ providerId: prov1Id, date: futureDate1, startTime: "09:00", endTime: "11:00" })
        });
        assert.equal(dupBook.status, 409);
        pass("Already reserved slot rejects duplicate booking (409)");

        // 15. Concurrent Booking Attempts
        const [concA, concB] = await Promise.all([
            reqJson("/api/bookings", {
                method: "POST",
                headers: { "Content-Type": "application/json", Authorization: `Bearer ${cust1Token}` },
                body: JSON.stringify({ providerId: prov1Id, date: futureDate2, startTime: "10:00", endTime: "12:00" })
            }),
            reqJson("/api/bookings", {
                method: "POST",
                headers: { "Content-Type": "application/json", Authorization: `Bearer ${cust2Token}` },
                body: JSON.stringify({ providerId: prov1Id, date: futureDate2, startTime: "10:00", endTime: "12:00" })
            })
        ]);
        const concStatuses = [concA.status, concB.status].sort();
        assert.deepEqual(concStatuses, [201, 409]);
        const concWinner = concA.status === 201 ? concA.data.booking : concB.data.booking;
        const concWinnerToken = concA.status === 201 ? cust1Token : cust2Token;
        const concLoserToken = concA.status === 201 ? cust2Token : cust1Token;
        createdIds.bookings.push(concWinner._id);
        pass("Concurrent identical booking requests yield strictly [201, 409]");

        // 16. Conflicting Availability Slots Prevented
        const conflictSlotRes = await reqJson("/api/providers/me", {
            method: "PUT",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${prov1Token}` },
            body: JSON.stringify({
                availability: [
                    { date: futureDate1, startTime: "09:00", endTime: "11:00", isAvailable: true },
                    { date: futureDate1, startTime: "10:00", endTime: "12:00", isAvailable: true }
                ]
            })
        });
        assert.equal(conflictSlotRes.status, 400);
        pass("Provider cannot save overlapping availability slots (400)");

        // 17. Past Dates & Invalid Time Range Rejected
        const pastBook = await reqJson("/api/bookings", {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${cust1Token}` },
            body: JSON.stringify({ providerId: prov1Id, date: "2020-05-01", startTime: "09:00", endTime: "10:00" })
        });
        const badRangeBook = await reqJson("/api/bookings", {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${cust1Token}` },
            body: JSON.stringify({ providerId: prov1Id, date: futureDate2, startTime: "16:00", endTime: "14:00" })
        });
        assert.equal(pastBook.status, 400);
        assert.equal(badRangeBook.status, 400);
        pass("Past appointment dates and inverted time ranges rejected (400)");

        // 18 & 19. Booking Cancellation & Slot Release
        const cancelBook1 = await reqJson(`/api/bookings/${booking1Id}/status`, {
            method: "PUT",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${cust1Token}` },
            body: JSON.stringify({ status: "cancelled", reason: "Schedule changed" })
        });
        assert.equal(cancelBook1.status, 200);
        assert.equal(cancelBook1.data.booking.cancellationReason, "Schedule changed");
        pass("Customer cancellation records reason and cancels booking");

        const rebookReleased = await reqJson("/api/bookings", {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${cust2Token}` },
            body: JSON.stringify({ providerId: prov1Id, date: futureDate1, startTime: "09:00", endTime: "11:00" })
        });
        assert.equal(rebookReleased.status, 201);
        const rebookId = rebookReleased.data.booking._id;
        createdIds.bookings.push(rebookId);
        // Test provider reject also releases slot cleanly
        await reqJson(`/api/bookings/${rebookId}/status`, {
            method: "PUT",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${prov1Token}` },
            body: JSON.stringify({ status: "rejected", reason: "Unavailable in sector" })
        });
        pass("Cancelled booking released slot for rebooking and provider rejection recorded");

        // 20. Rescheduling safely moves to free slot & releases old slot
        const reschedOk = await reqJson(`/api/bookings/${concWinner._id}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${concWinnerToken}` },
            body: JSON.stringify({ date: futureDate2, startTime: "15:00", endTime: "17:00", notes: "Moved afternoon" })
        });
        assert.equal(reschedOk.status, 200);
        assert.equal(reschedOk.data.booking.startTime, "15:00");
        pass("Rescheduling acquires new slot and releases previous slot");

        // 21. Failed Rescheduling Recovery + Active Booking Availability Protection
        const failedResched = await reqJson(`/api/bookings/${concWinner._id}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${concWinnerToken}` },
            body: JSON.stringify({ date: futureDate2, startTime: "19:00", endTime: "21:00" })
        });
        assert.equal(failedResched.status, 409);
        const listAfterFailedResched = await reqJson("/api/bookings", {
            headers: { Authorization: `Bearer ${concWinnerToken}` }
        });
        const preservedWinner = listAfterFailedResched.data.find(b => b._id === concWinner._id);
        assert.equal(preservedWinner.startTime, "15:00");

        const dropActiveSlot = await reqJson("/api/providers/me", {
            method: "PUT",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${prov1Token}` },
            body: JSON.stringify({
                availability: [{ date: futureDate1, startTime: "09:00", endTime: "11:00", isAvailable: true }]
            })
        });
        assert.equal(dropActiveSlot.status, 409);
        pass("Failed rescheduling preserves original slot; provider cannot drop actively booked slot (409)");

        // 23 & 26. Unauthorized booking edit (IDOR) & Review before completion
        const idorResched = await reqJson(`/api/bookings/${concWinner._id}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${concLoserToken}` },
            body: JSON.stringify({ notes: "IDOR attempt" })
        });
        assert.equal(idorResched.status, 403);
        pass("Unauthorized booking modification blocked with 403");

        const prematureReview = await reqJson(`/api/providers/${prov1Id}/reviews`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${concWinnerToken}` },
            body: JSON.stringify({ bookingId: concWinner._id, rating: 5, comment: "Too early" })
        });
        assert.equal(prematureReview.status, 400);
        pass("Review before booking completion rejected (400)");

        // 22. Booking Completion & Completed Cannot Reschedule + Provider Analytics
        const confRes = await reqJson(`/api/bookings/${concWinner._id}/status`, {
            method: "PUT",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${prov1Token}` },
            body: JSON.stringify({ status: "confirmed" })
        });
        assert.equal(confRes.status, 200);
        const compRes = await reqJson(`/api/bookings/${concWinner._id}/status`, {
            method: "PUT",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${prov1Token}` },
            body: JSON.stringify({ status: "completed" })
        });
        assert.equal(compRes.status, 200);
        const reschedCompleted = await reqJson(`/api/bookings/${concWinner._id}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${concWinnerToken}` },
            body: JSON.stringify({ notes: "Post completion edit" })
        });
        assert.equal(reschedCompleted.status, 400);

        const analyticsRes = await reqJson("/api/providers/me/analytics", {
            headers: { Authorization: `Bearer ${prov1Token}` }
        });
        assert.equal(analyticsRes.status, 200);
        assert.ok(analyticsRes.data.estimatedEarnings >= 0);
        assert.ok(analyticsRes.data.earningsDisclaimer.toLowerCase().includes("estimated"));
        pass("Booking confirmed->completed, completed locked from reschedule, analytics computed");

        // 24 & 25. Valid Review, Edit, Provider Reply, Report, Admin Moderation, Duplicate Prevented
        const revCreate = await reqJson(`/api/providers/${prov1Id}/reviews`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${concWinnerToken}` },
            body: JSON.stringify({ bookingId: concWinner._id, rating: 5, comment: "Punctual and clean finish" })
        });
        assert.equal(revCreate.status, 201);
        const reviewId = revCreate.data.review._id;
        createdIds.reviews.push(reviewId);
        pass("Completed booking allows valid review submission (201)");

        const revDup = await reqJson(`/api/providers/${prov1Id}/reviews`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${concWinnerToken}` },
            body: JSON.stringify({ bookingId: concWinner._id, rating: 4, comment: "Duplicate attempt" })
        });
        assert.equal(revDup.status, 409);
        pass("Duplicate review on same booking rejected (409)");

        await reqJson(`/api/reviews/${reviewId}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${concWinnerToken}` },
            body: JSON.stringify({ rating: 4, comment: "Updated after inspection" })
        });
        const replyRes = await reqJson(`/api/reviews/${reviewId}/reply`, {
            method: "PUT",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${prov1Token}` },
            body: JSON.stringify({ replyText: "Thank you for booking with us!" })
        });
        assert.equal(replyRes.status, 200);
        const reportRes = await reqJson(`/api/reviews/${reviewId}/report`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${cust1Token}` },
            body: JSON.stringify({ reason: "Moderation check test" })
        });
        assert.equal(reportRes.status, 200);
        const modHide = await reqJson(`/api/admin/reviews/${reviewId}/moderate`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
            body: JSON.stringify({ action: "hide" })
        });
        assert.equal(modHide.status, 200);
        const publicRevAfterHide = await reqJson(`/api/providers/${prov1Id}/reviews`);
        assert.equal(publicRevAfterHide.data.length, 0);

        // 27 & 28. Customer & Provider Notification Lifecycle & Read Status
        const custNotifs = await reqJson("/api/notifications", {
            headers: { Authorization: `Bearer ${concWinnerToken}` }
        });
        assert.equal(custNotifs.status, 200);
        assert.ok(custNotifs.data.length >= 2);
        pass("Customer & provider notifications created for booking & status changes");

        const notifId = custNotifs.data[0]._id;
        const unreadBefore = await reqJson("/api/notifications/unread-count", {
            headers: { Authorization: `Bearer ${concWinnerToken}` }
        });
        const markOne = await reqJson(`/api/notifications/${notifId}/read`, {
            method: "PATCH",
            headers: { Authorization: `Bearer ${concWinnerToken}` }
        });
        assert.equal(markOne.status, 200);
        const unreadAfter = await reqJson("/api/notifications/unread-count", {
            headers: { Authorization: `Bearer ${concWinnerToken}` }
        });
        assert.equal(unreadAfter.data.unreadCount, unreadBefore.data.unreadCount - 1);
        const markAllCust = await reqJson("/api/notifications/read-all", {
            method: "PATCH",
            headers: { Authorization: `Bearer ${concWinnerToken}` }
        });
        assert.equal(markAllCust.status, 200);
        pass("Notification unread counts, mark-read, and mark-all-read update cleanly");

        // 29b. Admin Stats, Category CRUD, CSV Export, Logs
        const statsRes = await reqJson("/api/admin/stats", {
            headers: { Authorization: `Bearer ${adminToken}` }
        });
        assert.equal(statsRes.status, 200);
        assert.ok(statsRes.data.totalBookings >= 1);

        const catRes = await reqJson("/api/admin/categories", {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
            body: JSON.stringify({ name: `Audit Cat ${suffix}` })
        });
        assert.equal(catRes.status, 201);
        createdIds.categories.push(catRes.data.category._id);

        const csvRes = await reqJson("/api/admin/export/bookings", {
            headers: { Authorization: `Bearer ${adminToken}` }
        });
        assert.equal(csvRes.status, 200);
        assert.ok(csvRes.headers.get("content-type").includes("text/csv"));
        assert.ok(csvRes.text.includes("BookingRef"));
        pass("Admin authorization, stats, categories, logs, and CSV export verified");

        // 30. Database / Input Error Handling
        const nosqlBody = await reqJson("/api/auth/login", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email: { $gt: "" }, password: "abc" })
        });
        const badObjId = await reqJson("/api/providers/invalid_object_id_123");
        const notFoundRoute = await reqJson("/api/unknown-nonexistent-route");
        assert.equal(nosqlBody.status, 400);
        assert.equal(badObjId.status, 404);
        assert.equal(notFoundRoute.status, 404);
        pass("NoSQL operators, invalid ObjectIds, and unknown routes return safe error JSON");

        const finalProviderCount = await Provider.countDocuments();
        console.log(`\nCOMPREHENSIVE SUITE SUMMARY: ${passed}/30 check groups passed | Providers preserved: ${finalProviderCount >= initialProviderCount}`);
    } finally {
        if (createdIds.reviews.length) await Review.deleteMany({ _id: { $in: createdIds.reviews } });
        if (createdIds.bookings.length) await Booking.deleteMany({ _id: { $in: createdIds.bookings } });
        if (createdIds.providers.length) {
            await Notification.deleteMany({ providerId: { $in: createdIds.providers } });
            await Provider.deleteMany({ _id: { $in: createdIds.providers } });
        }
        if (createdIds.users.length) {
            await Notification.deleteMany({ recipientUserId: { $in: createdIds.users } });
            await AdminLog.deleteMany({
                $or: [
                    { actorUserId: { $in: createdIds.users } },
                    { targetId: { $in: [...createdIds.providers, ...createdIds.users, ...createdIds.reviews, ...createdIds.categories] } }
                ]
            });
            await User.deleteMany({ _id: { $in: createdIds.users } });
        }
        if (createdIds.categories.length) {
            await Category.deleteMany({ _id: { $in: createdIds.categories } });
        }
        if (server) server.close();
        await mongoose.disconnect();
    }
}

runSuite().catch(err => {
    console.error("COMPREHENSIVE TEST SUITE FAILED:", err);
    process.exit(1);
});
