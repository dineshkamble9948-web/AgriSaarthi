import { randomBytes } from "node:crypto";
import axios from "axios";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import Farm from "../models/Farm.js";
import {
  createUser,
  findUserByEmail,
  isFallbackMode,
  updateUserLocation,
  updateUserProfile,
  getFarmByOwner,
  createFarmEntry
} from "../config/fallbackStore.js";
import { reverseGeocode } from "../services/reverseGeocodeService.js";
import {
  registerSchema,
  loginSchema,
  locationUpdateSchema,
  profileUpdateSchema,
  formatZodError
} from "../validators/schemas.js";
import {
  AUTH_COOKIE_NAME,
  getAuthCookieOptions,
  getClearAuthCookieOptions,
  isBearerAuthEnabled
} from "../middleware/authMiddleware.js";

import logger from "../utils/logger.js";
const generateToken = (userId) => {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error("JWT_SECRET environment variable is not configured.");
  }
  return jwt.sign(
    { id: userId },
    secret,
    { expiresIn: process.env.JWT_EXPIRES_IN || "1d" }
  );
};

export const isStrongPassword = (password) => {
  if (typeof password !== "string") return false;
  if (password.length < 8) return false;
  const hasUpper = /[A-Z]/.test(password);
  const hasLower = /[a-z]/.test(password);
  const hasNumber = /[0-9]/.test(password);
  const hasSpecial = /[^A-Za-z0-9]/.test(password);
  const isOnlyNumbers = /^[0-9]+$/.test(password);
  const isOnlyAlphabets = /^[A-Za-z]+$/.test(password);

  return hasUpper && hasLower && hasNumber && hasSpecial && !isOnlyNumbers && !isOnlyAlphabets;
};

const ensureDemoFarm = async (userId) => {
  if (isFallbackMode()) {
    let farm = getFarmByOwner(userId);
    if (!farm) {
      createFarmEntry(userId, {
        farmName: "Model Demo Farm",
        location: "Raichur Rural",
        state: "Karnataka",
        district: "Raichur",
        village: "Raichur",
        area: 2.5,
        areaUnit: "acres",
        soilType: "Black",
        latitude: 16.205,
        longitude: 77.355
      });
    }
  } else {
    try {
      let farm = await Farm.findOne({ owner: userId });
      if (!farm) {
        await Farm.create({
          owner: userId,
          farmName: "Model Demo Farm",
          location: "Raichur Rural",
          state: "Karnataka",
          district: "Raichur",
          village: "Raichur",
          area: 2.5,
          areaUnit: "acres",
          soilType: "Black",
          latitude: 16.205,
          longitude: 77.355
        });
      }
    } catch (e) {
      logger.warn({ err: e.message }, "Could not auto-create demo farm:");
    }
  }
};

let demoUserCreation;

const getDemoUser = async () => {
  if (!demoUserCreation) {
    demoUserCreation = (async () => {
      const email = "demo@agrisaarthi.local";
      const existingUser = isFallbackMode()
        ? findUserByEmail(email)
        : await User.findOne({ email });

      if (existingUser) {
        await ensureDemoFarm(existingUser._id || existingUser.id);
        return existingUser;
      }

      const randomPassword = randomBytes(24).toString("hex");
      const userData = {
        name: "AgriSaarthi Demo",
        email,
        password: await bcrypt.hash(randomPassword, 12),
        state: "Karnataka",
        district: "Raichur",
        city: "Raichur",
        village: "Raichur Rural",
        pincode: "584101",
        latitude: 16.205,
        longitude: 77.355
      };

      let createdUser = null;
      if (isFallbackMode()) {
        createdUser = createUser(userData);
      } else {
        try {
          createdUser = await User.create(userData);
        } catch (error) {
          if (error.code !== 11000) {
            throw error;
          }
          createdUser = await User.findOne({ email });
        }
      }

      if (createdUser) {
        await ensureDemoFarm(createdUser._id || createdUser.id);
      }

      return createdUser;
    })().finally(() => {
      demoUserCreation = null;
    });
  }

  return demoUserCreation;
};

