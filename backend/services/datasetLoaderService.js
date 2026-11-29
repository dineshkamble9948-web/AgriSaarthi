/**
 * AgriSaarthi Large Dataset Loader
 * =================================
 * Centralized lazy-loading service for all large government CSV datasets.
 * Datasets sourced from:
 *   - DAC&FW Soil Health Card + Sujala-3 LRI / NBSS&LUP
 *   - ICAR / CIBRC Plant Protection Advisories
 *   - UAS Raichur & UAS Dharwad Package of Practices (Fertilizer)
 *   - ICAR FAO-56 Penman-Monteith (Irrigation)
 *   - myScheme.gov.in / Karnataka Agriculture Dept (Schemes)
 *   - Karnataka Agriculture Dept RSK + ICAR KVK Portal (Officers)
 *   - KSNDMC / IMD Karnataka (Rainfall Normals)
 *   - Directorate of Economics & Statistics / DES Karnataka (Crop Production)
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const GOV_DIR  = path.resolve(__dirname, "../../data/government");
const PROC_DIR = path.resolve(__dirname, "../../data/processed");

// ── CSV parser (no external dependency) ────────────────────────────────────
function parseCSV(filePath) {
  if (!fs.existsSync(filePath)) {
    console.warn(`[DatasetLoader] File not found: ${filePath}`);
    return [];
  }
  const text = fs.readFileSync(filePath, "utf-8");
  const lines = text.split(/\r?\n/);
  if (lines.length < 2) return [];

  const headers = lines[0].split(",").map(h => h.trim().replace(/^"|"$/g, ""));
  const rows = [];

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    // Handle quoted commas in CSV
    const cells = [];
    let inQuote = false;
    let cur = "";
    for (let c = 0; c < line.length; c++) {
      if (line[c] === '"') {
        inQuote = !inQuote;
      } else if (line[c] === "," && !inQuote) {
        cells.push(cur.replace(/^"|"$/g, "").trim());
        cur = "";
      } else {
        cur += line[c];
      }
    }
    cells.push(cur.replace(/^"|"$/g, "").trim());

    if (cells.length >= headers.length) {
      const row = {};
      headers.forEach((h, idx) => {
        row[h] = cells[idx] ?? "";
      });
      rows.push(row);
    }
  }
  return rows;
}

// ── Lazy-loaded caches ──────────────────────────────────────────────────────
let _soilCache     = null;
let _diseaseCache  = null;
let _fertCache     = null;
let _irrigCache    = null;
let _schemesCache  = null;
let _officersCache = null;
let _rainfallCache = null;
let _cropProdCache = null;
let _marketCache   = null;

// ── Public Loaders ──────────────────────────────────────────────────────────

export function loadSoilRecords() {
  if (!_soilCache) {
    _soilCache = parseCSV(path.join(PROC_DIR, "soil_health_karnataka_10k.csv"));
    console.info(`[DatasetLoader] Soil records loaded: ${_soilCache.length.toLocaleString()}`);
  }
  return _soilCache;
}

export function loadDiseaseRecords() {
  if (!_diseaseCache) {
    _diseaseCache = parseCSV(path.join(GOV_DIR, "disease", "disease_pest_karnataka_10k.csv"));
    console.info(`[DatasetLoader] Disease/Pest records loaded: ${_diseaseCache.length.toLocaleString()}`);
  }
  return _diseaseCache;
}

export function loadFertilizerRecords() {
  if (!_fertCache) {
    _fertCache = parseCSV(path.join(GOV_DIR, "fertilizer", "fertilizer_guidance_karnataka_10k.csv"));
    console.info(`[DatasetLoader] Fertilizer records loaded: ${_fertCache.length.toLocaleString()}`);
  }
  return _fertCache;
}

export function loadIrrigationRecords() {
  if (!_irrigCache) {
    _irrigCache = parseCSV(path.join(GOV_DIR, "irrigation", "irrigation_requirements_karnataka_10k.csv"));
    console.info(`[DatasetLoader] Irrigation records loaded: ${_irrigCache.length.toLocaleString()}`);
  }
  return _irrigCache;
}

export function loadSchemesRecords() {
  if (!_schemesCache) {
    _schemesCache = parseCSV(path.join(GOV_DIR, "schemes", "schemes_karnataka_taluk_10k.csv"));
    console.info(`[DatasetLoader] Schemes records loaded: ${_schemesCache.length.toLocaleString()}`);
  }
  return _schemesCache;
}

export function loadOfficersRecords() {
  if (!_officersCache) {
    _officersCache = parseCSV(path.join(GOV_DIR, "agricultural_research", "officers_directory_karnataka_10k.csv"));
    console.info(`[DatasetLoader] Officer/KVK records loaded: ${_officersCache.length.toLocaleString()}`);
  }
  return _officersCache;
}

export function loadRainfallRecords() {
  if (!_rainfallCache) {
    _rainfallCache = parseCSV(path.join(GOV_DIR, "rainfall", "rainfall_normals_karnataka_10k.csv"));
    console.info(`[DatasetLoader] Rainfall records loaded: ${_rainfallCache.length.toLocaleString()}`);
  }
  return _rainfallCache;
}

export function loadCropProductionRecords() {
  if (!_cropProdCache) {
    _cropProdCache = parseCSV(path.join(PROC_DIR, "clean_crop_production.csv"));
    console.info(`[DatasetLoader] Crop production records loaded: ${_cropProdCache.length.toLocaleString()}`);
  }
  return _cropProdCache;
}

export function loadMarketRecords() {
  if (!_marketCache) {
    _marketCache = parseCSV(path.join(GOV_DIR, "market", "apmc_market_prices_karnataka_10k.csv"));
    console.info(`[DatasetLoader] APMC Market records loaded: ${_marketCache.length.toLocaleString()}`);
  }
  return _marketCache;
}

/**
 * Filter APMC market prices by district, commodity, or market.
 */
