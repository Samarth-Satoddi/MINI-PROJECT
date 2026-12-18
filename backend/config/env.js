const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });

function validateEnvConfig() {
    const warnings = [];
    if (!process.env.MONGODB_URI) {
        warnings.push("MONGODB_URI is not set; database connection will fail until configured.");
    }
    if (!process.env.JWT_SECRET) {
        warnings.push("JWT_SECRET is not set; authentication tokens cannot be issued or verified.");
    }
    if (!process.env.ADMIN_API_KEY) {
        warnings.push("ADMIN_API_KEY is not set; legacy x-admin-key authentication is disabled.");
    }
    return warnings;
}

module.exports = {
    validateEnvConfig
};
