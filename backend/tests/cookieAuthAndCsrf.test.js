import test from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import request from "supertest";

import createApp from "../app.js";
import { setFallbackMode } from "../config/fallbackStore.js";
import { getAuthCookieOptions } from "../middleware/authMiddleware.js";

process.env.JWT_SECRET = process.env.JWT_SECRET || "cookie-csrf-test-secret-minimum-32-chars";

test("Cookie Auth: production uses SameSite=None Secure HttpOnly, dev/test uses SameSite=Lax HttpOnly", (t) => {
  const prevEnv = process.env.NODE_ENV;
  t.after(() => {
    process.env.NODE_ENV = prevEnv;
  });

  process.env.NODE_ENV = "development";
  const devOpts = getAuthCookieOptions();
  assert.equal(devOpts.httpOnly, true);
  assert.equal(devOpts.sameSite, "lax");
  assert.equal(devOpts.secure, false);

  process.env.NODE_ENV = "production";
  const prodOpts = getAuthCookieOptions();
  assert.equal(prodOpts.httpOnly, true);
  assert.equal(prodOpts.sameSite, "none");
  assert.equal(prodOpts.secure, true);
});

test("Cookie Auth: logout clears cookie, expired cookie returns 401, missing CSRF header returns 403, and Bearer is gated by ENABLE_BEARER_AUTH", async (t) => {
  setFallbackMode(true);
  const prevBearer = process.env.ENABLE_BEARER_AUTH;
  delete process.env.ENABLE_BEARER_AUTH;
  t.after(() => {
    if (prevBearer === undefined) delete process.env.ENABLE_BEARER_AUTH;
    else process.env.ENABLE_BEARER_AUTH = prevBearer;
  });

  const app = createApp();
  const agent = request.agent(app);
  const email = `cookie_csrf_${Date.now()}@example.com`;

  // 1. Register sets httpOnly cookie & omits token from JSON when ENABLE_BEARER_AUTH is unset
  const regRes = await agent
    .post("/api/auth/register")
    .send({ name: "Suresh Rao", email, password: "StrongPassword#2026" });
  assert.equal(regRes.status, 201);
  assert.equal(regRes.body.token, undefined);
  const setCookies = regRes.headers["set-cookie"] || [];
  assert.ok(setCookies.some((c) => c.includes("agrisaarthi_auth=") && c.includes("HttpOnly")));

  // 2. GET /api/auth/me derives user from httpOnly cookie
  const meRes = await agent.get("/api/auth/me");
  assert.equal(meRes.status, 200);
  assert.equal(meRes.body.user.email, email);

  // 3. State-changing route WITHOUT CSRF header must return 403
  const missingCsrfRes = await agent
    .post("/api/simulate")
    .send({ options: [{ crop: "Cotton" }], area: 1, irrigationMethod: "Drip", sowingMonth: "June" });
  assert.equal(missingCsrfRes.status, 403);
  assert.match(missingCsrfRes.body.message || "", /CSRF/i);

  const missingCsrfLogout = await agent.post("/api/auth/logout");
  assert.equal(missingCsrfLogout.status, 403);

  // 4. Logout WITH CSRF header clears cookie and subsequent /api/auth/me returns 401
  const logoutRes = await agent
    .post("/api/auth/logout")
    .set("X-Requested-With", "AgriSaarthi");
  assert.equal(logoutRes.status, 200);
  assert.ok((logoutRes.headers["set-cookie"] || []).some((c) => c.startsWith("agrisaarthi_auth=;")));

  const afterLogoutMe = await agent.get("/api/auth/me");
  assert.equal(afterLogoutMe.status, 401);

  // 5. Expired cookie returns 401
  const expiredToken = jwt.sign({ id: regRes.body.user.id }, process.env.JWT_SECRET, { expiresIn: "-10s" });
  const expiredRes = await request(app)
    .get("/api/auth/me")
    .set("Cookie", `agrisaarthi_auth=${expiredToken}`);
  assert.equal(expiredRes.status, 401);

  // 6. Bearer header is rejected when ENABLE_BEARER_AUTH is not true, and accepted when true
  const validToken = jwt.sign({ id: regRes.body.user.id }, process.env.JWT_SECRET, { expiresIn: "1h" });
  const bearerBlocked = await request(app)
    .get("/api/auth/me")
    .set("Authorization", `Bearer ${validToken}`);
  assert.equal(bearerBlocked.status, 401);

  process.env.ENABLE_BEARER_AUTH = "true";
  const bearerAllowed = await request(app)
    .get("/api/auth/me")
    .set("Authorization", `Bearer ${validToken}`);
  assert.equal(bearerAllowed.status, 200);
});

test("Cookie Auth: Render runtime automatically enables cross-site Bearer fallback unless ENABLE_BEARER_AUTH=false", async (t) => {
  setFallbackMode(true);
  const prevBearer = process.env.ENABLE_BEARER_AUTH;
  const prevRender = process.env.RENDER;
  delete process.env.ENABLE_BEARER_AUTH;
  process.env.RENDER = "true";
  t.after(() => {
    if (prevBearer === undefined) delete process.env.ENABLE_BEARER_AUTH;
    else process.env.ENABLE_BEARER_AUTH = prevBearer;
    if (prevRender === undefined) delete process.env.RENDER;
    else process.env.RENDER = prevRender;
  });

  const app = createApp();
  const email = `render_bearer_${Date.now()}@example.com`;
  const regRes = await request(app)
    .post("/api/auth/register")
    .send({ name: "Render Farmer", email, password: "StrongPassword#2026" });

  assert.equal(regRes.status, 201);
  assert.ok(regRes.body.token, "Render runtime should return session token alongside httpOnly cookie");

  const meRes = await request(app)
    .get("/api/auth/me")
    .set("Authorization", `Bearer ${regRes.body.token}`);
  assert.equal(meRes.status, 200);
  assert.equal(meRes.body.user.email, email);

  process.env.ENABLE_BEARER_AUTH = "false";
  const blockedRes = await request(app)
    .get("/api/auth/me")
    .set("Authorization", `Bearer ${regRes.body.token}`);
  assert.equal(blockedRes.status, 401);
});
