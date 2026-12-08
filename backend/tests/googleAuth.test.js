import assert from "node:assert/strict";
import test from "node:test";
import {
  googleAuth,
  googleAuthConfig,
  googleAuthExchange,
  issueGoogleExchangeCodeForTest,
  verifyGoogleIdToken
} from "../controllers/authController.js";
import { isFallbackMode, setFallbackMode } from "../config/fallbackStore.js";

function createResponse() {
  return {
    statusCode: 200,
    cookies: [],
    body: null,
    cookie(name, value, options) {
      this.cookies.push({ name, value, options });
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    }
  };
}

test("Google Auth: config reflects GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET availability", () => {
  const prevId = process.env.GOOGLE_CLIENT_ID;
  const prevSecret = process.env.GOOGLE_CLIENT_SECRET;

  delete process.env.GOOGLE_CLIENT_ID;
  delete process.env.GOOGLE_CLIENT_SECRET;
  const offRes = createResponse();
  googleAuthConfig({}, offRes);
  assert.equal(offRes.body.enabled, false);
  assert.equal(offRes.body.oauthRedirectEnabled, false);

  process.env.GOOGLE_CLIENT_ID = "client-123.apps.googleusercontent.com";
  process.env.GOOGLE_CLIENT_SECRET = "secret-xyz";
  const onRes = createResponse();
  googleAuthConfig({}, onRes);
  assert.equal(onRes.body.enabled, true);
  assert.equal(onRes.body.clientId, "client-123.apps.googleusercontent.com");
  assert.equal(onRes.body.oauthRedirectEnabled, true);

  if (prevId === undefined) delete process.env.GOOGLE_CLIENT_ID; else process.env.GOOGLE_CLIENT_ID = prevId;
  if (prevSecret === undefined) delete process.env.GOOGLE_CLIENT_SECRET; else process.env.GOOGLE_CLIENT_SECRET = prevSecret;
});

test("Google Auth: verifies Google ID token audience and email_verified cleanly", async (t) => {
  const prevId = process.env.GOOGLE_CLIENT_ID;
  t.after(() => {
    if (prevId === undefined) delete process.env.GOOGLE_CLIENT_ID; else process.env.GOOGLE_CLIENT_ID = prevId;
  });

  delete process.env.GOOGLE_CLIENT_ID;
  await assert.rejects(() => verifyGoogleIdToken("tok"), (e) => e.statusCode === 503);

  process.env.GOOGLE_CLIENT_ID = "expected-aud.apps.googleusercontent.com";
  await assert.rejects(() => verifyGoogleIdToken(""), (e) => e.statusCode === 400);

  await assert.rejects(
    () => verifyGoogleIdToken("bad-aud", async () => ({
      data: { aud: "wrong-aud", email: "farmer@gmail.com", sub: "g-1", email_verified: "true" }
    })),
    (e) => e.statusCode === 401 && /audience/i.test(e.message)
  );

  await assert.rejects(
    () => verifyGoogleIdToken("unverified", async () => ({
      data: { aud: "expected-aud.apps.googleusercontent.com", email: "farmer@gmail.com", sub: "g-1", email_verified: "false" }
    })),
    (e) => e.statusCode === 401
  );

  const valid = await verifyGoogleIdToken("good-token", async () => ({
    data: {
      aud: "expected-aud.apps.googleusercontent.com",
      email: "Dinesh@gmail.com",
      name: "Dinesh Kamble",
      sub: "google-sub-99",
      email_verified: "true"
    }
  }));
  assert.equal(valid.email, "dinesh@gmail.com");
  assert.equal(valid.sub, "google-sub-99");
  assert.equal(valid.name, "Dinesh Kamble");
});

test("Google Auth Controller: logs in / provisions Google user and enforces single-use code exchange", async (t) => {
  const prevFallback = isFallbackMode();
  const prevSecret = process.env.JWT_SECRET;
  const prevBearer = process.env.ENABLE_BEARER_AUTH;
  setFallbackMode(true);
  process.env.JWT_SECRET = "test-jwt-secret-at-least-32-chars-long";
  process.env.ENABLE_BEARER_AUTH = "true";
  t.after(() => {
    setFallbackMode(prevFallback);
    if (prevSecret === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = prevSecret;
    if (prevBearer === undefined) delete process.env.ENABLE_BEARER_AUTH; else process.env.ENABLE_BEARER_AUTH = prevBearer;
  });

  const res = createResponse();
  await googleAuth(
    { body: { credential: "valid-id-token" } },
    res,
    {
      verifyFn: async () => ({
        sub: "sub-farmer-101",
        email: "googlefarmer@gmail.com",
        name: "Google Farmer"
      })
    }
  );

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.success, true);
  assert.equal(res.body.user.email, "googlefarmer@gmail.com");
  assert.ok(res.body.token);

  const code = issueGoogleExchangeCodeForTest({ user: res.body.user, token: res.body.token });
  const exRes1 = createResponse();
  googleAuthExchange({ body: { code } }, exRes1);
  assert.equal(exRes1.statusCode, 200);
  assert.equal(exRes1.body.user.email, "googlefarmer@gmail.com");

  const exResReplay = createResponse();
  googleAuthExchange({ body: { code } }, exResReplay);
  assert.equal(exResReplay.statusCode, 401);
});
