function notFoundHandler(req, res) {
    res.status(404).json({ message: "API route not found." });
}

function errorHandler(err, req, res, next) {
    if (res.headersSent) {
        return next(err);
    }

    if (err.type === "entity.too.large") {
        return res.status(413).json({ message: "Request payload is too large." });
    }

    if (err.name === "SyntaxError" && err.status === 400) {
        return res.status(400).json({ message: "Invalid JSON request body." });
    }

    if (err.name === "CastError") {
        return res.status(404).json({ message: "Requested resource was not found." });
    }

    if (err.code === 11000) {
        return res.status(409).json({ message: "A conflicting record already exists." });
    }

    if (err.name === "ValidationError") {
        return res.status(400).json({ message: err.message || "Validation failed." });
    }

    const status = err.statusCode || err.status || 500;
    const message = status >= 500 && process.env.NODE_ENV === "production"
        ? "An unexpected server error occurred."
        : (err.message || "An unexpected server error occurred.");

    return res.status(status).json({ message });
}

module.exports = {
    notFoundHandler,
    errorHandler
};
