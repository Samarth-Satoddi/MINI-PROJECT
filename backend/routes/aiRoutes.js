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

const aiChatLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    max: 20,
    prefix: "ai_chat",
    message: "Too many chat messages. Please wait a minute and try again."
});

router.post("/find-providers", aiFinderLimiter, aiController.findProviders);
router.post("/provider-chat", aiChatLimiter, aiController.providerChat);

module.exports = router;
