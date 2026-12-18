const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });
const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const User = require("../models/User");

async function main() {
    const email = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
    const password = process.env.ADMIN_PASSWORD || "";
    const name = (process.env.ADMIN_NAME || "Marketplace Administrator").trim();

    if (!process.env.MONGODB_URI) {
        throw new Error("MONGODB_URI must be set in backend/.env or environment.");
    }
    if (!email || !password || password.length < 8) {
        throw new Error("Set ADMIN_EMAIL and ADMIN_PASSWORD (min 8 chars) in environment before running createAdmin.");
    }

    await mongoose.connect(process.env.MONGODB_URI);

    try {
        const existing = await User.findOne({ email });
        const salt = await bcrypt.genSalt(10);
        const passwordHash = await bcrypt.hash(password, salt);

        if (existing) {
            existing.name = name;
            existing.passwordHash = passwordHash;
            existing.role = "admin";
            existing.isActive = true;
            await existing.save();
            console.log(`Updated administrator account for ${email}.`);
        } else {
            await User.create({
                name,
                email,
                passwordHash,
                role: "admin",
                isActive: true
            });
            console.log(`Created administrator account for ${email}.`);
        }
    } finally {
        await mongoose.disconnect();
    }
}

main().catch(err => {
    console.error("Failed to create administrator:", err.message);
    process.exit(1);
});
