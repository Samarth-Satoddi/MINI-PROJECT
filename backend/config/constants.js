const APP_TIMEZONE = process.env.APP_TIMEZONE || "Asia/Kolkata";

const DEFAULT_CATEGORIES = [
    "Electrician",
    "Plumber",
    "Tutor",
    "Cleaner",
    "Carpenter",
    "Painter",
    "AC Technician",
    "Appliance Repair",
    "Barber",
    "Gardener",
    "Other"
];

const BOOKING_STATUSES = [
    "pending",
    "confirmed",
    "completed",
    "cancelled",
    "rejected"
];

const VALID_BOOKING_TRANSITIONS = {
    pending: ["confirmed", "cancelled", "rejected"],
    confirmed: ["completed", "cancelled"],
    completed: [],
    cancelled: [],
    rejected: []
};

const PROVIDER_VERIFICATION_STATUSES = [
    "pending",
    "approved",
    "rejected",
    "suspended"
];

const DEFAULT_ALLOWED_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:5174",
    "http://localhost:4173",
    "http://127.0.0.1:4173",
    "http://localhost:3000",
    "https://local-services-frontend-eight.vercel.app",
    "https://local-services-frontend-samarth092006s-projects.vercel.app"
];

const SCOPED_VERCEL_PREVIEW_PATTERN =
    /^https:\/\/local-services-frontend-[a-z0-9-]+-samarth092006s-projects\.vercel\.app$/;

module.exports = {
    APP_TIMEZONE,
    DEFAULT_CATEGORIES,
    BOOKING_STATUSES,
    VALID_BOOKING_TRANSITIONS,
    PROVIDER_VERIFICATION_STATUSES,
    DEFAULT_ALLOWED_ORIGINS,
    SCOPED_VERCEL_PREVIEW_PATTERN
};
