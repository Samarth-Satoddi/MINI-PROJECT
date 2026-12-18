const mongoose = require("mongoose");

const notificationSchema = new mongoose.Schema({
    recipientUserId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true,
        index: true
    },
    recipientRole: {
        type: String,
        enum: ["provider", "customer", "admin"],
        default: "provider"
    },
    providerId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Provider",
        default: null,
        index: true
    },
    bookingId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Booking",
        default: null
    },
    type: {
        type: String,
        default: "NEW_BOOKING"
    },
    title: {
        type: String,
        required: true,
        default: "New Booking Received"
    },
    message: {
        type: String,
        required: true
    },
    metadata: {
        customerName: { type: String, default: "" },
        providerName: { type: String, default: "" },
        service: { type: String, default: "" },
        date: { type: String, default: "" },
        startTime: { type: String, default: "" },
        endTime: { type: String, default: "" },
        bookingStatus: { type: String, default: "pending" },
        bookingRef: { type: String, default: "" },
        notes: { type: String, default: "" }
    },
    isRead: {
        type: Boolean,
        default: false,
        index: true
    }
}, { timestamps: true });

notificationSchema.index({ recipientUserId: 1, createdAt: -1 });
notificationSchema.index({ recipientUserId: 1, isRead: 1 });
notificationSchema.index({ bookingId: 1 });

module.exports = mongoose.model("Notification", notificationSchema);
