const crypto = require("crypto");
const { getNowInAppTimezone, getDurationHours } = require("./timezone");

function generateBookingRef() {
    const datePart = getNowInAppTimezone().date.replace(/-/g, "");
    const suffix = crypto.randomBytes(3).toString("hex").toUpperCase();
    return `LSM-${datePart}-${suffix}`;
}

function calculateEstimatedCost({ service, hourlyRate, servicePrices, startTime, endTime }) {
    const cleanService = typeof service === "string" ? service.trim().toLowerCase() : "";
    if (Array.isArray(servicePrices) && cleanService) {
        const matched = servicePrices.find(
            item => typeof item?.name === "string" && item.name.trim().toLowerCase() === cleanService
        );
        if (matched && Number.isFinite(Number(matched.price)) && Number(matched.price) >= 0) {
            return Math.round(Number(matched.price));
        }
    }

    const rate = Math.max(0, Number(hourlyRate) || 0);
    const durationHours = getDurationHours(startTime, endTime);
    if (durationHours <= 0 || rate <= 0) {
        return Math.round(rate);
    }
    return Math.round(rate * durationHours);
}

module.exports = {
    generateBookingRef,
    calculateEstimatedCost
};