const sendAuthSession = (res, { statusCode = 200, message, token, user }) => {
  if (typeof res.cookie === "function") {
    res.cookie(AUTH_COOKIE_NAME, token, getAuthCookieOptions());
  }
  const payload = {
    success: true,
    message,
    user,
    ...(isBearerAuthEnabled() ? { token } : {})
  };
  return res.status(statusCode).json(payload);
};

export const logoutUser = (req, res) => {
  if (typeof res.clearCookie === "function") {
    res.clearCookie(AUTH_COOKIE_NAME, getClearAuthCookieOptions());
  }
  return res.status(200).json({
    success: true,
    message: "Logged out successfully"
  });
};

export const demoLogin = async (req, res) => {
  if (process.env.NODE_ENV === "production" || process.env.ENABLE_DEMO_LOGIN !== "true") {
    return res.status(404).json({
      success: false,
      message: "Demo login is unavailable"
    });
  }

  try {
    const user = await getDemoUser();
    const token = generateToken(user._id || user.id);

    return sendAuthSession(res, {
      statusCode: 200,
      message: "Demo login successful",
      token,
      user: {
        id: user._id || user.id,
        name: user.name,
        email: user.email,
        role: user.role || "farmer",
        state: user.state || "Karnataka",
        district: user.district || "Raichur",
        village: user.village || "",
        city: user.city || "Raichur",
        pincode: user.pincode || "584101",
        latitude: user.latitude ?? null,
        longitude: user.longitude ?? null
      }
    });
  } catch (error) {
    logger.error({ err: error?.message || String(error) }, "Demo login error:");
    return res.status(500).json({
      success: false,
      message: "Demo login failed"
    });
  }
};

export const registerUser = async (req, res) => {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: formatZodError(parsed.error)
      });
    }

    const { name: cleanName, email: normalizedEmail, password } = parsed.data;

    let existingUser = null;

    if (isFallbackMode()) {
      existingUser = findUserByEmail(normalizedEmail);
    } else {
      existingUser = await User.findOne({ email: normalizedEmail });
    }

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "An account with this email already exists"
      });
    }

    const hashedPassword = await bcrypt.hash(String(password), 12);

    let user;

    if (isFallbackMode()) {
      user = createUser({
        name: cleanName,
        email: normalizedEmail,
        password: hashedPassword
      });
    } else {
      user = await User.create({
        name: cleanName,
        email: normalizedEmail,
        password: hashedPassword
      });
    }

    const token = generateToken(user._id || user.id);

    return sendAuthSession(res, {
      statusCode: 201,
      message: "Account created successfully",
      token,
      user: {
        id: user._id || user.id,
        name: user.name,
        email: user.email,
        role: user.role || "farmer",
        state: user.state || "",
        district: user.district || "",
        village: user.village || "",
        city: user.city || "",
        pincode: user.pincode || "",
        latitude: user.latitude ?? null,
        longitude: user.longitude ?? null
      }
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Email is already registered"
      });
    }

    logger.error({ err: error?.message || String(error) }, "Registration error:");
    return res.status(500).json({
      success: false,
      message: "Registration failed"
    });
  }
};

export const loginUser = async (req, res) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: formatZodError(parsed.error)
      });
    }

    const { email: normalizedEmail, password } = parsed.data;

    let user = null;

    if (isFallbackMode()) {
      user = findUserByEmail(normalizedEmail);
    } else {
      user = await User.findOne({ email: normalizedEmail }).select("+password");
    }

    if (!user || !user.password) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password"
      });
    }

    const isMatch = await bcrypt.compare(String(password), user.password);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password"
      });
    }

    const token = generateToken(user._id || user.id);

    return sendAuthSession(res, {
      statusCode: 200,
      message: "Login successful",
      token,
      user: {
        id: user._id || user.id,
        name: user.name,
        email: user.email,
        role: user.role || "farmer",
        state: user.state || "",
        district: user.district || "",
        village: user.village || "",
        city: user.city || "",
        pincode: user.pincode || "",
        latitude: user.latitude ?? null,
        longitude: user.longitude ?? null
      }
    });
  } catch (error) {
    logger.error({ err: error?.message || String(error) }, "Login error:");
    return res.status(500).json({
      success: false,
      message: "Login failed"
    });
  }
};

