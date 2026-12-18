const { validateEnvConfig } = require("./config/env");
const { connectDB } = require("./config/db");
const app = require("./app");

const warnings = validateEnvConfig();
if (warnings.length > 0 && process.env.NODE_ENV !== "test") {
    warnings.forEach(w => console.warn("[ENV WARNING]", w));
}

connectDB().catch(err => console.log("Initial DB connection warning:", err.message));

if (!process.env.VERCEL && require.main === module) {
    const PORT = process.env.PORT || 5000;
    app.listen(PORT, () => {
        console.log(`Server is running on port ${PORT}`);
    });
}

module.exports = app;
