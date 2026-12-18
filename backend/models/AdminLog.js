const mongoose = require("mongoose");

const adminLogSchema = new mongoose.Schema({
    actorUserId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        default: null
    },
    actorEmail: {
        type: String,
        default: "legacy-admin-key"
    },
    authMethod: {
        type: String,
        enum: ["jwt", "admin-key"],
        default: "jwt"
    },
    action: {
        type: String,
        required: true,
        trim: true
    },
    targetType: {
        type: String,
        default: ""
    },
    targetId: {
        type: String,
        default: ""
    },
    details: {
        type: String,
        default: ""
    }
}, { timestamps: true });

adminLogSchema.index({ createdAt: -1 });
adminLogSchema.index({ action: 1, createdAt: -1 });

module.exports = mongoose.model("AdminLog", adminLogSchema);