export const getMe = async (req, res) => {
  try {
    const user = req.user;
    return res.json({
      success: true,
      user: {
        id: user._id || user.id,
        name: user.name,
        email: user.email,
        role: user.role || "farmer",
        phoneNumber: user.phoneNumber || "",
        preferredLanguage: user.preferredLanguage || "en",
        state: user.state || "",
        district: user.district || "",
        taluk: user.taluk || "",
        village: user.village || "",
        city: user.city || "",
        pincode: user.pincode || "",
        farmLocation: user.farmLocation || "",
        latitude: user.latitude ?? null,
        longitude: user.longitude ?? null,
        totalLandArea: user.totalLandArea ?? 0,
        farmingHistory: user.farmingHistory || []
      }
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Could not fetch profile"
    });
  }
};

export const updateLocation = async (req, res) => {
  try {
    const parsed = locationUpdateSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: formatZodError(parsed.error)
      });
    }

    const { state, district, taluk, village, city, pincode, farmLocation, latitude, longitude } = parsed.data;

    const locationPayload = {
      state: String(state || "").trim(),
      district: String(district || "").trim(),
      taluk: String(taluk || "").trim(),
      village: String(village || "").trim(),
      city: String(city || "").trim(),
      pincode: String(pincode || "").trim(),
      farmLocation: String(farmLocation || "").trim(),
      latitude: latitude ?? null,
      longitude: longitude ?? null
    };

    let updatedUser;
    if (isFallbackMode()) {
      updatedUser = updateUserLocation(req.user._id, locationPayload);
      const farm = getFarmByOwner(req.user._id);
      if (farm) {
        Object.assign(farm, {
          ...locationPayload,
          location: locationPayload.farmLocation || locationPayload.village || locationPayload.city || farm.location
        });
      }
    } else {
      updatedUser = await User.findByIdAndUpdate(
        req.user._id,
        locationPayload,
        { new: true, runValidators: true }
      );
      await Farm.findOneAndUpdate(
        { owner: req.user._id },
        {
          ...locationPayload,
          ...(locationPayload.farmLocation || locationPayload.village || locationPayload.city
            ? { location: locationPayload.farmLocation || locationPayload.village || locationPayload.city }
            : {})
        }
      );
    }

    return res.status(200).json({
      success: true,
      message: "Your location has been detected and saved successfully!",
      user: {
        id: updatedUser._id || updatedUser.id,
        name: updatedUser.name,
        email: updatedUser.email,
        role: updatedUser.role || "farmer",
        ...locationPayload
      }
    });
  } catch (error) {
    logger.error({ err: error?.message || String(error) }, "Location update error:");
    return res.status(500).json({
      success: false,
      message: "Could not save location details."
    });
  }
};

