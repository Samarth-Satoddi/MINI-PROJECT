const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const dns = require("dns");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });

if (process.env.MONGODB_URI && process.env.MONGODB_URI.startsWith("mongodb+srv://")) {
    dns.setServers(["8.8.8.8"]);
}

const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const User = require("../models/User");
const Provider = require("../models/Provider");
const Booking = require("../models/Booking");
const Review = require("../models/Review");
const { formatOffsetDate } = require("../utils/timezone");

const SEED_BATCH = "demo-2026-12";
const TEST_PROVIDER_COUNT = 25;
const REGULAR_DEMO_PROVIDER_COUNT = 375;
const DEMO_CUSTOMER_COUNT = 60;
const BATCH_SIZE = 500;
const csvOutArg = process.argv.find(a => a.startsWith("--csv-out="));
const CSV_PATH = csvOutArg
    ? path.resolve(csvOutArg.slice("--csv-out=".length))
    : path.join(__dirname, "..", "seed-output", "test-provider-logins.csv");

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

function generateStrongPassword(length = 12) {
    const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
    const lower = "abcdefghijkmnopqrstuvwxyz";
    const digits = "23456789";
    const symbols = "@#$%&*!?";
    const all = upper + lower + digits + symbols;
    const pick = (chars) => chars[crypto.randomInt(0, chars.length)];
    const chars = [pick(upper), pick(lower), pick(digits), pick(symbols)];
    while (chars.length < length) {
        chars.push(pick(all));
    }
    for (let i = chars.length - 1; i > 0; i--) {
        const j = crypto.randomInt(0, i + 1);
        [chars[i], chars[j]] = [chars[j], chars[i]];
    }
    return chars.join("");
}

