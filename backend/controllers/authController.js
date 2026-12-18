const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const User = require("../models/User");
const Provider = require("../models/Provider");
const { signToken } = require("../middleware/auth");
const { buildDefaultAvailability, findProviderForUser } = require("../services/providerService");
const { validateAvailabilitySlots, isValidObjectIdString } = require("../utils/validation");

function serializeUser(user) {
    return {
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        phone: user.phone || "",
        city: user.city || "",
        isActive: user.isActive !== false,
        favouriteProviders: Array.isArray(user.favouriteProviders) ? user.favouriteProviders : [],
        createdAt: user.createdAt
    };
}

async function register(req, res) {
    try {
        const { name, email, password, role, phone, city, providerDetails } = req.body;

        if (typeof name !== "string" || typeof email !== "string" || typeof password !== "string" || typeof role !== "string" || !name.trim() || !email.trim()) {
            return res.status(400).json({ message: "Name, email, password, and role are required." });
        }

        if (!["customer", "provider"].includes(role)) {
            return res.status(400).json({ message: "Role must be either 'customer' or 'provider'." });
        }

        if (password.length < 6) {
            return res.status(400).json({ message: "Password must be at least 6 characters long." });
        }

        const normalizedEmail = email.trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
            return res.status(400).json({ message: "Please provide a valid email address." });
        }

        const existingUser = await User.findOne({ email: normalizedEmail });
        if (existingUser) {
            return res.status(409).json({ message: "An account with this email already exists." });
        }

        const salt = await bcrypt.genSalt(10);
        const passwordHash = await bcrypt.hash(password, salt);

        const user = await User.create({
            name: name.trim(),
            email: normalizedEmail,
            passwordHash,
            role,
            phone: typeof phone === "string" ? phone.trim() : "",
            city: typeof city === "string" ? city.trim() : "",
            isActive: true
        });

        let provider = null;
        if (role === "provider") {
            const details = providerDetails && typeof providerDetails === "object" ? providerDetails : req.body;
            const category = typeof details?.category === "string" && details.category.trim() ? details.category.trim() : "Other";
            const location = typeof details?.location === "string" && details.location.trim()
                ? details.location.trim()
                : (typeof details?.city === "string" && details.city.trim() ? details.city.trim() : "Bangalore");
            const hourlyRate = Math.max(0, Number(details?.hourlyRate ?? details?.pricePerHour) || 0);
            const services = Array.isArray(details?.services)
                ? details.services.map(s => String(s).trim()).filter(Boolean)
                : (typeof details?.services === "string"
                    ? details.services.split(",").map(s => s.trim()).filter(Boolean)
                    : [category]);

            let availability;
            if (Array.isArray(details?.availability) && details.availability.length > 0) {
                const slotErr = validateAvailabilitySlots(details.availability);
                if (slotErr) {
                    await User.findByIdAndDelete(user._id);
                    return res.status(400).json({ message: slotErr });
                }
                availability = details.availability;
            } else {
                availability = buildDefaultAvailability();
            }

            provider = await Provider.create({
                name: user.name,
                category,
                description: typeof details?.description === "string" ? details.description : `Professional ${category} service in ${location}.`,
                location,
                phone: typeof details?.phone === "string" ? details.phone : (user.phone || ""),
                email: user.email,
                hourlyRate,
                services,
                verified: false,
                verificationStatus: "pending",
                userId: user._id,
                availability
            });
        }

        const token = signToken(user);

        return res.status(201).json({
            message: "Registration successful.",
            token,
            user: serializeUser(user),
            provider
        });
    } catch (error) {
        return res.status(error.statusCode || 500).json({ message: error.message || "Registration failed." });
    }
}

async function login(req, res) {
    try {
        const { email, password } = req.body;

        if (typeof email !== "string" || typeof password !== "string" || !email.trim() || !password) {
            return res.status(400).json({ message: "Email and password are required." });
        }

        const normalizedEmail = email.trim().toLowerCase();
        const user = await User.findOne({ email: normalizedEmail });

        if (!user) {
            return res.status(401).json({ message: "Invalid email or password." });
        }

        if (user.isActive === false) {
            return res.status(403).json({ message: "Your account has been deactivated. Contact an administrator." });
        }

        const isMatch = await bcrypt.compare(password, user.passwordHash);
        if (!isMatch) {
            return res.status(401).json({ message: "Invalid email or password." });
        }

        const token = signToken(user);

        let provider = null;
        if (user.role === "provider") {
            provider = await findProviderForUser(user._id);
        }

        return res.json({
            message: "Login successful.",
            token,
            user: serializeUser(user),
            provider
        });
    } catch (error) {
        return res.status(error.statusCode || 500).json({ message: error.message || "Login failed." });
    }
}

async function getMe(req, res) {
    try {
        const user = await User.findById(req.user.userId).select("-passwordHash -resetTokenHash -resetTokenExpiresAt");
        if (!user) {
            return res.status(404).json({ message: "User not found." });
        }

        let provider = null;
        if (user.role === "provider") {
            provider = await findProviderForUser(user._id);
        }

        return res.json({ user: serializeUser(user), provider });
    } catch (error) {
        return res.status(500).json({ message: error.message });
    }
}

