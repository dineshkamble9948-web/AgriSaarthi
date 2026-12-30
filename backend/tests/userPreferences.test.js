import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

import createApp from "../app.js";
import { setFallbackMode } from "../config/fallbackStore.js";

process.env.JWT_SECRET = process.env.JWT_SECRET || "user-prefs-test-secret-minimum-32-chars";

test("User Preferences: activeCrop and modulePreferences persist across logout and re-login", async () => {
  setFallbackMode(true);
  const app = createApp();
  const agent = request.agent(app);
  const email = `prefs_test_${Date.now()}@example.com`;
  const password = "StrongPassword#2026";

  // 1. Register user
  const regRes = await agent
    .post("/api/auth/register")
    .set("X-Requested-With", "AgriSaarthi")
    .send({ name: "Ramesh Patil", email, password });
  assert.equal(regRes.status, 201);
  assert.equal(regRes.body.user.activeCrop, "");
  assert.deepEqual(regRes.body.user.modulePreferences, {});

  // 2. Create a farm for the user
  const farmRes = await agent
    .post("/api/farms")
    .set("X-Requested-With", "AgriSaarthi")
    .send({
      farmName: "Tungabhadra Plot",
      location: "Raichur, Karnataka",
      state: "Karnataka",
      district: "Raichur",
      soilType: "Black Soil",
      area: 4.5,
      areaUnit: "acres"
    });
  assert.ok([200, 201].includes(farmRes.status));
  const farmId = farmRes.body.farm._id;

  // 3. Reject invalid module key
  const badKeyRes = await agent
    .patch("/api/auth/preferences")
    .set("X-Requested-With", "AgriSaarthi")
    .send({ module: "bad key!!", data: { foo: 1 } });
  assert.equal(badKeyRes.status, 400);

  // 4. Persist selected crop (Paddy) and module preferences
  const cropRes = await agent
    .patch("/api/auth/preferences")
    .set("X-Requested-With", "AgriSaarthi")
    .send({ activeCrop: "Paddy (Rice)", farmId });
  assert.equal(cropRes.status, 200);
  assert.equal(cropRes.body.activeCrop, "Paddy (Rice)");
  assert.equal(cropRes.body.farm.currentCrop, "Paddy (Rice)");
  assert.equal(cropRes.body.farm.primaryCrop, "Paddy (Rice)");

  const simRes = await agent
    .patch("/api/auth/preferences")
    .set("X-Requested-With", "AgriSaarthi")
    .send({
      module: "whatIfSimulator",
      data: { area: "4.5", irrigationMethod: "Drip", priceShockPercent: 12 }
    });
  assert.equal(simRes.status, 200);
  assert.equal(simRes.body.modulePreferences.whatIfSimulator.area, "4.5");

  // 5. Logout and sign back in on a fresh agent
  const logoutRes = await agent
    .post("/api/auth/logout")
    .set("X-Requested-With", "AgriSaarthi");
  assert.equal(logoutRes.status, 200);

  const freshAgent = request.agent(app);
  const loginRes = await freshAgent
    .post("/api/auth/login")
    .set("X-Requested-With", "AgriSaarthi")
    .send({ email, password });
  assert.equal(loginRes.status, 200);
  assert.equal(loginRes.body.user.activeCrop, "Paddy (Rice)");
  assert.equal(loginRes.body.user.modulePreferences.whatIfSimulator.area, "4.5");

  // 6. /api/auth/me and /api/farms also return persisted crop and module settings
  const meRes = await freshAgent.get("/api/auth/me");
  assert.equal(meRes.status, 200);
  assert.equal(meRes.body.user.activeCrop, "Paddy (Rice)");
  assert.equal(meRes.body.user.modulePreferences.whatIfSimulator.priceShockPercent, 12);

  const farmsRes = await freshAgent.get("/api/farms");
  assert.equal(farmsRes.status, 200);
  assert.equal(farmsRes.body.farms[0].currentCrop, "Paddy (Rice)");
  assert.equal(farmsRes.body.farms[0].primaryCrop, "Paddy (Rice)");
});
