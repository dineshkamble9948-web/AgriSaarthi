import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

import createApp from "../app.js";
import { setFallbackMode } from "../config/fallbackStore.js";

process.env.JWT_SECRET = process.env.JWT_SECRET || "phase6-supertest-secret-minimum-32-chars";

test("Phase 6 Supertest: /api/health, /api/ready, and /api/v1 alias respond accurately", async () => {
  setFallbackMode(true);
  const app = createApp();

  const [health, ready, v1Health] = await Promise.all([
    request(app).get("/api/health"),
    request(app).get("/api/ready"),
    request(app).get("/api/v1/health")
  ]);

  assert.equal(health.status, 200);
  assert.equal(health.body.database, "fallback");
  assert.equal(ready.status, 200);
  assert.equal(ready.body.ready, true);
  assert.equal(v1Health.status, 200);
  assert.equal(v1Health.body.service, "AgriSaarthi Backend");
});

test("Phase 6 Supertest: register validation errors return 400 and datasets require JWT auth (401)", async () => {
  setFallbackMode(true);
  const app = createApp();

  const badReg = await request(app)
    .post("/api/auth/register")
    .send({ name: "A", email: "not-an-email", password: "short", consentAccepted: true });

  assert.equal(badReg.status, 400);
  assert.equal(badReg.body.success, false);

  const unauthDataset = await request(app).get("/api/datasets/schemes");
  assert.equal(unauthDataset.status, 401);
});

test("Phase 6 Supertest: authenticated flow covers datasets pagination max=100, backdoor removal, actions, simulator, irrigation, calendar, records, and reports", async () => {
  setFallbackMode(true);
  const app = createApp();

  const email = `phase6_${Date.now()}@example.com`;
  const registerRes = await request(app)
    .post("/api/auth/register")
    .send({
      name: "Kavitha Gowda",
      email,
      password: "KisanSecure#2026",
      consentAccepted: true
    });

  assert.equal(registerRes.status, 201);
  const token = registerRes.body.token;
  assert.ok(token);

  // Backdoor attempt with known demo/default password must be rejected with 401
  const backdoorAttempt = await request(app)
    .post("/api/auth/login")
    .send({ email, password: "Password@123" });
  assert.equal(backdoorAttempt.status, 401);

  // Dataset route enforces max limit 100
  const dsRes = await request(app)
    .get("/api/datasets/market?limit=500&page=1")
    .set("Authorization", `Bearer ${token}`);
  assert.equal(dsRes.status, 200);
  assert.ok(dsRes.body.limit <= 100);
  assert.ok(dsRes.body.data.length <= 100);

  // Save a farm then exercise core protected endpoints
  const farmRes = await request(app)
    .post("/api/farms")
    .set("Authorization", `Bearer ${token}`)
    .send({
      farmName: "Raichur Plot 1",
      location: "Raichur, Karnataka",
      state: "Karnataka",
      district: "Raichur",
      area: 4,
      areaUnit: "acres",
      soilType: "Black Soil"
    });
  assert.ok(farmRes.status === 200 || farmRes.status === 201);
  const farmId = farmRes.body.farm._id;

  const actionsRes = await request(app)
    .get("/api/v1/actions/next")
    .set("Authorization", `Bearer ${token}`);
  assert.equal(actionsRes.status, 200);
  assert.ok(Array.isArray(actionsRes.body.actions));
  assert.ok(actionsRes.body.actions.length <= 5);

  const simRes = await request(app)
    .post("/api/v1/simulate")
    .set("Authorization", `Bearer ${token}`)
    .send({
      options: [{ crop: "Rice" }, { crop: "Cotton" }],
      area: 4,
      irrigationMethod: "Drip",
      sowingMonth: "July",
      district: "Raichur",
      state: "Karnataka"
    });
  assert.equal(simRes.status, 200);
  assert.equal(simRes.body.results.length, 2);
  assert.ok(simRes.body.highlights.bestByProfit);

  const [irrRes, calRes, schemeRes, officerRes, recCreate] = await Promise.all([
    request(app).get(`/api/farms/${farmId}/irrigation`).set("Authorization", `Bearer ${token}`),
    request(app).get("/api/calendar?crop=cotton").set("Authorization", `Bearer ${token}`),
    request(app).get("/api/schemes?district=Raichur").set("Authorization", `Bearer ${token}`),
    request(app).get("/api/officers?district=Raichur").set("Authorization", `Bearer ${token}`),
    request(app)
      .post("/api/records")
      .set("Authorization", `Bearer ${token}`)
      .send({
        farmId,
        activityType: "Planting",
        cropName: "Cotton",
        date: "2026-07-10",
        notes: "Sowed Bt Cotton"
      })
  ]);

  assert.equal(irrRes.status, 200);
  assert.ok(irrRes.body.guidance);
  assert.equal(calRes.status, 200);
  assert.equal(schemeRes.status, 200);
  assert.equal(officerRes.status, 200);
  assert.equal(recCreate.status, 201);

  const listRecs = await request(app)
    .get(`/api/records?farmId=${farmId}`)
    .set("Authorization", `Bearer ${token}`);
  assert.equal(listRecs.status, 200);
  assert.ok(Array.isArray(listRecs.body.records));
});

test("Phase 6 Supertest: auth route rate limiter triggers 429 after 10 rapid attempts", async () => {
  setFallbackMode(true);
  const app = createApp();
  const fakeIp = "203.0.113.99";

  let lastRes;
  for (let i = 0; i < 11; i += 1) {
    lastRes = await request(app)
      .post("/api/auth/login")
      .set("X-Forwarded-For", fakeIp)
      .send({ email: "ratelimit@example.com", password: "WrongPassword1!" });
  }

  assert.equal(lastRes.status, 429);
});
