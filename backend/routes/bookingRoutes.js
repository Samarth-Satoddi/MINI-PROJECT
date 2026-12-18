const express = require("express");
const bookingController = require("../controllers/bookingController");
const { requireAuth, requireRole } = require("../middleware/auth");
const { bookingLimiter } = require("../middleware/security");

const router = express.Router();

router.get("/", requireAuth, bookingController.listBookings);
router.post("/", bookingLimiter, requireAuth, requireRole("customer"), bookingController.createBooking);
router.put("/:id/status", requireAuth, bookingController.updateBookingStatus);
router.put("/:id", requireAuth, bookingController.updateBooking);
router.delete("/:id", requireAuth, bookingController.deleteBooking);

module.exports = router;