export const updateProfile = async (req, res) => {
  try {
    const parsed = profileUpdateSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: formatZodError(parsed.error)
      });
    }

    const {
      name,
      phoneNumber,
      preferredLanguage,
      state,
      district,
      taluk,
      village,
      city,
      pincode,
      farmLocation,
      latitude,
      longitude,
      totalLandArea,
      farmingHistory
    } = parsed.data;

    const profilePayload = {
      ...(name !== undefined ? { name } : {}),
      ...(phoneNumber !== undefined ? { phoneNumber } : {}),
      ...(preferredLanguage !== undefined ? { preferredLanguage } : {}),
      ...(state !== undefined ? { state } : {}),
      ...(district !== undefined ? { district } : {}),
      ...(taluk !== undefined ? { taluk } : {}),
      ...(village !== undefined ? { village } : {}),
      ...(city !== undefined ? { city } : {}),
      ...(pincode !== undefined ? { pincode } : {}),
      ...(farmLocation !== undefined ? { farmLocation } : {}),
      ...(latitude !== undefined && latitude !== null ? { latitude } : {}),
      ...(longitude !== undefined && longitude !== null ? { longitude } : {}),
      ...(totalLandArea !== undefined ? { totalLandArea } : {}),
      ...(Array.isArray(farmingHistory) ? { farmingHistory } : {})
    };

    let updatedUser;
    if (isFallbackMode()) {
      updatedUser = updateUserProfile(req.user._id, profilePayload);
    } else {
      updatedUser = await User.findByIdAndUpdate(
        req.user._id,
        profilePayload,
        { new: true, runValidators: true }
      );
    }

    if (!updatedUser) {
      return res.status(404).json({ success: false, message: "User profile not found." });
    }

    return res.status(200).json({
      success: true,
      message: "Farmer profile updated successfully!",
      user: {
        id: updatedUser._id || updatedUser.id,
        name: updatedUser.name,
        email: updatedUser.email,
        role: updatedUser.role || "farmer",
        phoneNumber: updatedUser.phoneNumber || "",
        preferredLanguage: updatedUser.preferredLanguage || "en",
        state: updatedUser.state || "",
        district: updatedUser.district || "",
        taluk: updatedUser.taluk || "",
        village: updatedUser.village || "",
        city: updatedUser.city || "",
        pincode: updatedUser.pincode || "",
        farmLocation: updatedUser.farmLocation || "",
        latitude: updatedUser.latitude ?? null,
        longitude: updatedUser.longitude ?? null,
        totalLandArea: updatedUser.totalLandArea ?? 0,
        farmingHistory: updatedUser.farmingHistory || []
      }
    });
  } catch (error) {
    logger.error({ err: error?.message || String(error) }, "Profile update error:");
    return res.status(500).json({
      success: false,
      message: "Could not update farmer profile."
    });
  }
};

export const reverseGeocodeEndpoint = async (req, res) => {
  try {
    const { latitude, longitude } = req.query;
    if (!latitude || !longitude) {
      return res.status(400).json({
        success: false,
        message: "Provide both latitude and longitude query parameters."
      });
    }
    const result = await reverseGeocode(latitude, longitude);
    return res.status(200).json(result);
  } catch (error) {
    return res.status(400).json({
      success: false,
      message: error.message
    });
  }
};


const googleExchangeCodes = new Map();

const serializeAuthUser = (user) => ({
  id: user._id || user.id,
  name: user.name,
  email: user.email,
  role: user.role || "farmer",
  state: user.state || "",
  district: user.district || "",
  village: user.village || "",
  city: user.city || "",
  pincode: user.pincode || "",
  latitude: user.latitude ?? null,
  longitude: user.longitude ?? null
});

const findOrCreateGoogleUser = async ({ email, name, googleId }) => {
  const normalizedEmail = String(email || "").trim().toLowerCase();
  const cleanName = String(name || normalizedEmail.split("@")[0] || "Farmer").trim().slice(0, 80);

  if (isFallbackMode()) {
    let existing = findUserByEmail(normalizedEmail);
    if (!existing) {
      const randomPassword = randomBytes(32).toString("hex");
      existing = createUser({
        name: cleanName.length >= 2 ? cleanName : `${cleanName} Farmer`,
        email: normalizedEmail,
        password: await bcrypt.hash(randomPassword, 10),
        googleId,
        authProvider: "google"
      });
    } else if (!existing.googleId && googleId) {
      existing.googleId = googleId;
    }
    return existing;
  }

  let user = await User.findOne({ email: normalizedEmail });
  if (!user) {
    const randomPassword = randomBytes(32).toString("hex");
    user = await User.create({
      name: cleanName.length >= 2 ? cleanName : `${cleanName} Farmer`,
      email: normalizedEmail,
      password: await bcrypt.hash(randomPassword, 12),
      googleId: googleId || "",
      authProvider: "google"
    });
  } else if (!user.googleId && googleId) {
    user.googleId = googleId;
    await user.save();
  }
  return user;
};

