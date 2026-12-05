import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { listSchemes } from "../controllers/schemeController.js";
import { listOfficers } from "../controllers/officerController.js";
import { getCropModelInfo } from "../controllers/cropRecommendationController.js";
import { getLiveTicker, getMsp, getAdvisory } from "../controllers/marketController.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const VALID_SOURCES = new Set(["live_api", "official_dataset", "synthetic_model", "ml_model", "fallback"]);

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

test("Phase 2 Honesty: MASTER_PROVENANCE_REGISTRY separates real downloads from synthetic datasets", () => {
  const registryPath = path.resolve(__dirname, "../../data/government/MASTER_PROVENANCE_REGISTRY.json");
  const registry = JSON.parse(fs.readFileSync(registryPath, "utf-8"));

  const syntheticEntries = registry.datasets.filter((d) => String(d.local_path).includes("_10k.csv"));
  assert.ok(syntheticEntries.length >= 7, "All _10k.csv files must be registered");
  for (const entry of syntheticEntries) {
    assert.equal(entry.provenance, "synthetic, modelled on ICAR/UAS/DES guideline ranges");
  }

  const realDownloadEntries = registry.datasets.filter((d) =>
    ["data/processed/clean_crop_production.csv", "data/processed/clean_rainfall.csv", "data/processed/clean_soil_data.csv"].includes(d.local_path)
  );
  assert.equal(realDownloadEntries.length, 3);
  for (const entry of realDownloadEntries) {
    assert.equal(entry.provenance, "official_dataset");
  }
});

test("Phase 2 Honesty: API endpoints attach canonical source labels and model-info returns real metadata", async () => {
  const schemeRes = createResponse();
  await listSchemes({ query: {}, user: {} }, schemeRes);
  assert.ok(VALID_SOURCES.has(schemeRes.body.source));

  const officerRes = createResponse();
  await listOfficers({ query: { district: "Raichur" }, user: {} }, officerRes);
  assert.ok(VALID_SOURCES.has(officerRes.body.source));

  const mspRes = createResponse();
  getMsp({}, mspRes);
  assert.equal(mspRes.body.source, "official_dataset");

  const advRes = createResponse();
  getAdvisory({ query: { commodity: "Cotton", modalPrice: "7000" } }, advRes);
  assert.ok(VALID_SOURCES.has(advRes.body.source));

  const tickerRes = createResponse();
  await getLiveTicker({ query: { district: "Raichur" } }, tickerRes);
  assert.ok(VALID_SOURCES.has(tickerRes.body.source));

  const modelInfoRes = createResponse();
  await getCropModelInfo({}, modelInfoRes);
  assert.equal(modelInfoRes.statusCode, 200);
  assert.equal(modelInfoRes.body.source, "ml_model");
  assert.ok(typeof modelInfoRes.body.accuracy === "number");
  assert.ok(Array.isArray(modelInfoRes.body.class_list) && modelInfoRes.body.class_list.length > 0);
});
