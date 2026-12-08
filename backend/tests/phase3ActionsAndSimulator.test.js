import assert from "node:assert/strict";
import test from "node:test";
import { generateNextBestActions } from "../services/nextBestActionService.js";
import { runFarmSimulation } from "../services/simulationService.js";
import { simulateFarm } from "../controllers/simulationController.js";
import { getNextBestActions } from "../controllers/actionController.js";
import { createUser, createFarmEntry, isFallbackMode, setFallbackMode } from "../config/fallbackStore.js";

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

test("Phase 3 Actions Engine: prioritizes rain delay, disease risk, soil pH, and ranks max 5 actions", () => {
  const result = generateNextBestActions({
    farm: { farmName: "Test Farm", district: "Raichur", location: "Raichur", soilType: "Black", currentCrop: "Cotton" },
    weather: {
      cacheHit: false,
      current: { temperatureC: 27, humidityPercent: 88, windSpeedKph: 22 },
      daily: [
        { date: "2026-12-06", precipitationProbabilityPercent: 80, rainfallMm: 14, condition: { description: "Rain" } },
        { date: "2026-12-07", precipitationProbabilityPercent: 40, rainfallMm: 2 }
      ]
    },
    soilAssessment: {
      source: "SoilGrids",
      soilParameters: { ph: { value: 5.1 } }
    },
    cropCycles: [
      {
        cropName: "Cotton",
        sowingDate: new Date(Date.now() - 105 * 86400000).toISOString(),
        expectedHarvestDate: new Date(Date.now() + 8 * 86400000).toISOString(),
        currentStage: "Maturity"
      }
    ]
  });

  assert.ok(result.actions.length >= 3 && result.actions.length <= 5);
  assert.equal(result.actions[0].priority, "high");
  for (const act of result.actions) {
    assert.ok(act.id && act.title && act.reason && act.dueBy && Array.isArray(act.evidence) && act.source);
  }
  assert.ok(result.actions.some((a) => a.id === "defer-irrigation-rain"));
  assert.ok(result.actions.some((a) => a.id === "disease-scouting-humidity"));
  assert.ok(result.signals?.weather?.available === true);
  assert.ok(result.actions.every((a) => a.actionPath && a.actionLabel));
});

test("Phase 3 Actions Controller: GET /api/actions/next returns actions for authenticated user", async (t) => {
  const prevFallback = isFallbackMode();
  setFallbackMode(true);
  t.after(() => setFallbackMode(prevFallback));

  const user = createUser({ name: "Action Farmer", email: "actions@test.local", password: "hashed-password" });
  const farm = createFarmEntry(user._id, {
    farmName: "Action Farm",
    location: "Raichur",
    district: "Raichur",
    state: "Karnataka",
    area: 2.5,
    areaUnit: "acres",
    soilType: "Black"
  });

  const res = createResponse();
  await getNextBestActions({ user: { _id: user._id }, query: { farmId: farm._id } }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.success, true);
  assert.ok(Array.isArray(res.body.actions) && res.body.actions.length > 0);
  assert.ok(res.body.actions.length <= 5);
});

test("Phase 3 What-If Simulator: compares up to 3 crops and returns yield, water, disease, price, profit & highlights", () => {
  const output = runFarmSimulation({
    options: [
      { crop: "Cotton" },
      { crop: "Rice" },
      { crop: "Chickpea" }
    ],
    area: 3,
    irrigationMethod: "Drip",
    sowingMonth: "June",
    district: "Raichur"
  });

  assert.equal(output.success, true);
  assert.equal(output.results.length, 3);
  for (const r of output.results) {
    assert.ok(r.expectedYield.totalMeanQtl > 0);
    assert.ok(r.expectedYield.totalMaxQtl >= r.expectedYield.totalMinQtl);
    assert.ok(r.waterNeed.cropEtcMm > 0);
    assert.ok(r.diseaseRisk.score >= 0 && r.diseaseRisk.score <= 100);
    assert.ok(Array.isArray(r.diseaseRisk.drivers) && r.diseaseRisk.drivers.length > 0);
    assert.ok(r.expectedPrice.meanPerQtl > 0);
    assert.ok(typeof r.expectedProfit === "number");
    assert.ok(typeof r.roiPercent === "number");
  }
  assert.ok(output.highlights.bestByProfit);
  assert.ok(output.highlights.bestByLowestWater);
  assert.ok(output.highlights.bestByLowestRisk);
  assert.ok(Array.isArray(output.assumptions) && output.assumptions.length >= 3);
});