export const verifyGoogleIdToken = async (credential, httpGet = axios.get) => {
  const expectedClientId = String(process.env.GOOGLE_CLIENT_ID || "").trim();
  if (!expectedClientId) {
    const err = new Error("Google Sign-In is not configured on the server yet (missing GOOGLE_CLIENT_ID).");
    err.statusCode = 503;
    throw err;
  }

  const tokenStr = String(credential || "").trim();
  if (!tokenStr) {
    const err = new Error("Google credential token is required.");
    err.statusCode = 400;
    throw err;
  }

  let response;
  try {
    response = await httpGet("https://oauth2.googleapis.com/tokeninfo", {
      params: { id_token: tokenStr },
      timeout: 8000
    });
  } catch {
    const err = new Error("Could not verify Google credential token.");
    err.statusCode = 401;
    throw err;
  }

  const data = response?.data || {};
  const aud = String(data.aud || "").trim();
  const email = String(data.email || "").trim().toLowerCase();
  const sub = String(data.sub || "").trim();
  const emailVerified = data.email_verified === true || data.email_verified === "true";

  if (!email || !sub || !emailVerified) {
    const err = new Error("Google account email is missing or not verified.");
    err.statusCode = 401;
    throw err;
  }

  if (aud !== expectedClientId) {
    const err = new Error("Google token audience mismatch.");
    err.statusCode = 401;
    throw err;
  }

  return {
    sub,
    email,
    name: String(data.name || data.given_name || email.split("@")[0]).trim()
  };
};

