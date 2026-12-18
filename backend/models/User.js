const mongoose = require("mongoose");

const userSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
        trim: true
    },
    email: {
        type: String,
        required: true,
        unique: true,
        trim: true,
        lowercase: true
    },
    passwordHash: {
        type: String,
        required: true
    },
    role: {
        type: String,
        enum: ["customer", "provider", "admin"],
        required: true
    },
    phone: {
        type: String,
        trim: true,
        default: ""
    },
    city: {
        type: String,
        trim: true,
        default: ""
    },
    isActive: {
        type: Boolean,
        default: true
    },
    favouriteProviders: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Provider"
        }
    ],
    resetTokenHash: {
        type: String,
        default: null
    },
    resetTokenExpiresAt: {
        type: Date,
        default: null
    },
    createdAt: {
        type: Date,
        default: Date.now
    }
});

userSchema.index({ role: 1, isActive: 1, createdAt: -1 });

module.exports = mongoose.model("User", userSchema);
