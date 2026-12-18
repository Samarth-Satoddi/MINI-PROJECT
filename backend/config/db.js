const dns = require("dns");
const mongoose = require("mongoose");

if (process.env.MONGODB_URI && process.env.MONGODB_URI.startsWith("mongodb+srv://")) {
    dns.setServers(["8.8.8.8"]);
}

let cachedDbPromise = null;

async function connectDB() {
    if (mongoose.connection.readyState === 1) {
        return mongoose.connection;
    }

    if (!process.env.MONGODB_URI) {
        throw new Error("MONGODB_URI is not configured.");
    }

    if (!cachedDbPromise) {
        cachedDbPromise = mongoose.connect(process.env.MONGODB_URI, {
            maxPoolSize: 5,
            minPoolSize: 1,
            serverSelectionTimeoutMS: 5000,
            connectTimeoutMS: 5000,
            socketTimeoutMS: 25000,
            maxIdleTimeMS: 30000
        }).then((m) => {
            if (process.env.NODE_ENV !== "test") {
                console.log("MongoDB Connected Successfully!");
            }
            return m;
        }).catch((err) => {
            console.error("MongoDB Connection Error: ", err.message);
            cachedDbPromise = null;
            throw err;
        });
    }

    return cachedDbPromise;
}

async function supportsTransactions() {
    try {
        const db = mongoose.connection?.db;
        if (!db) return false;
        const hello = await db.admin().command({ hello: 1 });
        return Boolean(hello && hello.setName);
    } catch {
        return false;
    }
}

module.exports = {
    connectDB,
    supportsTransactions
};
