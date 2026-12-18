const path = require("path");
const dns = require("dns");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });

if (process.env.MONGODB_URI && process.env.MONGODB_URI.startsWith("mongodb+srv://")) {
    dns.setServers(["8.8.8.8"]);
}

const mongoose = require("mongoose");
const User = require("../models/User");
const Provider = require("../models/Provider");
const Booking = require("../models/Booking");
const Review = require("../models/Review");
const Notification = require("../models/Notification");

const SEED_BATCH = "demo-2026-12";

function isLocalUri(uri) {
    return /^mongodb:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/i.test(uri || "");
}

function getSafeDbLabel(uri) {
    try {
        const match = String(uri || "").match(/@([^/?]+)\/?([^?]*)/);
        if (match) return `${match[1]}/${match[2] || "(default)"}`;
        const localMatch = String(uri || "").match(/^mongodb:\/\/([^/?]+)\/?([^?]*)/i);
        if (localMatch) return `${localMatch[1]}/${localMatch[2] || "(default)"}`;
    } catch {
        // ignore
    }
    return "unknown";
}

async function getCounts() {
    const [providers, approvedProviders, users, bookings, reviews] = await Promise.all([
        Provider.countDocuments(),
        Provider.countDocuments({ verified: true, verificationStatus: "approved" }),
        User.countDocuments(),
        Booking.countDocuments(),
        Review.countDocuments()
    ]);
    return { providers, approvedProviders, users, bookings, reviews };
}

async function main() {
    const uri = process.env.MONGODB_URI;
    if (!uri) {
        console.error("ERROR: MONGODB_URI is not set.");
        process.exit(1);
    }

    const allowProduction = process.argv.includes("--allow-production");
    if (!isLocalUri(uri) && !allowProduction) {
        console.error(`SAFETY ABORT: Target database (${getSafeDbLabel(uri)}) is not local.`);
        console.error("Pass --allow-production explicitly to remove tagged demo data from production.");
        process.exit(1);
    }

    console.log(`Connecting to MongoDB (${getSafeDbLabel(uri)})...`);
    await mongoose.connect(uri);
    console.log("Connected!\n");

    const beforeCounts = await getCounts();
    console.log("BEFORE CLEANUP:", JSON.stringify(beforeCounts));

    const filter = { seedBatch: SEED_BATCH };
    const [revRes, bookRes, notifRes, provRes, userRes] = await Promise.all([
        Review.collection.deleteMany(filter),
        Booking.collection.deleteMany(filter),
        Notification.collection.deleteMany(filter),
        Provider.collection.deleteMany(filter),
        User.collection.deleteMany(filter)
    ]);

    console.log("\nDELETED (ONLY seedBatch =", SEED_BATCH, "):");
    console.log(`  Reviews       : ${revRes.deletedCount}`);
    console.log(`  Bookings      : ${bookRes.deletedCount}`);
    console.log(`  Notifications : ${notifRes.deletedCount}`);
    console.log(`  Providers     : ${provRes.deletedCount}`);
    console.log(`  Users         : ${userRes.deletedCount}`);

    const afterCounts = await getCounts();
    console.log("\nAFTER CLEANUP :", JSON.stringify(afterCounts));

    await mongoose.disconnect();
}

main().catch(async (err) => {
    console.error("CLEANUP ERROR:", err);
    try { await mongoose.disconnect(); } catch { /* ignore */ }
    process.exit(1);
});
