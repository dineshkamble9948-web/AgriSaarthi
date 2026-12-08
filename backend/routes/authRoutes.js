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
  googleAuthConfig,
  googleAuth,
  googleAuthStart,
  googleAuthCallback,
  googleAuthExchange
} from "../controllers/authController.js";

import protect from "../middleware/authMiddleware.js";
import { authLimiter } from "../middleware/securityMiddleware.js";

const router = express.Router();

router.post("/register", authLimiter, registerUser);

router.post("/login", authLimiter, loginUser);

router.post("/demo-login", authLimiter, demoLogin);

router.get("/google/config", googleAuthConfig);
router.post("/google", authLimiter, (req, res) => googleAuth(req, res));
router.get("/google/start", googleAuthStart);
router.get("/google/callback", googleAuthCallback);
router.post("/google/exchange", authLimiter, googleAuthExchange);

router.post("/logout", logoutUser);

router.get("/me", protect, getMe);

router.post("/location", protect, updateLocation);
router.put("/profile", protect, updateProfile);
router.patch("/profile", protect, updateProfile);

router.get("/reverse-geocode", reverseGeocodeEndpoint);

export default router;