test("Phase 3 Simulator Controller: validates constraints (>3 options or invalid area rejected with 400)", () => {
  const tooManyRes = createResponse();
  simulateFarm({
    body: {
      options: [{ crop: "Cotton" }, { crop: "Rice" }, { crop: "Maize" }, { crop: "Groundnut" }],
      area: 2,
      irrigationMethod: "Drip",
      sowingMonth: "June"
    }
  }, tooManyRes);
  assert.equal(tooManyRes.statusCode, 400);

  const badAreaRes = createResponse();
  simulateFarm({
    body: {
      options: [{ crop: "Cotton" }],
      area: -1,
      irrigationMethod: "Drip",
      sowingMonth: "June"
    }
  }, badAreaRes);
  assert.equal(badAreaRes.statusCode, 400);

  const validRes = createResponse();
  simulateFarm({
    body: {
      options: [{ crop: "Cotton" }, { crop: "Groundnut" }],
      area: 2,
      irrigationMethod: "Sprinkler",
      sowingMonth: "July",
      district: "Raichur"
    }
  }, validRes);
  assert.equal(validRes.statusCode, 200);
  assert.equal(validRes.body.results.length, 2);
});

test("Phase 3 What-If Simulator: supports arbitrary priceOverride, stress shocks, and returns break-even analytics", () => {
  const res = createResponse();
  simulateFarm({
    body: {
      options: [
        { crop: "Rice", priceOverride: 2875.5, costPerAcre: 24550 },
        { crop: "Chickpea", priceOverride: 6125 }
      ],
      area: 2,
      irrigationMethod: "Drip",
      sowingMonth: "June",
      district: "Raichur",
      priceShockPercent: -20,
      yieldFactorPercent: 90
    }
  }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.results.length, 2);
  const [rice] = res.body.results;
  assert.equal(rice.expectedPrice.price_source, "user_override");
  assert.equal(rice.expectedPrice.baseMeanPerQtl, 2875.5);
  assert.equal(rice.expectedPrice.meanPerQtl, Math.round(2875.5 * 0.8));
  assert.equal(rice.costOfCultivation.perAcre, 24550);
  assert.ok(rice.analytics.breakEvenPricePerQtl > 0);
  assert.ok(rice.analytics.breakEvenYieldQtlPerAcre > 0);
  assert.ok(typeof rice.analytics.marginOfSafetyPercent === "number");
  assert.ok(typeof rice.analytics.profitPerMmWater === "number");
  assert.ok(rice.analytics.riskAdjustedScore >= 5 && rice.analytics.riskAdjustedScore <= 99);
  assert.ok(res.body.highlights.bestByWaterProductivity);
  assert.ok(res.body.highlights.bestByRiskAdjusted);
});

test("Phase 3 Simulator Controller: automatically merges liveMarketPrices into price calculation", () => {
  const res = createResponse();
  simulateFarm({
    body: {
      options: [{ crop: "Chickpea" }],
      area: 2,
      irrigationMethod: "Drip",
      sowingMonth: "December",
      district: "Raichur",
      liveMarketPrices: {
        chickpea: { modalPrice: 6850, market: "Raichur APMC", district: "Raichur" }
      }
    }
  }, res);

  assert.equal(res.statusCode, 200);
  const [chickpea] = res.body.results;
  assert.equal(chickpea.expectedPrice.price_source, "live_api");
  assert.equal(chickpea.expectedPrice.meanPerQtl, 6850);
  assert.match(chickpea.expectedPrice.provenanceNote, /Raichur APMC/i);
});
