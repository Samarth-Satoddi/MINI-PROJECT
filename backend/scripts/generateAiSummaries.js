const path = require("path");
const dns = require("dns");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });

if (process.env.MONGODB_URI && process.env.MONGODB_URI.startsWith("mongodb+srv://")) {
    dns.setServers(["8.8.8.8"]);
}

const mongoose = require("mongoose");
const Provider = require("../models/Provider");
const Review = require("../models/Review");
const { generateReviewSummaryForProvider, MIN_REVIEWS_FOR_SUMMARY, getAiModel } = require("../services/aiService");

const BATCH_SIZE = 5;
const PAUSE_BETWEEN_BATCHES_MS = 800;

function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

async function main() {
    if (!process.env.MONGODB_URI) {
        console.error("ERROR: MONGODB_URI is not set.");
        process.exit(1);
    }
    if (!process.env.GEMINI_API_KEY) {
        console.error("ERROR: GEMINI_API_KEY is not set in backend/.env.");
        process.exit(1);
    }

    await mongoose.connect(process.env.MONGODB_URI);
    console.log(`Connected to MongoDB. Model: ${getAiModel()}`);

    const eligible = await Review.aggregate([
        { $match: { isHidden: { $ne: true } } },
        { $group: { _id: "$provider", count: { $sum: 1 } } },
        { $match: { count: { $gte: MIN_REVIEWS_FOR_SUMMARY } } }
    ]);

    const approvedProviders = await Provider.find({
        _id: { $in: eligible.map(e => e._id) },
        verified: true,
        verificationStatus: "approved"
    }).select("_id name").lean();

    console.log(`Found ${approvedProviders.length} approved providers with ${MIN_REVIEWS_FOR_SUMMARY}+ reviews.`);

    let generated = 0;
    let skipped = 0;
    let errors = 0;

    for (let i = 0; i < approvedProviders.length; i += BATCH_SIZE) {
        const batch = approvedProviders.slice(i, i + BATCH_SIZE);
        const results = await Promise.all(
            batch.map(p => generateReviewSummaryForProvider(p._id))
        );
        for (const r of results) {
            if (!r.skipped) generated++;
            else if (r.reason === "ai_error" || r.reason === "invalid_ai_output") errors++;
            else skipped++;
        }
        console.log(`Processed ${Math.min(i + BATCH_SIZE, approvedProviders.length)}/${approvedProviders.length} (generated=${generated}, skipped=${skipped}, errors=${errors})`);
        if (i + BATCH_SIZE < approvedProviders.length) {
            await sleep(PAUSE_BETWEEN_BATCHES_MS);
        }
    }

    console.log("\nSUMMARY GENERATION COMPLETE:", { generated, skipped, errors });
    await mongoose.disconnect();
}

main().catch(async (err) => {
    console.error("BATCH SUMMARY ERROR:", err);
    try { await mongoose.disconnect(); } catch { /* ignore */ }
    process.exit(1);
});
