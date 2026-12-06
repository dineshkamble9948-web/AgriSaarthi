import assert from "node:assert/strict";
import test from "node:test";
import { loadSimulationConstants, runFarmSimulation } from "../services/simulationService.js";

test("simulation_constants.json entries carry value/low/high/source/year/confidence without invented citations", () => {
  const constants = loadSimulationConstants();
  const sections = [
    constants.cultivation_cost_per_acre,
    constants.fao_crop_water_fallback_mm,
    constants.irrigation_method_factors,
    constants.sowing_month_context
  ];

  for (const section of sections) {
    const entries = Object.entries(section || {});
    assert.ok(entries.length > 0);
    for (const [key, item] of entries) {
      assert.equal(typeof item.value, "number", `${key} must have numeric value`);
      assert.equal(typeof item.low, "number", `${key} must have numeric low`);
      assert.equal(typeof item.high, "number", `${key} must have numeric high`);
      assert.ok(item.low <= item.value && item.value <= item.high, `${key} value must lie within low-high`);
      assert.ok(item.source && typeof item.source === "string", `${key} must define source`);
      assert.equal(typeof item.year, "number", `${key} must define numeric year`);
      assert.ok(["cited", "estimated"].includes(item.confidence), `${key} confidence must be cited or estimated`);
      if (item.confidence === "estimated") {
        assert.equal(item.source, "team estimate - verify");
      }
    }
  }
});

test("Simulator prefers official MSP for MSP crops and returns profit/ROI ranges plus assumptions", () => {
  const sim = runFarmSimulation({
    district: "Raichur",
    area: 2,
    options: [{ crop: "Cotton" }, { crop: "Rice" }, { crop: "Chickpea" }],
    irrigationMethod: "Drip",
    sowingMonth: "June"
  });

  assert.equal(sim.price_source, "official_msp");
  assert.equal(sim.price_warning, null);
  assert.ok(sim.provenance?.constantsFile.includes("simulation_constants.json"));
  assert.ok(Array.isArray(sim.assumptions) && sim.assumptions.length >= 4);

  for (const r of sim.results) {
    assert.equal(r.expectedPrice.price_source, "official_msp");
    assert.ok(r.expectedProfitRange.low <= r.expectedProfit);
    assert.ok(r.expectedProfit <= r.expectedProfitRange.high);
    assert.ok(r.roiRange.low <= r.roiPercent);
    assert.ok(r.roiPercent <= r.roiRange.high);
    assert.ok(r.costOfCultivation.citation);
    assert.ok(["cited", "estimated"].includes(r.costOfCultivation.confidence));
    assert.ok(r.provenance?.priceSource === "official_msp");
  }
});

test("Simulator marks price_source as synthetic and attaches warning when synthetic APMC CSV is used", () => {
  const sim = runFarmSimulation({
    district: "Raichur",
    area: 2,
    options: [{ crop: "Cotton" }, { crop: "Tomato" }],
    irrigationMethod: "Drip",
    sowingMonth: "July"
  });

  assert.equal(sim.price_source, "synthetic");
  assert.match(sim.price_warning || "", /synthetic/i);

  const byCrop = Object.fromEntries(sim.results.map(r => [r.crop, r]));
  assert.equal(byCrop.Cotton.expectedPrice.price_source, "official_msp");
  assert.equal(byCrop.Tomato.expectedPrice.price_source, "synthetic");
  assert.equal(byCrop.Tomato.provenance.overallConfidence, "estimated");
});
