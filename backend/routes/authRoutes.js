const express = require("express");
const authController = require("../controllers/authController");
const { requireAuth } = require("../middleware/auth");
const { authLimiter } = require("../middleware/security");

const router = express.Router();

router.post("/register", authLimiter, authController.register);
router.post("/login", authLimiter, authController.login);
router.post("/forgot-password", authLimiter, authController.forgotPassword);
router.post("/reset-password", authLimiter, authController.resetPassword);
router.get("/me", requireAuth, authController.getMe);
router.put("/profile", requireAuth, authController.updateProfile);
router.put("/change-password", requireAuth, authController.changePassword);
router.get("/favourites", requireAuth, authController.getFavourites);
router.put("/favourites/:providerId", requireAuth, authController.toggleFavourite);

module.exports = router;
