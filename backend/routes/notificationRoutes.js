const express = require("express");
const notificationController = require("../controllers/notificationController");
const { requireAuth } = require("../middleware/auth");

const router = express.Router();

router.get("/", requireAuth, notificationController.listNotifications);
router.get("/unread-count", requireAuth, notificationController.getUnreadCount);
router.patch("/read-all", requireAuth, notificationController.markAllNotificationsRead);
router.put("/read-all", requireAuth, notificationController.markAllNotificationsRead);
router.patch("/:id/read", requireAuth, notificationController.markNotificationRead);
router.put("/:id/read", requireAuth, notificationController.markNotificationRead);
router.delete("/:id", requireAuth, notificationController.deleteNotification);

module.exports = router;
