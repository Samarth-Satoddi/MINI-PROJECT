const mongoose = require("mongoose");
const { PROVIDER_VERIFICATION_STATUSES } = require("../config/constants");

const availabilitySchema = new mongoose.Schema({
    date: { type: String, required: true },
    startTime: { type: String, required: true },
    endTime: { type: String, required: true },
    isAvailable: { type: Boolean, default: true }
});

const recurringRuleSchema = new mongoose.Schema({
    dayOfWeek: { type: Number, required: true, min: 0, max: 6 },
    startTime: { type: String, required: true },
    endTime: { type: String, required: true },
    isActive: { type: Boolean, default: true }
}, { _id: true });

const servicePriceSchema = new mongoose.Schema({
    name: { type: String, required: true, trim: true },
    price: { type: Number, required: true, min: 0 }
}, { _id: false });

const aiSummarySchema = new mongoose.Schema({
    summary: { type: String, default: "" },
    pros: { type: [String], default: [] },
    cons: { type: [String], default: [] },
    verdict: { type: String, default: "" },
    reviewCount: { type: Number, default: 0 },
    generatedAt: { type: Date, default: null }
}, { _id: false });

const providerSchema = new mongoose.Schema({
    name: { type: String, required: true, trim: true },
    category: { type: String, required: true, trim: true },
    description: { type: String, default: "" },
    location: { type: String, required: true, trim: true },
    phone: { type: String, default: "" },
    email: { type: String, default: "" },
    hourlyRate: { type: Number, min: 0, default: 0 },
    services: [String],
    servicePrices: [servicePriceSchema],
    profileImage: { type: String, default: "" },
    verified: { type: Boolean, default: false },
    verificationStatus: {
        type: String,
        enum: PROVIDER_VERIFICATION_STATUSES,
        default: "pending"
    },
    rejectionReason: { type: String, default: "" },
    suspendedReason: { type: String, default: "" },
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        default: null
    },
    availability: [availabilitySchema],
    recurringAvailability: [recurringRuleSchema],
    activeSlotLocks: [
        {
            lockId: { type: String, required: true },
            date: { type: String, required: true },
            startTime: { type: String, required: true },
            endTime: { type: String, required: true }
        }
    ],
    aiSummary: { type: aiSummarySchema, default: null }
}, { timestamps: true });

providerSchema.index({ verified: 1, verificationStatus: 1, category: 1, location: 1 });
providerSchema.index({ verified: 1, verificationStatus: 1, hourlyRate: 1 });
providerSchema.index({ verified: 1, verificationStatus: 1, "availability.date": 1 });
providerSchema.index({ verificationStatus: 1, createdAt: -1 });
providerSchema.index({ userId: 1 });
providerSchema.index({ email: 1 });

module.exports = mongoose.model("Provider", providerSchema);
