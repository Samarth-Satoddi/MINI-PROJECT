const express = require("express");
const adminController = require("../controllers/adminController");
const { requireAdmin } = require("../middleware/auth");
const { authLimiter, adminLimiter } = require("../middleware/security");

const router = express.Router();

router.post("/login", authLimiter, adminController.adminLogin);
router.post("/verify", adminLimiter, requireAdmin, adminController.verifyAdmin);

router.get("/stats", adminLimiter, requireAdmin, adminController.getAdminStats);
router.get("/providers", adminLimiter, requireAdmin, adminController.listAdminProviders);
router.put("/providers/:id/verification", adminLimiter, requireAdmin, adminController.updateProviderVerification);
router.patch("/providers/:id/verification", adminLimiter, requireAdmin, adminController.updateProviderVerification);

router.patch("/providers/:id/approve", adminLimiter, requireAdmin, (req, res) => {
    req.body = { ...req.body, status: "approved" };
    return adminController.updateProviderVerification(req, res);
});
router.patch("/providers/:id/reject", adminLimiter, requireAdmin, (req, res) => {
    req.body = { ...req.body, status: "rejected" };
    return adminController.updateProviderVerification(req, res);
});
router.patch("/providers/:id/suspend", adminLimiter, requireAdmin, (req, res) => {
    req.body = { ...req.body, status: "suspended" };
    return adminController.updateProviderVerification(req, res);
});
router.patch("/providers/:id/reactivate", adminLimiter, requireAdmin, (req, res) => {
    req.body = { ...req.body, status: "approved" };
    return adminController.updateProviderVerification(req, res);
});

router.get("/customers", adminLimiter, requireAdmin, adminController.listCustomers);
router.patch("/customers/:id/status", adminLimiter, requireAdmin, adminController.updateCustomerStatus);

router.get("/bookings", adminLimiter, requireAdmin, adminController.listAdminBookings);
router.get("/export/providers", adminLimiter, requireAdmin, adminController.exportProvidersCsv);
router.get("/export/bookings", adminLimiter, requireAdmin, adminController.exportBookingsCsv);

router.get("/reviews", adminLimiter, requireAdmin, adminController.listAdminReviews);
router.patch("/reviews/:id/moderate", adminLimiter, requireAdmin, adminController.moderateReview);

router.get("/categories", adminLimiter, requireAdmin, adminController.listAdminCategories);
router.post("/categories", adminLimiter, requireAdmin, adminController.createAdminCategory);
router.patch("/categories/:id", adminLimiter, requireAdmin, adminController.toggleAdminCategory);

router.get("/logs", adminLimiter, requireAdmin, adminController.listAdminLogs);

module.exports = router;
