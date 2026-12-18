const { findProvidersWithAi, chatWithProviderAssistant } = require("../services/aiService");

async function findProviders(req, res) {
    try {
        const rawMessage = req.body?.message;
        if (typeof rawMessage !== "string" || !rawMessage.trim()) {
            return res.status(400).json({ message: "Please enter a short description of the service you need." });
        }
        if (rawMessage.trim().length > 300) {
            return res.status(400).json({ message: "Your message must be 300 characters or fewer." });
        }

        const userCity = typeof req.body?.city === "string" ? req.body.city.trim() : "";
        const result = await findProvidersWithAi({ message: rawMessage.trim(), userCity });
        return res.json(result);
    } catch (error) {
        return res.status(error.statusCode || 500).json({
            message: error.message || "Unable to search providers right now."
        });
    }
}

async function providerChat(req, res) {
    try {
        const { providerId, message, history } = req.body || {};
        if (typeof providerId !== "string" || !providerId.trim()) {
            return res.status(400).json({ message: "A valid provider ID is required." });
        }
        if (typeof message !== "string" || !message.trim()) {
            return res.status(400).json({ message: "Please enter a message." });
        }
        if (message.trim().length > 400) {
            return res.status(400).json({ message: "Your message must be 400 characters or fewer." });
        }

        const result = await chatWithProviderAssistant({
            providerId: providerId.trim(),
            message: message.trim(),
            history
        });
        return res.json(result);
    } catch (error) {
        return res.status(error.statusCode || 500).json({
            message: error.message || "Unable to respond right now."
        });
    }
}

module.exports = {
    findProviders,
    providerChat
};