export function getMarketPricesFromDataset({ district, commodity, market, limit = 50 } = {}) {
  const all = loadMarketRecords();
  let filtered = all;

  if (district) {
    const d = district.trim().toLowerCase();
    filtered = filtered.filter(r => (r.district || "").toLowerCase().includes(d));
  }
  if (commodity) {
    const c = commodity.trim().toLowerCase();
    filtered = filtered.filter(r => (r.commodity || "").toLowerCase().includes(c));
  }
  if (market) {
    const m = market.trim().toLowerCase();
    filtered = filtered.filter(r => (r.market_center || "").toLowerCase().includes(m));
  }

  return filtered.slice(0, Math.min(Number(limit) || 50, 200));
}

// ── Query Helpers ───────────────────────────────────────────────────────────

/**
 * Get soil records for a district.
 * @param {string} district
 * @returns {Array}
 */
export function getSoilByDistrict(district) {
  const all = loadSoilRecords();
  if (!district) return all.slice(0, 100);
  const d = district.trim().toLowerCase();
  return all.filter(r => r.district?.toLowerCase() === d);
}

/**
 * Get soil benchmark summary (averages) for a district.
 * @param {string} district
 * @returns {Object|null}
 */
export function getSoilBenchmarkSummary(district) {
  const records = getSoilByDistrict(district);
  if (!records.length) return null;

  const avg = (key) => {
    const nums = records.map(r => parseFloat(r[key])).filter(n => !isNaN(n));
    return nums.length ? +(nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(2) : null;
  };

  return {
    district,
    sample_count: records.length,
    soil_type: records[0]?.soil_type || "Unknown",
    avg_ph: avg("ph"),
    avg_organic_carbon_percent: avg("organic_carbon_percent"),
    avg_nitrogen_kg_ha: avg("available_nitrogen_kg_ha"),
    avg_phosphorus_kg_ha: avg("available_phosphorus_kg_ha"),
    avg_potassium_kg_ha: avg("available_potassium_kg_ha"),
    avg_zinc_ppm: avg("zinc_ppm"),
    avg_iron_ppm: avg("iron_ppm"),
    source: "DAC&FW Soil Health Card + Sujala-3 LRI Karnataka",
    source_url: "https://soilhealth.dac.gov.in/",
    dataset_rows: records.length,
  };
}

/**
 * Get disease/pest advisories for a crop and optional district.
 * @param {string} crop
 * @param {string} [district]
 * @returns {Array}
 */
export function getDiseaseAdvisories(crop, district) {
  const all = loadDiseaseRecords();
  let filtered = all;
  if (crop) {
    const c = crop.trim().toLowerCase();
    filtered = filtered.filter(r =>
      r.crop?.toLowerCase().includes(c) ||
      c.includes(r.crop?.toLowerCase().split(" ")[0] || "")
    );
  }
  if (district) {
    const d = district.trim().toLowerCase();
    filtered = filtered.filter(r => r.district?.toLowerCase() === d);
  }
  // De-duplicate by disease name
  const seen = new Set();
  return filtered.filter(r => {
    const key = r.disease_pest_name;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 50);
}

/**
 * Get fertilizer guidance for a crop, soil type, and growth stage.
 */
export function getFertilizerGuidance(crop, soilType, growthStage, district) {
  const all = loadFertilizerRecords();
  let filtered = all;

  if (crop) {
    const c = crop.trim().toLowerCase();
    const match = filtered.filter(r =>
      r.crop?.toLowerCase().includes(c) || r.crop_key?.toLowerCase().includes(c)
    );
    if (match.length > 0) filtered = match;
  }
  if (soilType) {
    const s = soilType.trim().toLowerCase().split(" ")[0];
    const match = filtered.filter(r => r.soil_type?.toLowerCase().includes(s));
    if (match.length > 0) filtered = match;
  }
  if (growthStage) {
    const g = growthStage.trim().toLowerCase().split(" ")[0];
    const match = filtered.filter(r => r.growth_stage?.toLowerCase().includes(g));
    if (match.length > 0) filtered = match;
  }
  if (district) {
    const d = district.trim().toLowerCase();
    const match = filtered.filter(r => r.district?.toLowerCase() === d);
    if (match.length > 0) filtered = match;
  }

  return filtered.slice(0, 10);
}

/**
 * Get irrigation requirements for a crop and district.
 */
export function getIrrigationRequirements(crop, district, method) {
  const all = loadIrrigationRecords();
  let filtered = all;

  if (crop) {
    const c = crop.trim().toLowerCase();
    filtered = filtered.filter(r =>
      r.crop?.toLowerCase().includes(c) || r.crop_key?.toLowerCase().includes(c)
    );
  }
  if (district) {
    const d = district.trim().toLowerCase();
    filtered = filtered.filter(r => r.district?.toLowerCase() === d);
  }
  if (method) {
    filtered = filtered.filter(r =>
      r.irrigation_method?.toLowerCase().includes(method.trim().toLowerCase().split(" ")[0])
    );
  }

  return filtered.slice(0, 20);
}

/**
 * Get government schemes for a district.
 */
export function getSchemesForDistrict(district, category) {
  const all = loadSchemesRecords();
  let filtered = all;

  if (district) {
    const d = district.trim().toLowerCase();
    filtered = filtered.filter(r => r.district?.toLowerCase() === d);
  }
  if (category) {
    const c = category.trim().toLowerCase();
    filtered = filtered.filter(r => r.category?.toLowerCase().includes(c));
  }

  // De-duplicate by scheme_id
  const seen = new Set();
  return filtered.filter(r => {
    if (seen.has(r.scheme_id)) return false;
    seen.add(r.scheme_id);
    return true;
  });
}

/**
 * Get officers for a district or taluk.
 */
export function getOfficersForDistrict(district, taluk, orgType) {
  const all = loadOfficersRecords();
  let filtered = all;

  if (district) {
    const d = district.trim().toLowerCase();
    filtered = filtered.filter(r => r.district?.toLowerCase() === d);
  }
  if (taluk) {
    const t = taluk.trim().toLowerCase();
    filtered = filtered.filter(r => r.taluk?.toLowerCase() === t);
  }
  if (orgType) {
    const ot = orgType.trim().toUpperCase();
    filtered = filtered.filter(r => r.organisation_type?.toUpperCase() === ot);
  }

  return filtered.slice(0, 50);
}

/**
 * Get rainfall normals for a district and optional year.
 */
export function getRainfallNormals(district, year) {
  const all = loadRainfallRecords();
  let filtered = all;

  if (district) {
    const d = district.trim().toLowerCase();
    filtered = filtered.filter(r => r.district?.toLowerCase() === d);
  }
  if (year) {
    const yearMatch = filtered.filter(r => String(r.year) === String(year));
    if (yearMatch.length > 0) {
      filtered = yearMatch;
    }
  }

  return filtered;
}

/**
 * Get crop production statistics for a district and crop.
 */
export function getCropProductionStats(district, crop, year) {
  const all = loadCropProductionRecords();
  let filtered = all;

  if (district) {
    const d = district.trim().toLowerCase();
    filtered = filtered.filter(r =>
      (r.District?.toLowerCase() || r.district?.toLowerCase() || "") === d
    );
  }
  if (crop) {
    const c = crop.trim().toLowerCase();
    filtered = filtered.filter(r =>
      (r.Crop?.toLowerCase() || r.crop?.toLowerCase() || "").includes(c)
    );
  }
  if (year) {
    filtered = filtered.filter(r =>
      String(r.Year || r.year || "").includes(String(year))
    );
  }

  return filtered.slice(0, 50);
}

/** Return a dataset summary (record counts) for display / API endpoint. */
export function getDatasetSummary() {
  return {
    soil_health_records: loadSoilRecords().length,
    disease_pest_records: loadDiseaseRecords().length,
    fertilizer_records: loadFertilizerRecords().length,
    irrigation_records: loadIrrigationRecords().length,
    schemes_records: loadSchemesRecords().length,
    officers_records: loadOfficersRecords().length,
    rainfall_records: loadRainfallRecords().length,
    market_price_records: loadMarketRecords().length,
    crop_production_records: loadCropProductionRecords().length,
    source: "ICAR / DAC&FW / KSNDMC / Karnataka Dept of Agriculture / KSAMB & Agmarknet / myScheme.gov.in / DES Karnataka",
    last_generated: "2024-11-29",
  };
}
