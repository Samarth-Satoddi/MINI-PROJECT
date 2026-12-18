require("./config/env");
const express = require("express");
const mongoose = require("mongoose");
const { connectDB } = require("./config/db");
const { corsMiddleware, sanitizeInputs } = require("./middleware/security");
const { notFoundHandler, errorHandler } = require("./middleware/errorHandler");

const authRoutes = require("./routes/authRoutes");
const providerRoutes = require("./routes/providerRoutes");
const bookingRoutes = require("./routes/bookingRoutes");
const reviewRoutes = require("./routes/reviewRoutes");
const notificationRoutes = require("./routes/notificationRoutes");
const categoryRoutes = require("./routes/categoryRoutes");
const adminRoutes = require("./routes/adminRoutes");
const aiRoutes = require("./routes/aiRoutes");

const app = express();

app.use(corsMiddleware);
app.use(express.json({ limit: "1mb" }));
app.use(sanitizeInputs);

app.use("/api", async (req, res, next) => {
    try {
        await connectDB();
        next();
    } catch {
        return res.status(503).json({
            message: "Database is not connected"
        });
    }
});

app.get("/", async (req, res) => {
    try {
        await connectDB();
    } catch {
        // Handled cleanly below
    }
    const databaseConnected = mongoose.connection.readyState === 1;
    res.status(databaseConnected ? 200 : 503).json({
        status: databaseConnected ? "ready" : "database_disconnected"
    });
});

app.use("/api/auth", authRoutes);
app.use("/api/providers", providerRoutes);
app.use("/api/bookings", bookingRoutes);
app.use("/api/reviews", reviewRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/categories", categoryRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/ai", aiRoutes);

app.use("/api", notFoundHandler);
app.use(errorHandler);

module.exports = app;
