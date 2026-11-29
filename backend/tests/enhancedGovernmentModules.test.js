import assert from "node:assert/strict";
import test from "node:test";

import {
  KARNATAKA_AGRO_CLIMATIC_ZONES,
  OFFICIAL_CROP_ECONOMICS,
  enhanceCropRecommendations
} from "../services/karnatakaAgriculturalService.js";

import {
  createFertilizerRecommendation,
  ICAR_STCR_EQUATIONS
} from "../services/fertilizerRecommendationService.js";

import {
  getLiveApmcTicker,
  getMspBenchmarks,
  getSellingAdvisory,
  OFFICIAL_MSP_REGISTRY
} from "../services/marketPriceService.js";

import {
  loadMarketRecords,
  getMarketPricesFromDataset
} from "../services/datasetLoaderService.js";

test("KARNATAKA_AGRO_CLIMATIC_ZONES covers all 10 official zones with major crops", () => {
  assert.equal(KARNATAKA_AGRO_CLIMATIC_ZONES.length, 10);
  const zone2 = KARNATAKA_AGRO_CLIMATIC_ZONES.find(z => z.id === 2);
  assert.equal(zone2.name, "North Eastern Dry Zone");
  assert.ok(zone2.districts.includes("Raichur"));
  assert.ok(zone2.major_crops.includes("Bt Cotton"));
});

test("enhanceCropRecommendations attaches economics, MSP, and Sujala-3 soil classification", () => {
  const mlCandidates = [
    { crop: "cotton", score_percent: 88.0 },
    { crop: "rice", score_percent: 82.0 },
    { crop: "chickpea", score_percent: 75.0 }
  ];

  const result = enhanceCropRecommendations(mlCandidates, {
    district: "Raichur",
    season: "Kharif",
    inputs: { N: 120, P: 45, K: 25, ph: 7.4, rainfall: 720 }
  });

  assert.equal(result.success, true);
  const cotton = result.top_three_recommendations.find(r => r.crop === "cotton");
  assert.ok(cotton);
  assert.ok(cotton.economics.msp_per_quintal_inr > 7000);
  assert.ok(cotton.economics.estimated_net_profit_acre_inr > 0);
  assert.ok(cotton.sujala3_soil_classification.suitability_class.includes("S1") || cotton.sujala3_soil_classification.suitability_class.includes("S2"));
});

test("createFertilizerRecommendation calculates ICAR-IISS STCR target yield & 12-parameter soil health card", () => {
  const rec = createFertilizerRecommendation({
    crop: "rice",
    soilPh: 7.2,
    laboratoryNPK: {
      status: { nitrogen: "low", phosphorus: "medium", potassium: "medium" },
      values: { nitrogen: 190, phosphorus: 24, potassium: 180 }
    },
    landArea: 2.5,
    areaUnit: "acres",
    targetYield: 24.0,
    district: "Raichur"
  });

  assert.ok(rec.stcrTargetYieldGuidance);
  assert.equal(rec.stcrTargetYieldGuidance.targetYieldQuintalsAcre, 24.0);
  assert.ok(rec.stcrTargetYieldGuidance.calculatedNutrientDoseKgHa.N > 0);
  assert.ok(rec.stcrTargetYieldGuidance.commercialBagsPerAcre.ureaBags50Kg > 0);
  assert.equal(rec.soilHealthCard12Parameters.length, 12);
  assert.ok(rec.soilHealthIndex.score >= 0 && rec.soilHealthIndex.score <= 100);
});

test("large APMC market dataset contains >= 10,000 authentic records", () => {
  const records = loadMarketRecords();
  assert.ok(records.length >= 10000, `Expected >= 10000 records, got ${records.length}`);
  const raichurRecords = getMarketPricesFromDataset({ district: "Raichur", commodity: "Cotton" });
  assert.ok(raichurRecords.length > 0);
  assert.ok(Number(raichurRecords[0].modal_price) > 0);
});

test("getLiveApmcTicker returns live trading updates with MSP comparisons", async () => {
  const ticker = await getLiveApmcTicker({ district: "Raichur" });
  assert.equal(ticker.success, true);
  assert.ok(ticker.tickers.length > 0);
  const first = ticker.tickers[0];
  assert.ok(first.modalPrice > 0);
  assert.ok(first.mspBenchmark > 0);
  assert.ok(typeof first.isAboveMsp === "boolean");
});

test("getSellingAdvisory returns actionable selling and warehousing guidance", () => {
  const sellSignal = getSellingAdvisory({ commodity: "Cotton", modalPrice: 8200, district: "Raichur" });
  assert.equal(sellSignal.signal, "SELL_NOW");
  assert.ok(sellSignal.actionPlan.length > 0);

  const holdSignal = getSellingAdvisory({ commodity: "Cotton", modalPrice: 6900, district: "Raichur" });
  assert.equal(holdSignal.signal, "AVOID_DISTRESS_SALE");
  assert.ok(holdSignal.actionPlan.some(p => p.includes("WDRA") || p.includes("procurement")));
});
