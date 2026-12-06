import assert from "node:assert/strict";
import test from "node:test";
import bcrypt from "bcryptjs";
import { demoLogin, loginUser, registerUser } from "../controllers/authController.js";
import { findUserByEmail, setFallbackMode } from "../config/fallbackStore.js";

const setDemoTestEnvironment = (t, { enableDemo = "true" } = {}) => {
  const previousNodeEnv = process.env.NODE_ENV;
  const previousJwtSecret = process.env.JWT_SECRET;
  const previousEnableDemo = process.env.ENABLE_DEMO_LOGIN;

  process.env.NODE_ENV = "test";
  process.env.JWT_SECRET = "demo-test-secret-minimum-32-characters-long";
  if (enableDemo === undefined) {
    delete process.env.ENABLE_DEMO_LOGIN;
  } else {
    process.env.ENABLE_DEMO_LOGIN = enableDemo;
  }
  setFallbackMode(true);

  t.after(() => {
    if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousNodeEnv;

    if (previousJwtSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousJwtSecret;

    if (previousEnableDemo === undefined) delete process.env.ENABLE_DEMO_LOGIN;
    else process.env.ENABLE_DEMO_LOGIN = previousEnableDemo;

    setFallbackMode(false);
  });
};

const createResponse = () => ({
  statusCode: 200,
  body: null,
  cookies: {},
  cookie(name, val, options) {
    this.cookies[name] = { val, options };
    return this;
  },
  status(code) {
    this.statusCode = code;
    return this;
  },
  json(payload) {
    this.body = payload;
    return this;
  }
});

test("demo login works only when ENABLE_DEMO_LOGIN is true and uses random password", async (t) => {
  setDemoTestEnvironment(t, { enableDemo: "true" });

  const firstResponse = createResponse();
  await demoLogin({}, firstResponse);

  assert.equal(firstResponse.statusCode, 200);
  assert.equal(firstResponse.body.user.email, "demo@agrisaarthi.local");
  assert.ok(firstResponse.cookies.agrisaarthi_auth?.val);
  assert.equal(firstResponse.cookies.agrisaarthi_auth?.options?.httpOnly, true);

  const demoUser = findUserByEmail("demo@agrisaarthi.local");
  assert.ok(demoUser);
  const previousHash = demoUser.password;

  // Demo user must NOT accept hardcoded backdoor passwords
  const isHardcodedMatch = await bcrypt.compare("Password@123", previousHash);
  assert.equal(isHardcodedMatch, false);

  const secondResponse = createResponse();
  await demoLogin({}, secondResponse);

  assert.equal(secondResponse.statusCode, 200);
  assert.equal(secondResponse.body.user.id, firstResponse.body.user.id);
  // Existing demo user's hash must NEVER be reset on subsequent calls
  assert.equal(findUserByEmail("demo@agrisaarthi.local").password, previousHash);
});

test("demo login is unavailable when ENABLE_DEMO_LOGIN is not true or in production", async (t) => {
  setDemoTestEnvironment(t, { enableDemo: "false" });
  const disabledResponse = createResponse();
  await demoLogin({}, disabledResponse);
  assert.equal(disabledResponse.statusCode, 404);

  process.env.ENABLE_DEMO_LOGIN = "true";
  process.env.NODE_ENV = "production";
  const productionResponse = createResponse();
  await demoLogin({}, productionResponse);
  assert.equal(productionResponse.statusCode, 404);
});

test("removed backdoor: logging in with Password@123 or demo1234 for another user returns 401 and keeps hash intact", async (t) => {
  setDemoTestEnvironment(t, { enableDemo: "true" });

  const regRes = createResponse();
  await registerUser({
    body: {
      name: "Genuine Farmer",
      email: "genuine@farmer.example",
      password: "RealStrong#Password99"
    }
  }, regRes);
  assert.equal(regRes.statusCode, 201);

  const storedUser = findUserByEmail("genuine@farmer.example");
  const originalHash = storedUser.password;

  for (const badPass of ["Password@123", "demo1234", "password@123"]) {
    const loginRes = createResponse();
    await loginUser({
      body: {
        email: "genuine@farmer.example",
        password: badPass
      }
    }, loginRes);
    assert.equal(loginRes.statusCode, 401);
    assert.equal(loginRes.body.success, false);
    assert.equal(findUserByEmail("genuine@farmer.example").password, originalHash);
  }
});
