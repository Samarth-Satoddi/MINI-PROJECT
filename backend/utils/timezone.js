const { APP_TIMEZONE } = require("../config/constants");

function getNowInAppTimezone(timezone = APP_TIMEZONE) {
    const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: timezone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false
    }).formatToParts(new Date());
    const map = Object.fromEntries(parts.map(p => [p.type, p.value]));
    return {
        date: `${map.year}-${map.month}-${map.day}`,
        time: `${map.hour === "24" ? "00" : map.hour}:${map.minute}`
    };
}

function formatOffsetDate(daysAhead, timezone = APP_TIMEZONE) {
    const now = getNowInAppTimezone(timezone);
    const [y, m, d] = now.date.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, d + daysAhead)).toISOString().slice(0, 10);
}

function isValidDateString(dateStr) {
    if (typeof dateStr !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
    const [y, m, d] = dateStr.split("-").map(Number);
    const parsed = new Date(Date.UTC(y, m - 1, d));
    return parsed.getUTCFullYear() === y && parsed.getUTCMonth() + 1 === m && parsed.getUTCDate() === d;
}

function isValidTimeString(timeStr) {
    return typeof timeStr === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(timeStr);
}

function isSlotInPast(dateStr, startTimeStr, timezone = APP_TIMEZONE) {
    const now = getNowInAppTimezone(timezone);
    if (dateStr < now.date) return true;
    if (dateStr === now.date && startTimeStr <= now.time) return true;
    return false;
}

function timeStringToMinutes(timeStr) {
    if (!isValidTimeString(timeStr)) return 0;
    const [h, m] = timeStr.split(":").map(Number);
    return h * 60 + m;
}

function getDurationHours(startTime, endTime) {
    const diff = timeStringToMinutes(endTime) - timeStringToMinutes(startTime);
    if (diff <= 0) return 0;
    return diff / 60;
}

function getDayOfWeek(dateStr) {
    if (!isValidDateString(dateStr)) return -1;
    const [y, m, d] = dateStr.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

module.exports = {
    APP_TIMEZONE,
    getNowInAppTimezone,
    formatOffsetDate,
    isValidDateString,
    isValidTimeString,
    isSlotInPast,
    timeStringToMinutes,
    getDurationHours,
    getDayOfWeek
};
