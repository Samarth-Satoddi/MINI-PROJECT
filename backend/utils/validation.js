const mongoose = require("mongoose");
const crypto = require("crypto");
const { isValidDateString, isValidTimeString } = require("./timezone");

function isValidObjectIdString(value) {
    return typeof value === "string" && mongoose.isValidObjectId(value);
}

function escapeRegExp(value) {
    return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const CITY_ALIAS_GROUPS = [
    ["bangalore", "banglore", "bengaluru", "bengalore", "blr"],
    ["mysore", "mysuru"],
    ["mangalore", "mangaluru"],
    ["hubli", "hubballi"],
    ["belgaum", "belagavi"],
    ["bombay", "mumbai"],
    ["madras", "chennai"],
    ["calcutta", "kolkata"]
];

function buildLocationRegex(rawLocation) {
    const clean = String(rawLocation || "").trim();
    if (!clean) return null;
    const lower = clean.toLowerCase();
    for (const group of CITY_ALIAS_GROUPS) {
        if (group.includes(lower)) {
            return new RegExp(`(${group.map(escapeRegExp).join("|")})`, "i");
        }
    }
    return new RegExp(escapeRegExp(clean), "i");
}

function hasMongoOperator(value) {
    if (Array.isArray(value)) {
        return value.some(hasMongoOperator);
    }
    if (value && typeof value === "object") {
        return Object.entries(value).some(([key, nested]) => (
            key.startsWith("$") || key.includes(".") || key.includes("[$") || hasMongoOperator(nested)
        ));
    }
    return false;
}

function safeKeyEquals(providedKey, expectedKey) {
    if (typeof providedKey !== "string" || typeof expectedKey !== "string" || !providedKey || !expectedKey) {
        return false;
    }
    const providedHash = crypto.createHash("sha256").update(providedKey).digest();
    const expectedHash = crypto.createHash("sha256").update(expectedKey).digest();
    return crypto.timingSafeEqual(providedHash, expectedHash);
}

function validateAvailabilitySlots(slots, { checkConflicts = true } = {}) {
    if (!Array.isArray(slots)) return "Availability must be an array.";
    const seenByDate = new Map();

    for (const slot of slots) {
        if (!slot || typeof slot !== "object") {
            return "Each availability slot must be an object.";
        }
        if (!isValidDateString(slot.date) || !isValidTimeString(slot.startTime) || !isValidTimeString(slot.endTime)) {
            return "Each availability slot must include valid date (YYYY-MM-DD) and times (HH:MM).";
        }
        if (slot.startTime >= slot.endTime) {
            return "Slot end time must be after start time.";
        }
        if (checkConflicts) {
            const list = seenByDate.get(slot.date) || [];
            const conflict = list.find(existing =>
                existing.startTime < slot.endTime && existing.endTime > slot.startTime
            );
            if (conflict) {
                return `Conflicting availability slot on ${slot.date} (${slot.startTime}–${slot.endTime} overlaps ${conflict.startTime}–${conflict.endTime}).`;
            }
            list.push({ startTime: slot.startTime, endTime: slot.endTime });
            seenByDate.set(slot.date, list);
        }
    }
    return null;
}

function validateProfileImage(imageValue) {
    if (imageValue === undefined || imageValue === null || imageValue === "") {
        return { valid: true, value: "" };
    }
    if (typeof imageValue !== "string") {
        return { valid: false, message: "Profile image must be a valid image URL or uploaded image." };
    }
    const trimmed = imageValue.trim();
    if (!trimmed) return { valid: true, value: "" };

    if (/^https?:\/\/\S+$/i.test(trimmed)) {
        if (trimmed.length > 1000) {
            return { valid: false, message: "Image URL is too long." };
        }
        return { valid: true, value: trimmed };
    }

    const dataUriMatch = /^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/i.exec(trimmed);
    if (dataUriMatch) {
        const estimatedBytes = Math.floor((dataUriMatch[2].length * 3) / 4);
        if (estimatedBytes > 300 * 1024) {
            return { valid: false, message: "Profile image must be 300 KB or smaller." };
        }
        return { valid: true, value: trimmed };
    }

    return {
        valid: false,
        message: "Profile image must be an HTTP(S) URL or a PNG/JPEG/WEBP image upload (max 300 KB)."
    };
}

function validateServicePrices(items) {
    if (!Array.isArray(items)) {
        return { valid: false, message: "Service prices must be a list." };
    }
    const normalized = [];
    for (const item of items) {
        if (!item || typeof item !== "object" || typeof item.name !== "string" || !item.name.trim()) {
            return { valid: false, message: "Each service price entry requires a valid service name." };
        }
        const price = Number(item.price);
        if (!Number.isFinite(price) || price < 0) {
            return { valid: false, message: `Price for "${item.name}" must be a non-negative number.` };
        }
        normalized.push({ name: item.name.trim(), price: Math.round(price) });
    }
    return { valid: true, value: normalized };
}

function sanitizeCsvCell(value) {
    const raw = value === undefined || value === null ? "" : String(value);
    const trimmed = raw.replace(/\r?\n/g, " ");
    const safe = /^[=+\-@\t\r]/.test(trimmed) ? `'${trimmed}` : trimmed;
    if (/[",]/.test(safe)) {
        return `"${safe.replace(/"/g, '""')}"`;
    }
    return safe;
}

module.exports = {
    isValidObjectIdString,
    escapeRegExp,
    buildLocationRegex,
    hasMongoOperator,
    safeKeyEquals,
    validateAvailabilitySlots,
    validateProfileImage,
    validateServicePrices,
    sanitizeCsvCell
};
