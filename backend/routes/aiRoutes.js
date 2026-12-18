const express = require("express");
const aiController = require("../controllers/aiController");
const { createRateLimiter } = require("../middleware/security");

const router = express.Router();

const aiFinderLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    max: 15,
    prefix: "ai_finder",
    message: "Too many AI searches. Please wait a minute and try again."
});

router.post("/find-providers", aiFinderLimiter, aiController.findProviders);

module.exports = router;
