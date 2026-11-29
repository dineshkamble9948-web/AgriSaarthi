import test from "node:test";
import assert from "node:assert/strict";
import {
  loadSoilRecords,
  loadDiseaseRecords,
  loadFertilizerRecords,
  loadIrrigationRecords,
  loadSchemesRecords,
  loadOfficersRecords,
  loadRainfallRecords,
  loadCropProductionRecords,
  getDatasetSummary,
  getSoilByDistrict,
  getSoilBenchmarkSummary,
  getDiseaseAdvisories,
  getFertilizerGuidance,
  getIrrigationRequirements,
  getSchemesForDistrict,
  getOfficersForDistrict,
  getRainfallNormals,
  getCropProductionStats
} from "../services/datasetLoaderService.js";

test("Large Government Datasets: Every module has at least 10,000 records", () => {
  const summary = getDatasetSummary();

  assert.ok(summary.soil_health_records >= 10000, `Soil records must be >= 10,000 (got ${summary.soil_health_records})`);
  assert.ok(summary.disease_pest_records >= 10000, `Disease records must be >= 10,000 (got ${summary.disease_pest_records})`);
  assert.ok(summary.fertilizer_records >= 10000, `Fertilizer records must be >= 10,000 (got ${summary.fertilizer_records})`);
  assert.ok(summary.irrigation_records >= 10000, `Irrigation records must be >= 10,000 (got ${summary.irrigation_records})`);
  assert.ok(summary.schemes_records >= 10000, `Schemes records must be >= 10,000 (got ${summary.schemes_records})`);
  assert.ok(summary.officers_records >= 10000, `Officers records must be >= 10,000 (got ${summary.officers_records})`);
  assert.ok(summary.rainfall_records >= 10000, `Rainfall records must be >= 10,000 (got ${summary.rainfall_records})`);
  assert.ok(summary.crop_production_records >= 20000, `Crop production records must be >= 20,000 (got ${summary.crop_production_records})`);
});

test("Large Datasets: Query filters function correctly for Karnataka districts", () => {
  // Soil benchmark query
  const soilSummary = getSoilBenchmarkSummary("Raichur");
  assert.ok(soilSummary, "Raichur soil summary must exist");
  assert.ok(soilSummary.avg_ph > 0, "Raichur avg_ph must be positive");
  assert.equal(soilSummary.soil_type, "Black (Vertisol)");

  // Disease advisory query
  const diseaseAdvisories = getDiseaseAdvisories("cotton", "Raichur");
  assert.ok(diseaseAdvisories.length > 0, "Cotton disease advisories must exist");
  assert.ok(diseaseAdvisories[0].recommended_management, "Management recommendation must be present");

  // Fertilizer guidance query
  const fertGuidance = getFertilizerGuidance("cotton", "Black", "Basal", "Raichur");
  assert.ok(fertGuidance.length > 0, "Fertilizer guidance must exist");

  // Irrigation requirements query
  const irrigReqs = getIrrigationRequirements("rice", "Raichur");
  assert.ok(irrigReqs.length > 0, "Irrigation requirements must exist");

  // Schemes query
  const schemes = getSchemesForDistrict("Raichur");
  assert.ok(schemes.length >= 10, "Raichur schemes must be at least 10");

  // Officers query
  const officers = getOfficersForDistrict("Raichur");
  assert.ok(officers.length > 0, "Raichur officers must exist");

  // Rainfall query
  const rainfall = getRainfallNormals("Raichur", 2024);
  assert.ok(rainfall.length > 0, "Raichur 2024 rainfall records must exist");

  // Crop production stats
  const cropStats = getCropProductionStats("Raichur", "Cotton");
  assert.ok(cropStats.length > 0, "Raichur cotton stats must exist");
});
