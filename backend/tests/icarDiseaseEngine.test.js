import test from "node:test";
import assert from "node:assert/strict";
import {
  diagnoseBySymptomsEngine,
  diagnoseImageGovEngine,
  loadIcarAdvisories
} from "../services/icarDiseaseService.js";

test("ICAR Disease Engine: Advisories load successfully from government JSON", () => {
  const advisories = loadIcarAdvisories();
  const keys = Object.keys(advisories);
  assert.ok(keys.length >= 10, `Should have at least 10 major crop disease advisories (got ${keys.length})`);
  assert.ok(advisories["Rice Blast (Pyricularia oryzae)"], "Rice blast must exist");
  assert.ok(advisories["Cotton Bollworm (Helicoverpa armigera)"], "Cotton bollworm must exist");
  assert.ok(advisories["Tomato with Early Blight"], "Tomato early blight must exist");
});

test("ICAR Disease Engine: Clinical symptom diagnosis identifies Rice Blast with high confidence", () => {
  const result = diagnoseBySymptomsEngine({
    crop: "Rice (Paddy)",
    affectedPart: "Leaf",
    symptoms: "Spindle-shaped diamond lesions with grayish center and brown border",
    district: "Raichur"
  });

  assert.equal(result.success, true);
  assert.ok(result.topMatch.diseaseName.includes("Rice Blast"), `Expected Rice Blast, got ${result.topMatch.diseaseName}`);
  assert.ok(result.topMatch.confidence >= 80, `Confidence should be >= 80 (got ${result.topMatch.confidence})`);
  assert.ok(result.topMatch.chemicalControl.includes("Tricyclazole"), "Should recommend CIBRC approved Tricyclazole");
  assert.ok(result.topMatch.biologicalControl.includes("Pseudomonas"), "Should recommend ICAR approved Pseudomonas");
});

test("ICAR Disease Engine: Fall Army Worm is identified from maize whorl frass symptoms", () => {
  const result = diagnoseBySymptomsEngine({
    crop: "Maize (Corn)",
    affectedPart: "Central Whorl",
    symptoms: "ragged feeding and heavy granular frass in central whorl",
    district: "Dharwad"
  });

  assert.equal(result.success, true);
  assert.ok(result.topMatch.diseaseName.includes("Fall Army Worm"));
  assert.ok(result.topMatch.chemicalControl.includes("Chlorantraniliprole") || result.topMatch.chemicalControl.includes("Spinetoram"));
});

test("ICAR Disease Engine: Cotton Bollworm diagnosed accurately from flared squares", () => {
  const result = diagnoseBySymptomsEngine({
    crop: "Bt Cotton",
    affectedPart: "Bolls",
    symptoms: "circular bore holes in bolls and flared squares with caterpillars",
    district: "Raichur"
  });

  assert.equal(result.success, true);
  assert.ok(result.topMatch.diseaseName.includes("Bollworm"));
  assert.ok(result.topMatch.biologicalControl.includes("pheromone traps") || result.topMatch.biologicalControl.includes("HaNPV"));
});

test("ICAR Disease Engine: Autonomous Image Diagnostic produces valid prediction without ML service", () => {
  const fakeBuffer = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);
  const result = diagnoseImageGovEngine({
    buffer: fakeBuffer,
    mimetype: "image/jpeg",
    originalname: "test_leaf.jpg",
    crop: "Tomato",
    district: "Raichur"
  });

  assert.equal(result.success, true);
  assert.equal(result.provider, "ICAR-CIBRC Agronomic Engine");
  assert.ok(result.prediction.confidence_percent >= 80);
  assert.ok(result.verifiedIcarAdvisory.chemicalControl);
  assert.ok(result.verifiedIcarAdvisory.culturalManagement);
});
