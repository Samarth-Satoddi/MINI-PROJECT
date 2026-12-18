const AdminLog = require("../models/AdminLog");

async function recordAdminAction(req, { action, targetType = "", targetId = "", details = "" }) {
    try {
        const actor = req?.adminActor || {};
        await AdminLog.create({
            actorUserId: actor.actorUserId || null,
            actorEmail: actor.actorEmail || "legacy-admin-key",
            authMethod: actor.authMethod || "admin-key",
            action,
            targetType,
            targetId: targetId ? String(targetId) : "",
            details: String(details || "").slice(0, 500)
        });
    } catch (error) {
        console.error("Failed to record admin log:", error.message);
    }
}

module.exports = {
    recordAdminAction
};