async function updateProfile(req, res) {
    try {
        const user = await User.findById(req.user.userId);
        if (!user) {
            return res.status(404).json({ message: "User not found." });
        }

        const { name, phone, city } = req.body;
        if (name !== undefined) {
            if (typeof name !== "string" || !name.trim()) {
                return res.status(400).json({ message: "Name cannot be empty." });
            }
            user.name = name.trim();
        }
        if (phone !== undefined) {
            if (typeof phone !== "string") {
                return res.status(400).json({ message: "Phone must be text." });
            }
            user.phone = phone.trim();
        }
        if (city !== undefined) {
            if (typeof city !== "string") {
                return res.status(400).json({ message: "City must be text." });
            }
            user.city = city.trim();
        }

        await user.save();

        return res.json({
            message: "Profile updated successfully.",
            user: serializeUser(user)
        });
    } catch (error) {
        return res.status(500).json({ message: error.message || "Failed to update profile." });
    }
}

async function changePassword(req, res) {
    try {
        const { currentPassword, newPassword } = req.body;
        if (typeof currentPassword !== "string" || typeof newPassword !== "string" || !currentPassword || !newPassword) {
            return res.status(400).json({ message: "Current password and new password are required." });
        }
        if (newPassword.length < 6) {
            return res.status(400).json({ message: "New password must be at least 6 characters long." });
        }

        const user = await User.findById(req.user.userId);
        if (!user) {
            return res.status(404).json({ message: "User not found." });
        }

        const isMatch = await bcrypt.compare(currentPassword, user.passwordHash);
        if (!isMatch) {
            return res.status(401).json({ message: "Current password is incorrect." });
        }

        const salt = await bcrypt.genSalt(10);
        user.passwordHash = await bcrypt.hash(newPassword, salt);
        await user.save();

        return res.json({ message: "Password changed successfully." });
    } catch (error) {
        return res.status(500).json({ message: error.message || "Failed to change password." });
    }
}

async function forgotPassword(req, res) {
    try {
        const { email } = req.body;
        if (typeof email !== "string" || !email.trim()) {
            return res.status(400).json({ message: "Please provide your registered email address." });
        }

        const normalizedEmail = email.trim().toLowerCase();
        const user = await User.findOne({ email: normalizedEmail });

        // Always return generic response so account enumeration is prevented
        const genericMessage = "If an account exists for that email, password reset instructions have been prepared.";
        if (!user || user.isActive === false) {
            return res.json({ message: genericMessage });
        }

        const rawToken = crypto.randomBytes(24).toString("hex");
        user.resetTokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
        user.resetTokenExpiresAt = new Date(Date.now() + 15 * 60 * 1000);
        await user.save();

        const response = { message: genericMessage };
        // Expose preview token only in non-production environments when SMTP is unconfigured
        if (process.env.NODE_ENV !== "production" && !process.env.VERCEL) {
            response.devResetToken = rawToken;
        }
        return res.json(response);
    } catch (error) {
        return res.status(500).json({ message: error.message || "Password reset request failed." });
    }
}

async function resetPassword(req, res) {
    try {
        const { token, newPassword } = req.body;
        if (typeof token !== "string" || typeof newPassword !== "string" || !token.trim() || !newPassword) {
            return res.status(400).json({ message: "Reset token and new password are required." });
        }
        if (newPassword.length < 6) {
            return res.status(400).json({ message: "Password must be at least 6 characters long." });
        }

        const tokenHash = crypto.createHash("sha256").update(token.trim()).digest("hex");
        const user = await User.findOne({
            resetTokenHash: tokenHash,
            resetTokenExpiresAt: { $gt: new Date() }
        });

        if (!user) {
            return res.status(400).json({ message: "Invalid or expired password reset token." });
        }

        const salt = await bcrypt.genSalt(10);
        user.passwordHash = await bcrypt.hash(newPassword, salt);
        user.resetTokenHash = null;
        user.resetTokenExpiresAt = null;
        await user.save();

        return res.json({ message: "Password reset successful. You can now log in with your new password." });
    } catch (error) {
        return res.status(500).json({ message: error.message || "Failed to reset password." });
    }
}

async function getFavourites(req, res) {
    try {
        const user = await User.findById(req.user.userId).populate({
            path: "favouriteProviders",
            match: { verified: true, verificationStatus: "approved" }
        });
        return res.json(user?.favouriteProviders || []);
    } catch (error) {
        return res.status(500).json({ message: error.message || "Failed to fetch favourites." });
    }
}

async function toggleFavourite(req, res) {
    try {
        const { providerId } = req.params;
        if (!isValidObjectIdString(providerId)) {
            return res.status(404).json({ message: "Provider Not Found" });
        }

        const provider = await Provider.findOne({
            _id: providerId,
            verified: true,
            verificationStatus: "approved"
        }).select("_id");
        if (!provider) {
            return res.status(404).json({ message: "Provider Not Found" });
        }

        const user = await User.findById(req.user.userId);
        if (!user) {
            return res.status(404).json({ message: "User not found." });
        }

        const currentIds = (user.favouriteProviders || []).map(id => id.toString());
        const exists = currentIds.includes(providerId);
        if (exists) {
            user.favouriteProviders = user.favouriteProviders.filter(id => id.toString() !== providerId);
        } else {
            user.favouriteProviders.push(provider._id);
        }
        await user.save();

        return res.json({
            isFavourite: !exists,
            favouriteProviders: user.favouriteProviders,
            message: exists ? "Removed from favourites." : "Added to favourites."
        });
    } catch (error) {
        return res.status(500).json({ message: error.message || "Failed to update favourites." });
    }
}

module.exports = {
    register,
    login,
    getMe,
    updateProfile,
    changePassword,
    forgotPassword,
    resetPassword,
    getFavourites,
    toggleFavourite
};
