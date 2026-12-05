import assert from "node:assert/strict";
import test from "node:test";
import { validateSecurityConfig, createCorsOptions } from "../app.js";
import { detectImageFormatByMagicBytes } from "../controllers/diseaseController.js";
import { mongoSanitizeMiddleware } from "../middleware/securityMiddleware.js";
import connectDB from "../config/db.js";
import { isFallbackMode, setFallbackMode } from "../config/fallbackStore.js";

test("Phase 1 Security: validateSecurityConfig throws when JWT_SECRET is missing or < 32 chars in non-test env", (t) => {
  const prevEnv = process.env.NODE_ENV;
  const prevSecret = process.env.JWT_SECRET;
  t.after(() => {
    process.env.NODE_ENV = prevEnv;
    process.env.JWT_SECRET = prevSecret;
  });

  process.env.NODE_ENV = "production";
  delete process.env.JWT_SECRET;
  assert.throws(() => validateSecurityConfig(), /at least 32 characters/);

  process.env.JWT_SECRET = "too-short-secret";
  assert.throws(() => validateSecurityConfig(), /at least 32 characters/);

  process.env.JWT_SECRET = "a-very-secure-production-secret-at-least-32-characters";
  assert.doesNotThrow(() => validateSecurityConfig());
});

test("Phase 1 Security: production CORS blocks unlisted onrender.com and localhost origins", (t) => {
  const prevEnv = process.env.NODE_ENV;
  const prevClient = process.env.CLIENT_URL;
  t.after(() => {
    process.env.NODE_ENV = prevEnv;
    process.env.CLIENT_URL = prevClient;
  });

  process.env.NODE_ENV = "production";
  process.env.CLIENT_URL = "https://agrisaarthi.example.com";
  const corsOpts = createCorsOptions();

  let allowedResult;
  corsOpts.origin("https://agrisaarthi.example.com", (err, ok) => {
    allowedResult = { err, ok };
  });
  assert.equal(allowedResult.err, null);
  assert.equal(allowedResult.ok, true);

  let rogueRender;
  corsOpts.origin("https://evil-app.onrender.com", (err, ok) => {
    rogueRender = { err, ok };
  });
  assert.ok(rogueRender.err instanceof Error);

  let localOrigin;
  corsOpts.origin("http://localhost:5173", (err, ok) => {
    localOrigin = { err, ok };
  });
  assert.ok(localOrigin.err instanceof Error);
});

test("Phase 1 Security: connectDB throws in production when MONGO_URI is missing", async (t) => {
  const prevEnv = process.env.NODE_ENV;
  const prevMongo = process.env.MONGO_URI;
  const prevFallback = isFallbackMode();
  t.after(() => {
    process.env.NODE_ENV = prevEnv;
    if (prevMongo === undefined) delete process.env.MONGO_URI;
    else process.env.MONGO_URI = prevMongo;
    setFallbackMode(prevFallback);
  });

  process.env.NODE_ENV = "production";
  delete process.env.MONGO_URI;
  await assert.rejects(() => connectDB(), /MONGO_URI is required in production/);
});

test("Phase 1 Security: detectImageFormatByMagicBytes validates JPEG, PNG, WebP and rejects spoofed buffers", () => {
  assert.equal(detectImageFormatByMagicBytes(Buffer.from([0xff, 0xd8, 0xff, 0xe0])), "image/jpeg");
  assert.equal(
    detectImageFormatByMagicBytes(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00])),
    "image/png"
  );
  assert.equal(
    detectImageFormatByMagicBytes(Buffer.from("RIFF1234WEBP", "ascii")),
    "image/webp"
  );
  assert.equal(detectImageFormatByMagicBytes(Buffer.from("#!/bin/sh\necho hi")), null);
});

test("Phase 1 Security: mongoSanitizeMiddleware strips $ and dotted keys from body and query", () => {
  const req = {
    body: { email: { $ne: null }, nested: { "a.b": 1, safe: "ok" } },
    params: { "$where": "sleep(5)" },
    query: { "$gt": "0", district: "Raichur" }
  };
  let nextCalled = false;
  mongoSanitizeMiddleware(req, {}, () => {
    nextCalled = true;
  });
  assert.equal(nextCalled, true);
  assert.equal(req.body.email.$ne, undefined);
  assert.equal(req.body.nested["a.b"], undefined);
  assert.equal(req.body.nested.safe, "ok");
  assert.equal(req.params.$where, undefined);
  assert.equal(req.query.$gt, undefined);
  assert.equal(req.query.district, "Raichur");
});
