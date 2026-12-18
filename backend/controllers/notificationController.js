const Notification = require("../models/Notification");
const { isValidObjectIdString } = require("../utils/validation");

async function listNotifications(req, res) {
    try {
        const notifications = await Notification.find({
            recipientUserId: req.user.userId
        }).sort({ createdAt: -1 }).limit(100);

        return res.json(notifications);
    } catch (error) {
        return res.status(500).json({ message: error.message || "Failed to fetch notifications." });
    }
}

async function getUnreadCount(req, res) {
    try {
        const count = await Notification.countDocuments({
            recipientUserId: req.user.userId,
            isRead: false
        });
        return res.json({ unreadCount: count });
    } catch (error) {
        return res.status(500).json({ message: error.message || "Failed to get unread notification count." });
    }
}

async function markNotificationRead(req, res) {
    try {
        if (!isValidObjectIdString(req.params.id)) {
            return res.status(404).json({ message: "Notification not found." });
        }
        const notification = await Notification.findById(req.params.id);
        if (!notification) {
            return res.status(404).json({ message: "Notification not found." });
        }

        if (notification.recipientUserId.toString() !== req.user.userId) {
            return res.status(403).json({ message: "Forbidden. You cannot modify notifications belonging to another account." });
        }

        notification.isRead = true;
        await notification.save();

        return res.json({
            message: "Notification marked as read.",
            notification
        });
    } catch (error) {
        return res.status(500).json({ message: error.message || "Failed to mark notification as read." });
    }
}

async function markAllNotificationsRead(req, res) {
    try {
        await Notification.updateMany(
            { recipientUserId: req.user.userId, isRead: false },
            { $set: { isRead: true } }
        );
        return res.json({ message: "All notifications marked as read." });
    } catch (error) {
        return res.status(500).json({ message: error.message || "Failed to mark all notifications as read." });
    }
}

async function deleteNotification(req, res) {
    try {
        if (!isValidObjectIdString(req.params.id)) {
            return res.status(404).json({ message: "Notification not found." });
        }
        const notification = await Notification.findById(req.params.id);
        if (!notification) {
            return res.status(404).json({ message: "Notification not found." });
        }

        if (notification.recipientUserId.toString() !== req.user.userId) {
            return res.status(403).json({ message: "Forbidden. You cannot delete notifications belonging to another account." });
        }

        await Notification.findByIdAndDelete(req.params.id);
        return res.json({ message: "Notification deleted successfully." });
    } catch (error) {
        return res.status(500).json({ message: error.message || "Failed to delete notification." });
    }
}

module.exports = {
    listNotifications,
    getUnreadCount,
    markNotificationRead,
    markAllNotificationsRead,
    deleteNotification
};