function csvEscape(val) {
    const str = String(val ?? "");
    if (/[",\n\r]/.test(str)) {
        return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
}

const FIRST_NAMES = [
    "Aarav", "Rohan", "Karthik", "Vikram", "Suresh", "Manjunath", "Pradeep", "Santosh",
    "Arjun", "Ramesh", "Deepak", "Nikhil", "Harish", "Mahesh", "Ganesh", "Kiran",
    "Naveen", "Prasad", "Ravi", "Rajesh", "Anand", "Vinay", "Ajay", "Chetan",
    "Shankar", "Sunil", "Girish", "Lokesh", "Mohan", "Dinesh", "Satish", "Venkatesh",
    "Ananya", "Priya", "Kavya", "Divya", "Sneha", "Meera", "Lakshmi", "Shweta",
    "Pooja", "Rekha", "Geetha", "Nandini", "Archana", "Shruti", "Bhavana", "Rashmi",
    "Imran", "Farhan", "Arif", "Salman", "Thomas", "Joseph", "Daniel", "Mathew"
];

const LAST_NAMES = [
    "Rao", "Sharma", "Patil", "Gowda", "Nair", "Reddy", "Kulkarni", "Deshmukh",
    "Hegde", "Shetty", "Joshi", "Murthy", "Bhat", "Naik", "Kamat", "Pai",
    "Verma", "Menon", "Kumar", "Singh", "Mishra", "Acharya", "Prabhu", "Iyengar",
    "Subramanian", "Krishnan", "Khan", "Siddiqui", "Fernandes", "D'Souza", "Varghese", "Choudhary"
];

const BENGALURU_AREAS = [
    "Jayanagar, Bangalore",
    "Koramangala, Bangalore",
    "Indiranagar, Bangalore",
    "Whitefield, Bangalore",
    "HSR Layout, Bangalore",
    "BTM Layout, Bangalore",
    "Electronic City, Bangalore",
    "Malleshwaram, Bangalore",
    "Rajajinagar, Bangalore",
    "Yelahanka, Bangalore",
    "Banashankari, Bangalore",
    "Marathahalli, Bangalore",
    "Hebbal, Bangalore",
    "JP Nagar, Bangalore",
    "Basavanagudi, Bangalore",
    "Bellandur, Bangalore"
];

const OTHER_KAR_CITIES = ["Mysuru", "Hubballi", "Mangaluru", "Belagavi"];

const CATEGORIES = [
    {
        name: "Electrician",
        rateMin: 300, rateMax: 650,
        suffixes: ["Electricals", "Power Solutions", "Wiring Works", "Electric Care"],
        services: ["Home Wiring", "Short Circuit Repair", "Ceiling Fan Installation", "MCB Fixing", "Light Fitting", "Inverter Setup"],
        description: "Licensed residential and commercial electrician handling safe wiring, fault diagnosis, and fixture installations."
    },
    {
        name: "Plumber",
        rateMin: 280, rateMax: 600,
        suffixes: ["Plumbing Services", "Pipe & Sanitary", "AquaFix Plumbers", "Plumbing Works"],
        services: ["Leak Repairs", "Pipe Fitting", "Bathroom Fixtures", "Water Tank Cleaning", "Drain Unblocking", "Tap Replacement"],
        description: "Experienced plumbing technician specializing in leak fixes, sanitary fittings, and complete bathroom maintenance."
    },
    {
        name: "Tutor",
        rateMin: 400, rateMax: 1200,
        suffixes: ["Tutorials", "Academy", "Home Tuitions", "Learning Hub"],
        services: ["Mathematics Coaching", "Physics Tuitions", "Chemistry Help", "CBSE & ICSE Prep", "Exam Strategy", "Coding Basics"],
        description: "Patient and result-oriented educator offering personalized 1-on-1 academic tutoring and board exam preparation."
    },
    {
        name: "Cleaner",
        rateMin: 220, rateMax: 550,
        suffixes: ["Deep Clean", "Clean Pros", "Home Care", "Sparkle Cleaners"],
        services: ["Deep Home Cleaning", "Sofa & Carpet Shampooing", "Kitchen Degreasing", "Bathroom Sanitization", "Floor Polishing"],
        description: "Trained home cleaning team using safe eco-friendly supplies for deep sanitization and spotless living spaces."
    },
    {
        name: "Carpenter",
        rateMin: 350, rateMax: 800,
        suffixes: ["Woodcraft", "Carpentry Works", "Furniture Care", "Timber Studio"],
        services: ["Custom Furniture Making", "Door Lock Fitting", "Modular Kitchen Repairs", "Hinges & Handles", "Wood Polishing"],
        description: "Skilled carpenter delivering sturdy custom woodwork, wardrobe fixes, door hardware, and modular kitchen repairs."
    },
    {
        name: "Painter",
        rateMin: 300, rateMax: 750,
        suffixes: ["Paints & Finish", "Wall Artistry", "Color Works", "Home Painters"],
        services: ["Interior Wall Painting", "Exterior Weatherproof Paint", "Texture & Stencil Design", "Waterproofing", "Wood Staining"],
        description: "Professional home painting crew providing smooth interior finishes, damp-proof coatings, and accent wall textures."
    },
    {
        name: "AC Technician",
        rateMin: 400, rateMax: 950,
        suffixes: ["CoolTech AC", "Air Solutions", "HVAC Care", "CoolBreeze Services"],
        services: ["AC General Servicing", "Gas Refilling", "PCB Repair", "Uninstallation & Reinstallation", "Cooling Coil Cleaning"],
        description: "Certified split and inverter AC specialist for jet pump servicing, gas top-ups, and rapid cooling diagnostics."
    },
    {
        name: "Appliance Repair",
        rateMin: 320, rateMax: 850,
        suffixes: ["Appliance Care", "ElectroFix", "Home Fixers", "Service Hub"],
        services: ["Refrigerator Repair", "Washing Machine Servicing", "Microwave Oven Repair", "Water Purifier Service", "Induction Hob Fix"],
        description: "Multi-brand home appliance technician using reliable spare parts for refrigerators, washers, microwaves, and RO units."
    },
    {
        name: "Barber",
        rateMin: 200, rateMax: 600,
        suffixes: ["Groom Studio", "Classic Cuts", "Hair & Style", "Men's Grooming"],
        services: ["Modern Haircut", "Beard Styling & Trim", "Head Massage", "Hair Spa Treatment", "Traditional Hot Towel Shave"],
        description: "Experienced men's grooming specialist offering hygienic doorstep haircuts, beard shaping, and relaxing head massages."
    },
    {
        name: "Gardener",
        rateMin: 250, rateMax: 700,
        suffixes: ["GreenThumb", "Garden Care", "Landscapes", "Flora Maintenance"],
        services: ["Lawn Mowing & Care", "Plant Pruning & Trimming", "Balcony Garden Setup", "Organic Fertilizer Treatment", "Pest Control for Plants"],
        description: "Dedicated urban gardener specializing in terrace and balcony plants, lawn upkeep, pruning, and organic soil nutrition."
    }
];

const COMMENTS_5 = [
    "Punctual, polite, and finished the job neatly before time.",
    "Excellent workmanship and very transparent pricing. Highly recommended!",
    "Solved the issue quickly on the first visit. Will book again.",
    "Very professional service and cleaned up the workspace afterwards.",
    "Great experience overall. Explained everything clearly and did a thorough job.",
    "Super reliable and courteous. Worth every rupee spent."
];

const COMMENTS_4 = [
    "Good quality work and reasonable rates. Slight delay arriving but informed ahead.",
    "Job done well and neatly. Happy with the service provided.",
    "Knowledgeable and professional. Would recommend to neighbours.",
    "Very decent service and fair pricing for the work completed.",
    "Completed the task properly with good attention to detail."
];

const COMMENTS_3 = [
    "Service was okay and got the work done, though it took a bit longer than expected.",
    "Average experience. Work is fine but communication could be better.",
    "Decent fix for the price paid."
];

const COMMENTS_LOW = [
    "Arrived late and needed a follow-up visit to finish properly.",
    "Not fully satisfied with the finish quality for the rate charged."
];

const SLOT_WINDOWS = [
    { startTime: "09:00", endTime: "11:00" },
    { startTime: "11:30", endTime: "13:30" },
    { startTime: "15:00", endTime: "17:00" }
];

function deterministicPick(arr, idx) {
    return arr[idx % arr.length];
}

function buildLocation(index) {
    // ~75% Bengaluru areas, ~25% Mysuru/Hubballi/Mangaluru/Belagavi
    if (index % 4 === 3) {
        return OTHER_KAR_CITIES[Math.floor(index / 4) % OTHER_KAR_CITIES.length];
    }
    return BENGALURU_AREAS[index % BENGALURU_AREAS.length];
}

function buildFutureAvailability(seedIdx) {
    // 6 valid non-overlapping future slots across the next 14 days (Asia/Kolkata)
    const slots = [];
    const startDay = 1 + (seedIdx % 3);
    for (let i = 0; i < 6; i++) {
        const dayOffset = startDay + (i * 2); // stays within 1..13 days ahead
        const win = SLOT_WINDOWS[(seedIdx + i) % SLOT_WINDOWS.length];
        slots.push({
            date: formatOffsetDate(dayOffset),
            startTime: win.startTime,
            endTime: win.endTime,
            isAvailable: true
        });
    }
    return slots;
}

function pickRating() {
    // Realistic distribution mostly 3.5–5
    const r = Math.random();
    if (r < 0.48) return 5;
    if (r < 0.80) return 4;
    if (r < 0.92) return 3;
    if (r < 0.97) return 2;
    return 1;
}

function pickComment(rating) {
    const pool = rating === 5 ? COMMENTS_5 : rating === 4 ? COMMENTS_4 : rating === 3 ? COMMENTS_3 : COMMENTS_LOW;
    return pool[Math.floor(Math.random() * pool.length)];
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

async function insertInBatches(Model, docs) {
    if (!docs.length) return [];
    const inserted = [];
    for (let i = 0; i < docs.length; i += BATCH_SIZE) {
        const chunk = docs.slice(i, i + BATCH_SIZE);
        const res = await Model.collection.insertMany(chunk, { ordered: false });
        Object.values(res.insertedIds).forEach((id, idx) => {
            inserted.push({ ...chunk[idx], _id: id });
        });
    }
    return inserted;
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
        console.error("Run against local test DB first, or pass --allow-production explicitly after backing up production.");
        process.exit(1);
    }

    console.log(`Connecting to MongoDB (${getSafeDbLabel(uri)})...`);
    await mongoose.connect(uri);
    console.log("Connected!\n");

    const beforeCounts = await getCounts();
    console.log("BEFORE COUNTS:", JSON.stringify(beforeCounts));

    // Check idempotency: if tagged providers already exist, do not duplicate
    const existingTaggedProviders = await Provider.collection.countDocuments({ seedBatch: SEED_BATCH });
    if (existingTaggedProviders > 0) {
        console.log(`\nSeed batch "${SEED_BATCH}" already has ${existingTaggedProviders} providers in this database.`);
        console.log("Skipping insert to prevent duplicates. Run removeDemoData.js first if you want a fresh re-seed.");
        const afterCounts = await getCounts();
        console.log("CURRENT COUNTS:", JSON.stringify(afterCounts));
        await mongoose.disconnect();
        return;
    }

    const now = new Date();

    // 1. Create 60 demo customer accounts (for realistic completed bookings & reviews)
    console.log(`\nCreating ${DEMO_CUSTOMER_COUNT} demo customer accounts...`);
    const customerSalt = await bcrypt.genSalt(10);
    const sharedCustomerHash = await bcrypt.hash(generateStrongPassword(14), customerSalt);

    const customerDocs = [];
    for (let i = 1; i <= DEMO_CUSTOMER_COUNT; i++) {
        const fname = FIRST_NAMES[(i * 7) % FIRST_NAMES.length];
        const lname = LAST_NAMES[(i * 11) % LAST_NAMES.length];
        const city = buildLocation(i);
        customerDocs.push({
            name: `${fname} ${lname}`,
            email: `democustomer${String(i).padStart(2, "0")}@localservices.test`,
            passwordHash: sharedCustomerHash,
            role: "customer",
            phone: `96000${String(10000 + i).slice(-5)}`,
            city,
            isActive: true,
            favouriteProviders: [],
            resetTokenHash: null,
            resetTokenExpiresAt: null,
            seedBatch: SEED_BATCH,
            createdAt: new Date(now.getTime() - (120 + i) * 86400000)
        });
    }
    const insertedCustomers = await insertInBatches(User, customerDocs);
    console.log(`Inserted ${insertedCustomers.length} demo customers.`);

    // 2. Create 25 TEST provider accounts with unique strong passwords
    console.log(`\nCreating ${TEST_PROVIDER_COUNT} TEST provider accounts with real bcrypt logins...`);
    const testProviderMeta = [];
    const testUserDocs = [];
    const testProviderDocs = [];

    for (let i = 1; i <= TEST_PROVIDER_COUNT; i++) {
        const cat = CATEGORIES[(i - 1) % CATEGORIES.length];
        const fname = FIRST_NAMES[(i * 3 + 2) % FIRST_NAMES.length];
        const lname = LAST_NAMES[(i * 5 + 1) % LAST_NAMES.length];
        const fullName = `${fname} ${lname}`;
        const suffix = deterministicPick(cat.suffixes, i);
        const businessName = `${fname} ${suffix}`;
        const location = buildLocation(i - 1);
        const email = `testprovider${String(i).padStart(2, "0")}@localservices.test`;
        const plainPassword = generateStrongPassword(12);
        const salt = await bcrypt.genSalt(10);
        const passwordHash = await bcrypt.hash(plainPassword, salt);
        const phone = `99001${String(10000 + i).slice(-5)}`;
        const step = Math.floor((cat.rateMax - cat.rateMin) / 6);
        const hourlyRate = Math.min(1500, Math.max(200, cat.rateMin + ((i % 7) * step)));
        const userId = new mongoose.Types.ObjectId();

        testUserDocs.push({
            _id: userId,
            name: fullName,
            email,
            passwordHash,
            role: "provider",
            phone,
            city: location,
            isActive: true,
            favouriteProviders: [],
            resetTokenHash: null,
            resetTokenExpiresAt: null,
            seedBatch: SEED_BATCH,
            createdAt: now
        });

        testProviderDocs.push({
            name: businessName,
            category: cat.name,
            description: `${cat.description} Operated by ${fullName} in ${location}.`,
            location,
            phone,
            email,
            hourlyRate,
            services: cat.services.slice(0, 4),
            servicePrices: cat.services.slice(0, 4).map((s, si) => ({
                name: s,
                price: hourlyRate + si * 50
            })),
            profileImage: "",
            verified: true,
            verificationStatus: "approved",
            rejectionReason: "",
            suspendedReason: "",
            userId,
            availability: buildFutureAvailability(i),
            recurringAvailability: [],
            activeSlotLocks: [],
            seedBatch: SEED_BATCH,
            createdAt: now,
            updatedAt: now
        });

        testProviderMeta.push({
            fullName,
            businessName,
            category: cat.name,
            location,
            email,
            password: plainPassword,
            phone,
            hourlyRate
        });
    }

    await insertInBatches(User, testUserDocs);
    const insertedTestProviders = await insertInBatches(Provider, testProviderDocs);
    console.log(`Inserted ${insertedTestProviders.length} test providers & linked login accounts.`);

    // 3. Create 375 regular approved demo providers
    console.log(`\nCreating ${REGULAR_DEMO_PROVIDER_COUNT} approved demo providers...`);
    const regularProviderDocs = [];
    for (let i = 1; i <= REGULAR_DEMO_PROVIDER_COUNT; i++) {
        const globalIdx = TEST_PROVIDER_COUNT + i;
        const cat = CATEGORIES[(globalIdx - 1) % CATEGORIES.length];
        const fname = FIRST_NAMES[(i * 7 + Math.floor(i / 5)) % FIRST_NAMES.length];
        const lname = LAST_NAMES[(i * 13 + Math.floor(i / 3)) % LAST_NAMES.length];
        const suffix = deterministicPick(cat.suffixes, i + 2);
        const areaShort = buildLocation(globalIdx).split(",")[0];
        const businessName = `${fname} ${lname} ${suffix} (${areaShort})`;
        const location = buildLocation(globalIdx);
        const phone = `9700${String(100000 + i).slice(-6)}`;
        const email = `demo.provider.${String(i).padStart(3, "0")}@localservices.test`;
        const rateRange = cat.rateMax - cat.rateMin;
        const hourlyRate = Math.min(1500, Math.max(200, Math.round((cat.rateMin + ((i * 37) % (rateRange + 1))) / 10) * 10));

        regularProviderDocs.push({
            name: businessName,
            category: cat.name,
            description: `${cat.description} Serving customers across ${location} and nearby areas.`,
            location,
            phone,
            email,
            hourlyRate,
            services: cat.services.slice(0, 4 + (i % 2)),
            servicePrices: [],
            profileImage: "",
            verified: true,
            verificationStatus: "approved",
            rejectionReason: "",
            suspendedReason: "",
            userId: null,
            availability: buildFutureAvailability(globalIdx),
            recurringAvailability: [],
            activeSlotLocks: [],
            seedBatch: SEED_BATCH,
            createdAt: now,
            updatedAt: now
        });
    }
    const insertedRegularProviders = await insertInBatches(Provider, regularProviderDocs);
    console.log(`Inserted ${insertedRegularProviders.length} regular demo providers.`);

    // 4. Create realistic completed bookings & linked reviews for ALL 400 new providers
    const allNewProviders = [...insertedTestProviders, ...insertedRegularProviders];
    console.log(`\nGenerating 3–40 completed bookings & reviews for all ${allNewProviders.length} new providers...`);

    const bookingDocs = [];
    const reviewDocs = [];
    let refCounter = 1;

    for (const p of allNewProviders) {
        const reviewCount = 3 + crypto.randomInt(0, 38); // 3 to 40 inclusive
        for (let r = 0; r < reviewCount; r++) {
            const cust = insertedCustomers[crypto.randomInt(0, insertedCustomers.length)];
            const daysAgo = 2 + r * 3 + crypto.randomInt(0, 2); // distinct past dates
            const pastDate = formatOffsetDate(-daysAgo);
            const win = SLOT_WINDOWS[r % SLOT_WINDOWS.length];
            const service = (p.services && p.services[r % p.services.length]) || p.category;
            const createdAt = new Date(now.getTime() - daysAgo * 86400000);
            const bookingId = new mongoose.Types.ObjectId();
            const bookingRef = `LSM-DM26-${String(refCounter++).padStart(6, "0")}`;
            const rating = pickRating();
            const comment = pickComment(rating);

            bookingDocs.push({
                _id: bookingId,
                provider: p._id,
                customer: cust._id,
                bookingRef,
                customerName: cust.name,
                customerEmail: cust.email,
                service,
                date: pastDate,
                startTime: win.startTime,
                endTime: win.endTime,
                estimatedCost: Math.max(0, Number(p.hourlyRate || 300) * 2),
                status: "completed",
                cancellationReason: "",
                cancelledByRole: "",
                statusHistory: [
                    { status: "pending", changedAt: createdAt, changedByRole: "customer", note: "Booking requested." },
                    { status: "confirmed", changedAt: new Date(createdAt.getTime() + 3600000), changedByRole: "provider", note: "Confirmed by provider." },
                    { status: "completed", changedAt: new Date(createdAt.getTime() + 14400000), changedByRole: "provider", note: "Service completed." }
                ],
                notes: "",
                seedBatch: SEED_BATCH,
                createdAt,
                updatedAt: new Date(createdAt.getTime() + 14400000)
            });

            reviewDocs.push({
                provider: p._id,
                booking: bookingId,
                customer: cust._id,
                reviewerName: cust.name,
                rating,
                comment,
                providerReply: { text: "", repliedAt: null },
                reported: false,
                reportReason: "",
                isHidden: false,
                editedAt: null,
                seedBatch: SEED_BATCH,
                createdAt: new Date(createdAt.getTime() + 18000000),
                updatedAt: new Date(createdAt.getTime() + 18000000)
            });
        }
    }

    await insertInBatches(Booking, bookingDocs);
    await insertInBatches(Review, reviewDocs);
    console.log(`Inserted ${bookingDocs.length} completed bookings and ${reviewDocs.length} reviews.`);

    // 5. Compute ratings using exact same aggregation as attachRatingsToProviders
    const testIds = insertedTestProviders.map(p => p._id);
    const ratingAgg = await Review.aggregate([
        { $match: { provider: { $in: testIds }, isHidden: { $ne: true } } },
        {
            $group: {
                _id: "$provider",
                averageRating: { $avg: "$rating" },
                reviewCount: { $sum: 1 }
            }
        }
    ]);
    const ratingMap = new Map(ratingAgg.map(r => [r._id.toString(), r]));

    // 6. Save 25 test provider logins CSV (gitignored)
    fs.mkdirSync(path.dirname(CSV_PATH), { recursive: true });
    const header = [
        "name",
        "business_name",
        "category",
        "location",
        "email",
        "password",
        "phone",
        "hourly_rate",
        "average_rating",
        "review_count",
        "provider_id"
    ].join(",");

    const rows = insertedTestProviders.map((p, idx) => {
        const meta = testProviderMeta[idx];
        const stats = ratingMap.get(p._id.toString()) || { averageRating: 0, reviewCount: 0 };
        const avg = Math.round(stats.averageRating * 10) / 10;
        return [
            meta.fullName,
            meta.businessName,
            meta.category,
            meta.location,
            meta.email,
            meta.password,
            meta.phone,
            meta.hourlyRate,
            avg,
            stats.reviewCount,
            p._id.toString()
        ].map(csvEscape).join(",");
    });

    fs.writeFileSync(CSV_PATH, `${header}\n${rows.join("\n")}\n`, "utf8");
    console.log(`\nSaved 25 test provider logins to: ${CSV_PATH}`);

    const afterCounts = await getCounts();
    console.log("\n========================================");
    console.log("DEMO SEED COMPLETED SUCCESSFULLY");
    console.log("========================================");
    console.log("BEFORE:", JSON.stringify(beforeCounts));
    console.log("AFTER :", JSON.stringify(afterCounts));
    console.log(`SEED_BATCH: ${SEED_BATCH}`);

    await mongoose.disconnect();
}

main().catch(async (err) => {
    console.error("SEED ERROR:", err);
    try { await mongoose.disconnect(); } catch { /* ignore */ }
    process.exit(1);
});
