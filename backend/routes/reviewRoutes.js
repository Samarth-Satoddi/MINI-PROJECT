const express = require("express");
const reviewController = require("../controllers/reviewController");
const { requireAuth, requireRole } = require("../middleware/auth");

const router = express.Router();

router.put("/:id", requireAuth, requireRole("customer"), reviewController.editReview);
router.put("/:id/reply", requireAuth, requireRole("provider"), reviewController.replyToReview);
router.post("/:id/report", requireAuth, reviewController.reportReview);

module.exports = router;
