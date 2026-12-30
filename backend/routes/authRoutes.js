import express from "express";

import {
  registerUser,
  loginUser,
  logoutUser,
  demoLogin,
  getMe,
  updateLocation,
  updateProfile,
  reverseGeocodeEndpoint,
  updateUserPreferencesEndpoint
} from "../controllers/authController.js";

import protect from "../middleware/authMiddleware.js";
import { authLimiter } from "../middleware/securityMiddleware.js";

const router = express.Router();

router.post("/register", authLimiter, registerUser);

router.post("/login", authLimiter, loginUser);

router.post("/demo-login", authLimiter, demoLogin);

router.post("/logout", logoutUser);

router.get("/me", protect, getMe);

router.post("/location", protect, updateLocation);
router.put("/profile", protect, updateProfile);
router.patch("/profile", protect, updateProfile);
router.put("/preferences", protect, updateUserPreferencesEndpoint);
router.patch("/preferences", protect, updateUserPreferencesEndpoint);

router.get("/reverse-geocode", reverseGeocodeEndpoint);

export default router;
