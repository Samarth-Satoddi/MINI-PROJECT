const mongoose = require("mongoose");

const reviewSchema = new mongoose.Schema({
    provider: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Provider",
        required: true
    },
    booking: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Booking",
        required: true,
        unique: true
    },
    customer: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        default: null
    },
    reviewerName: { type: String, required: true, trim: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, default: "" },
    providerReply: {
        text: { type: String, default: "" },
        repliedAt: { type: Date, default: null }
    },
    reported: { type: Boolean, default: false },
    reportReason: { type: String, default: "" },
    isHidden: { type: Boolean, default: false },
    editedAt: { type: Date, default: null }
}, { timestamps: true });

reviewSchema.index({ provider: 1, isHidden: 1, createdAt: -1 });
reviewSchema.index({ reported: 1, createdAt: -1 });
reviewSchema.index({ customer: 1 });

module.exports = mongoose.model("Review", reviewSchema);
