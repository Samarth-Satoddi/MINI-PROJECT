const mongoose = require("mongoose");
const { BOOKING_STATUSES } = require("../config/constants");

const statusHistorySchema = new mongoose.Schema({
    status: { type: String, required: true },
    changedAt: { type: Date, default: Date.now },
    changedByRole: { type: String, default: "system" },
    note: { type: String, default: "" }
}, { _id: false });

const bookingSchema = new mongoose.Schema({
    provider: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Provider",
        required: true
    },
    customer: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        default: null
    },
    bookingRef: {
        type: String,
        trim: true
    },
    customerName: { type: String, required: true, trim: true },
    customerEmail: { type: String, required: true, trim: true },
    service: { type: String, required: true, trim: true },
    date: { type: String, required: true },
    startTime: { type: String, required: true },
    endTime: { type: String, required: true },
    estimatedCost: { type: Number, min: 0, default: 0 },
    status: {
        type: String,
        enum: BOOKING_STATUSES,
        default: "pending"
    },
    cancellationReason: { type: String, default: "" },
    cancelledByRole: { type: String, default: "" },
    statusHistory: [statusHistorySchema],
    idempotencyKey: { type: String, default: undefined },
    notes: { type: String, default: "" }
}, { timestamps: true });

bookingSchema.index({ customer: 1, createdAt: -1 });
bookingSchema.index({ provider: 1, date: 1, status: 1 });
bookingSchema.index({ status: 1, createdAt: -1 });
bookingSchema.index({ bookingRef: 1 }, { unique: true, sparse: true });
bookingSchema.index(
    { provider: 1, date: 1, startTime: 1, endTime: 1 },
    {
        unique: true,
        partialFilterExpression: { status: { $in: ["pending", "confirmed"] } }
    }
);
bookingSchema.index(
    { customer: 1, idempotencyKey: 1 },
    {
        unique: true,
        partialFilterExpression: { idempotencyKey: { $type: "string" } }
    }
);

module.exports = mongoose.model("Booking", bookingSchema);
