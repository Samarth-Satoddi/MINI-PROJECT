const express = require("express");
const providerController = require("../controllers/providerController");
const reviewController = require("../controllers/reviewController");
const { requireAuth, requireRole } = require("../middleware/auth");
const { providerCreateLimiter } = require("../middleware/security");

const router = express.Router();

router.get("/", providerController.listProviders);
router.get("/me", requireAuth, requireRole("provider"), providerController.getMyProviderProfile);
router.put("/me", requireAuth, requireRole("provider"), providerController.updateMyProviderProfile);
router.post("/me/recurring-availability", requireAuth, requireRole("provider"), providerController.saveRecurringAvailability);
router.get("/me/analytics", requireAuth, requireRole("provider"), providerController.getMyProviderAnalytics);

router.get("/:id", providerController.getProviderById);
router.post("/", providerCreateLimiter, providerController.createProvider);
router.put("/:id", requireAuth, requireRole("provider"), providerController.updateProvider);
router.delete("/:id", requireAuth, requireRole("provider"), providerController.deleteProvider);
router.get("/:id/availability", providerController.getProviderAvailability);
router.put("/:id/availability", requireAuth, requireRole("provider"), providerController.updateProviderAvailability);

router.get("/:id/reviews", reviewController.listProviderReviews);
router.post("/:id/reviews", requireAuth, requireRole("customer"), reviewController.createProviderReview);

module.exports = router;