const getAllowedFrontendOrigins = () => {
  const configured = String(process.env.CLIENT_URL || "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
  const origins = [
    ...configured,
    "http://localhost:5173",
    "http://127.0.0.1:5173"
  ]
    .filter(Boolean)
    .map((u) => {
      try {
        return new URL(String(u).trim()).origin;
      } catch {
        return null;
      }
    })
    .filter(Boolean);
  return new Set(origins);
};

const resolveSafeFrontendOrigin = (requestedOrigin) => {
  const allowed = getAllowedFrontendOrigins();
  if (requestedOrigin) {
    try {
      const parsed = new URL(String(requestedOrigin).trim()).origin;
      if (allowed.has(parsed)) return parsed;
    } catch {
      // ignore invalid origin
    }
  }
  return Array.from(allowed)[0] || "http://localhost:5173";
};

export const googleAuthConfig = (req, res) => {
  const clientId = String(process.env.GOOGLE_CLIENT_ID || "").trim();
  const clientSecret = String(process.env.GOOGLE_CLIENT_SECRET || "").trim();
  return res.status(200).json({
    success: true,
    enabled: Boolean(clientId),
    clientId,
    oauthRedirectEnabled: Boolean(clientId && clientSecret)
  });
};

export const googleAuth = async (req, res, { verifyFn = verifyGoogleIdToken } = {}) => {
  try {
    const { credential } = req.body || {};
    const profile = await verifyFn(credential);
    const user = await findOrCreateGoogleUser({
      email: profile.email,
      name: profile.name,
      googleId: profile.sub
    });
    const token = generateToken(user._id || user.id);

    return sendAuthSession(res, {
      statusCode: 200,
      message: "Signed in with Google successfully",
      token,
      user: serializeAuthUser(user)
    });
  } catch (error) {
    if (error?.statusCode) {
      return res.status(error.statusCode).json({
        success: false,
        message: error.message
      });
    }
    logger.error({ err: error?.message || String(error) }, "Google Sign-In error:");
    return res.status(500).json({
      success: false,
      message: "Google Sign-In failed"
    });
  }
};

export const googleAuthStart = (req, res) => {
  const clientId = String(process.env.GOOGLE_CLIENT_ID || "").trim();
  const clientSecret = String(process.env.GOOGLE_CLIENT_SECRET || "").trim();
  const safeFrontend = resolveSafeFrontendOrigin(req.query?.redirect);

  if (!clientId || !clientSecret) {
    return res.redirect(`${safeFrontend}/login?google_error=${encodeURIComponent("Google OAuth is not configured on the server.")}`);
  }

  const secret = process.env.JWT_SECRET;
  const callbackUrl = `${req.protocol}://${req.get("host")}/api/auth/google/callback`;
  const state = jwt.sign(
    { nonce: randomBytes(12).toString("hex"), redirectOrigin: safeFrontend, callbackUrl },
    secret,
    { expiresIn: "10m" }
  );

  const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authUrl.searchParams.set("client_id", clientId);
  authUrl.searchParams.set("redirect_uri", callbackUrl);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("scope", "openid email profile");
  authUrl.searchParams.set("prompt", "select_account");
  authUrl.searchParams.set("state", state);

  return res.redirect(authUrl.toString());
};

export const googleAuthCallback = async (req, res) => {
  const { code, state, error: oauthError } = req.query || {};
  let redirectOrigin = resolveSafeFrontendOrigin(null);
  let callbackUrl = `${req.protocol}://${req.get("host")}/api/auth/google/callback`;

  try {
    const decodedState = jwt.verify(String(state || ""), process.env.JWT_SECRET);
    if (decodedState?.redirectOrigin) {
      redirectOrigin = resolveSafeFrontendOrigin(decodedState.redirectOrigin);
    }
    if (decodedState?.callbackUrl) {
      callbackUrl = decodedState.callbackUrl;
    }
  } catch {
    return res.redirect(`${redirectOrigin}/login?google_error=${encodeURIComponent("Invalid or expired Google login state. Please try again.")}`);
  }

  if (oauthError || !code) {
    return res.redirect(`${redirectOrigin}/login?google_error=${encodeURIComponent("Google sign-in was cancelled or denied.")}`);
  }

  try {
    const clientId = String(process.env.GOOGLE_CLIENT_ID || "").trim();
    const clientSecret = String(process.env.GOOGLE_CLIENT_SECRET || "").trim();
    const tokenRes = await axios.post(
      "https://oauth2.googleapis.com/token",
      new URLSearchParams({
        code: String(code),
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: callbackUrl,
        grant_type: "authorization_code"
      }).toString(),
      {
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        timeout: 10000
      }
    );

    const idToken = tokenRes.data?.id_token;
    const profile = await verifyGoogleIdToken(idToken);
    const user = await findOrCreateGoogleUser({
      email: profile.email,
      name: profile.name,
      googleId: profile.sub
    });

    const authToken = generateToken(user._id || user.id);
    const serializedUser = serializeAuthUser(user);

    if (typeof res.cookie === "function") {
      res.cookie(AUTH_COOKIE_NAME, authToken, getAuthCookieOptions());
    }

    const oneTimeCode = randomBytes(24).toString("hex");
    googleExchangeCodes.set(oneTimeCode, {
      token: authToken,
      user: serializedUser,
      expiresAt: Date.now() + 60 * 1000
    });

    return res.redirect(`${redirectOrigin}/login?google_code=${oneTimeCode}`);
  } catch (err) {
    logger.error({ err: err?.message || String(err) }, "Google OAuth callback error:");
    return res.redirect(`${redirectOrigin}/login?google_error=${encodeURIComponent("Could not complete Google authentication.")}`);
  }
};

export const issueGoogleExchangeCodeForTest = ({ user, token }) => {
  const code = randomBytes(16).toString("hex");
  googleExchangeCodes.set(code, { user, token, expiresAt: Date.now() + 60 * 1000 });
  return code;
};

export const googleAuthExchange = (req, res) => {
  const code = String(req.body?.code || "").trim();
  if (!code) {
    return res.status(400).json({ success: false, message: "Exchange code is required." });
  }

  const record = googleExchangeCodes.get(code);
  googleExchangeCodes.delete(code);

  if (!record || record.expiresAt < Date.now()) {
    return res.status(401).json({ success: false, message: "Google sign-in code is invalid or expired." });
  }

  return sendAuthSession(res, {
    statusCode: 200,
    message: "Signed in with Google successfully",
    token: record.token,
    user: record.user
  });
};
