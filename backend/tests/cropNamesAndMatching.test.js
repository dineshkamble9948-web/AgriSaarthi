import assert from "node:assert/strict";
import test from "node:test";
import { cropsMatch, normalizeCropKey } from "../utils/cropNames.js";
import { runFarmSimulation } from "../services/simulationService.js";
import { simulateFarm } from "../controllers/simulationController.js";

function createResponse() {
  return {
    statusCode: 200,
    body: null,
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

test("Crop name normalization avoids substring collisions and maps aliases explicitly", () => {
  assert.equal(normalizeCropKey("turmeric"), "turmeric");
  assert.notEqual(normalizeCropKey("turmeric"), "pigeonpea");

  assert.equal(normalizeCropKey("turnip"), null);

  assert.equal(normalizeCropKey("bajra"), "bajra");
  assert.notEqual(normalizeCropKey("bajra"), "ragi");
  assert.equal(normalizeCropKey("Pearl Millet"), "bajra");
  assert.equal(normalizeCropKey("Finger Millet"), "ragi");
  assert.equal(normalizeCropKey("Foxtail Millet"), "foxtail_millet");

  assert.equal(normalizeCropKey("Tur (Arhar)"), "pigeonpea");
  assert.equal(normalizeCropKey("Red Gram"), "pigeonpea");
  assert.equal(normalizeCropKey("Paddy"), "rice");
  assert.equal(normalizeCropKey("Bengal Gram"), "chickpea");
  assert.equal(normalizeCropKey("Jowar"), "sorghum");

  assert.equal(cropsMatch("turmeric", "pigeonpea"), false);
  assert.equal(cropsMatch("bajra", "ragi"), false);
  assert.equal(cropsMatch("Tur (Arhar)", "Red Gram"), true);
  assert.equal(cropsMatch("Paddy", "Rice"), true);
});

test("Simulator treats turmeric and bajra distinctly and throws 400 for unsupported crop turnip", () => {
  const sim1 = runFarmSimulation({
    district: "Raichur",
    area: 2,
    options: [{ crop: "Tur (Arhar)" }, { crop: "Paddy" }, { crop: "turmeric" }],
    irrigationMethod: "Drip",
    sowingMonth: "July"
  });

  assert.equal(sim1.results.length, 3);
  const byInput1 = Object.fromEntries(sim1.results.map(r => [r.crop, r]));
  assert.equal(byInput1["Tur (Arhar)"].cropKey, "pigeonpea");
  assert.equal(byInput1["Paddy"].cropKey, "rice");
  assert.equal(byInput1["turmeric"].cropKey, "turmeric");
  assert.notEqual(byInput1["turmeric"].costOfCultivation.total, byInput1["Tur (Arhar)"].costOfCultivation.total);

  const sim2 = runFarmSimulation({
    district: "Raichur",
    area: 2,
    options: [{ crop: "bajra" }, { crop: "Ragi" }],
    irrigationMethod: "Drip",
    sowingMonth: "July"
  });
  const byInput2 = Object.fromEntries(sim2.results.map(r => [r.crop, r]));
  assert.equal(byInput2["bajra"].cropKey, "bajra");
  assert.equal(byInput2["Ragi"].cropKey, "ragi");
  assert.notEqual(byInput2["bajra"].cropKey, byInput2["Ragi"].cropKey);
  assert.notEqual(byInput2["bajra"].costOfCultivation.total, byInput2["Ragi"].costOfCultivation.total);

  assert.throws(
    () => runFarmSimulation({ district: "Raichur", area: 2, options: [{ crop: "turnip" }] }),
    (err) => err?.statusCode === 400 && /unsupported crop/i.test(err.message)
  );
});

test("POST /api/simulate controller returns HTTP 400 for unsupported crops like turnip", async () => {
  const req = {
    body: {
      district: "Raichur",
      area: 2,
      options: [{ crop: "turnip" }],
      irrigationMethod: "Drip",
      sowingMonth: "July"
    }
  };
  const res = createResponse();
  await simulateFarm(req, res, (err) => {
    throw err;
  });

  assert.equal(res.statusCode, 400);
  assert.match(res.body?.message || "", /unsupported crop/i);
});
