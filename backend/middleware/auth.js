const jwt = require("jsonwebtoken");
const User = require("../models/User");
const { safeKeyEquals } = require("../utils/validation");

function getOptionalAuthUser(req) {
    const authHeader = req.get("Authorization");
    if (!authHeader || !authHeader.startsWith("Bearer ")) return null;
    const token = authHeader.split(" ")[1];
    if (!token || !process.env.JWT_SECRET) return null;
    try {
        return jwt.verify(token, process.env.JWT_SECRET);
    } catch {
        return null;
    }
}

function signToken(user) {
    if (!process.env.JWT_SECRET) {
        const err = new Error("Authentication service is not configured.");
        err.statusCode = 503;
        throw err;
    }
    return jwt.sign(
        { userId: user._id.toString(), role: user.role },
        process.env.JWT_SECRET,
        { expiresIn: process.env.JWT_EXPIRES_IN || "7d" }
    );
}

async function requireAuth(req, res, next) {
    const authHeader = req.get("Authorization");

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return res.status(401).json({ message: "Authentication required. Please log in." });
    }

    const token = authHeader.split(" ")[1];

    if (!token) {
        return res.status(401).json({ message: "Token missing. Authentication required." });
    }

    if (!process.env.JWT_SECRET) {
        return res.status(503).json({ message: "Authentication service is not configured." });
    }

    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        const activeUser = await User.findById(decoded.userId).select("_id role email name isActive");
        if (!activeUser) {
            return res.status(401).json({ message: "Account no longer exists. Please log in again." });
        }
        if (activeUser.isActive === false) {
            return res.status(403).json({ message: "Your account has been deactivated. Contact an administrator." });
        }
        req.user = {
            ...decoded,
            userId: activeUser._id.toString(),
            role: activeUser.role,
            email: activeUser.email,
            name: activeUser.name
        };
        next();
    } catch (error) {
        if (error.name === "TokenExpiredError") {
            return res.status(401).json({ message: "Session expired. Please log in again." });
        }
        return res.status(401).json({ message: "Invalid authentication token." });
    }
}

function requireRole(...allowedRoles) {
    const flatRoles = allowedRoles.flat();
    return (req, res, next) => {
        if (!req.user) {
            return res.status(401).json({ message: "Authentication required." });
        }

        if (!flatRoles.includes(req.user.role)) {
            return res.status(403).json({
                message: `Forbidden. Only ${flatRoles.join(" or ")} accounts can access this resource.`
            });
        }

        next();
    };
}

async function requireAdmin(req, res, next) {
    const authHeader = req.get("Authorization");
    if (authHeader && authHeader.startsWith("Bearer ")) {
        const token = authHeader.split(" ")[1];
        if (token && process.env.JWT_SECRET) {
            try {
                const decoded = jwt.verify(token, process.env.JWT_SECRET);
                const user = await User.findById(decoded.userId).select("_id role email isActive");
                if (user && user.isActive !== false && user.role === "admin") {
                    req.user = { userId: user._id.toString(), role: "admin", email: user.email };
                    req.adminActor = {
                        actorUserId: user._id,
                        actorEmail: user.email,
                        authMethod: "jwt"
                    };
                    return next();
                }
                if (user && user.role !== "admin") {
                    return res.status(403).json({ message: "Forbidden. Administrator access required." });
                }
            } catch (err) {
                if (err.name === "TokenExpiredError") {
                    return res.status(401).json({ message: "Admin session expired. Please log in again." });
                }
                return res.status(401).json({ message: "Invalid admin authentication token." });
            }
        }
    }

    const adminApiKey = process.env.ADMIN_API_KEY;
    const providedKey = req.get("x-admin-key");

    if (providedKey) {
        if (!adminApiKey) {
            return res.status(503).json({ message: "Admin key authentication is not configured." });
        }
        if (!safeKeyEquals(providedKey, adminApiKey)) {
            return res.status(401).json({ message: "Unauthorized" });
        }
        req.adminActor = {
            actorUserId: null,
            actorEmail: "legacy-admin-key",
            authMethod: "admin-key"
        };
        return next();
    }

    if (!adminApiKey && !process.env.JWT_SECRET) {
        return res.status(503).json({ message: "Admin API is not configured" });
    }

    return res.status(401).json({ message: "Unauthorized" });
}

module.exports = {
    getOptionalAuthUser,
    signToken,
    requireAuth,
    requireRole,
    requireAdmin
};
