import rateLimit from "express-rate-limit";

/**
 * Strip MongoDB operator keys ($-prefixed or containing dots) cleanly without
 * reassigning req.query (which is a read-only getter in Express 5).
 */
function sanitizeValue(value) {
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      value[i] = sanitizeValue(value[i]);
    }
    return value;
  }
  if (value && typeof value === "object" && !Buffer.isBuffer(value)) {
    for (const key of Object.keys(value)) {
      if (key.startsWith("$") || key.includes(".")) {
        delete value[key];
      } else {
        value[key] = sanitizeValue(value[key]);
      }
    }
  }
  return value;
}

export const mongoSanitizeMiddleware = (req, res, next) => {
  if (req.body && typeof req.body === "object") {
    sanitizeValue(req.body);
  }
  if (req.params && typeof req.params === "object") {
    sanitizeValue(req.params);
  }
  if (req.query && typeof req.query === "object") {
    sanitizeValue(req.query);
  }
  next();
};

export const createGlobalLimiter = (maxRequests = 300) =>
  rateLimit({
    windowMs: 15 * 60 * 1000,
    max: maxRequests,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
      success: false,
      message: "Too many requests from this IP. Please try again in 15 minutes."
    }
  });

export const createAuthLimiter = (maxRequests = 10) =>
  rateLimit({
    windowMs: 15 * 60 * 1000,
    max: maxRequests,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
      success: false,
      message: "Too many authentication attempts. Please try again after 15 minutes."
    }
  });

export const globalLimiter = createGlobalLimiter(300);
export const authLimiter = createAuthLimiter(10);
