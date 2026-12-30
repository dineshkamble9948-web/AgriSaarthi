import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import Farm from "../models/Farm.js";
import {
  createUser,
  findUserByEmail,
  findUserById,
  isFallbackMode,
  updateUserLocation,
  updateUserProfile,
  updateUserModulePreferences,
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
        longitude: user.longitude ?? null,
        activeCrop: user.activeCrop || "",
        modulePreferences: user.modulePreferences || {}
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
        longitude: user.longitude ?? null,
        activeCrop: user.activeCrop || "",
        modulePreferences: user.modulePreferences || {}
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
        longitude: user.longitude ?? null,
        activeCrop: user.activeCrop || "",
        modulePreferences: user.modulePreferences || {}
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
    const freshUser = isFallbackMode()
      ? findUserById(req.user._id)
      : await User.findById(req.user._id);
    const user = freshUser || req.user;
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
        activeCrop: user.activeCrop || "",
        modulePreferences: user.modulePreferences || {},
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


export const updateUserPreferencesEndpoint = async (req, res) => {
  try {
    const body = req.body || {};
    const activeCrop = body.activeCrop !== undefined ? String(body.activeCrop || "").trim().slice(0, 80) : undefined;
    const farmId = body.farmId ? String(body.farmId).trim() : "";
    const moduleKey = body.module !== undefined ? String(body.module || "").trim() : "";
    const data = body.data;

    if (moduleKey && !/^[a-zA-Z0-9_-]{1,40}$/.test(moduleKey)) {
      return res.status(400).json({ success: false, message: "Invalid module preference key." });
    }
    if (moduleKey && (data === null || typeof data !== "object" || Array.isArray(data))) {
      return res.status(400).json({ success: false, message: "Preference data must be a plain object." });
    }
    if (data && JSON.stringify(data).length > 25000) {
      return res.status(400).json({ success: false, message: "Preference payload exceeds allowed size." });
    }

    let updatedUser = null;
    let updatedFarm = null;

    if (isFallbackMode()) {
      const result = updateUserModulePreferences(req.user._id, {
        ...(activeCrop !== undefined ? { activeCrop } : {}),
        ...(farmId ? { farmId } : {}),
        ...(moduleKey ? { module: moduleKey, data } : {})
      });
      updatedUser = result.user;
      updatedFarm = result.farm;
    } else {
      const setFields = {};
      if (activeCrop !== undefined) setFields.activeCrop = activeCrop;
      if (moduleKey && data) setFields[`modulePreferences.${moduleKey}`] = data;

      if (Object.keys(setFields).length > 0) {
        updatedUser = await User.findByIdAndUpdate(
          req.user._id,
          { $set: setFields },
          { new: true }
        );
      } else {
        updatedUser = await User.findById(req.user._id);
      }

      if (activeCrop !== undefined) {
        const filter = farmId && /^[a-f\d]{24}$/i.test(farmId)
          ? { _id: farmId, owner: req.user._id }
          : { owner: req.user._id };
        const targetFarm = await Farm.findOne(filter).sort({ createdAt: 1 });
        if (targetFarm) {
          targetFarm.currentCrop = activeCrop;
          targetFarm.primaryCrop = activeCrop;
          updatedFarm = await targetFarm.save();
        }
      }
    }

    if (!updatedUser) {
      return res.status(404).json({ success: false, message: "User not found." });
    }

    return res.status(200).json({
      success: true,
      activeCrop: updatedUser.activeCrop || "",
      modulePreferences: updatedUser.modulePreferences || {},
      user: {
        id: updatedUser._id || updatedUser.id,
        name: updatedUser.name,
        email: updatedUser.email,
        activeCrop: updatedUser.activeCrop || "",
        modulePreferences: updatedUser.modulePreferences || {}
      },
      ...(updatedFarm ? { farm: updatedFarm } : {})
    });
  } catch (error) {
    logger.error({ err: error?.message || String(error) }, "Update preferences error:");
    return res.status(500).json({
      success: false,
      message: "Could not save user preferences."
    });
  }
};
