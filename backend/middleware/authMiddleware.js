import jwt from "jsonwebtoken";
import User from "../models/User.js";
import { isFallbackMode, findUserById } from "../config/fallbackStore.js";

export const AUTH_COOKIE_NAME = "agrisaarthi_auth";

export function parseCookies(cookieHeader = "") {
  const cookies = {};
  if (!cookieHeader || typeof cookieHeader !== "string") return cookies;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = decodeURIComponent(part.slice(0, idx).trim());
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    if (key) cookies[key] = val;
  }
  return cookies;
}

export function getAuthCookieOptions() {
  const isProduction = process.env.NODE_ENV === "production";
  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? "none" : "lax",
    path: "/",
    maxAge: 24 * 60 * 60 * 1000
  };
}

export function getClearAuthCookieOptions() {
  const isProduction = process.env.NODE_ENV === "production";
  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? "none" : "lax",
    path: "/"
  };
}

export function isBearerAuthEnabled() {
  const explicit = process.env.ENABLE_BEARER_AUTH;
  if (explicit === "true") return true;
  if (explicit === "false") return false;
  // On Render cross-site deployments (*.onrender.com static site + web service),
  // browsers often block third-party cookies across subdomains. Automatically enable
  // Bearer header fallback on Render unless explicitly disabled with ENABLE_BEARER_AUTH=false.
  return process.env.RENDER === "true";
}

const protect = async (req, res, next) => {
  try {
    const cookies = parseCookies(req.headers.cookie);
    let token = cookies[AUTH_COOKIE_NAME] || null;

    if (!token && isBearerAuthEnabled()) {
      const authHeader = req.headers.authorization;
      if (authHeader && authHeader.startsWith("Bearer ")) {
        token = authHeader.split(" ")[1];
      }
    }

    if (!token) {
      return res.status(401).json({
        success: false,
        message: "Authentication required"
      });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    let user = null;

    if (isFallbackMode()) {
      user = findUserById(decoded.id);
    } else {
      user = await User.findById(decoded.id);
    }

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "User no longer exists"
      });
    }

    req.user = {
      _id: user._id || user.id,
      id: user._id || user.id,
      name: user.name,
      email: user.email,
      role: user.role || "farmer"
    };

    next();
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: "Invalid or expired token"
    });
  }
};

export default protect;
