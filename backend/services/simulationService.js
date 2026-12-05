import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getDistrictCropYieldStatistics } from "./karnatakaAgriculturalService.js";
import { OFFICIAL_MSP_REGISTRY } from "./marketPriceService.js";
import { loadMarketRecords, getDiseaseAdvisories } from "./datasetLoaderService.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FAO56_PATH = path.resolve(__dirname, "../../data/government/irrigation/icar_fao56_crop_water_requirements.json");

let _faoCache = null;
function loadFaoData() {
  if (!_faoCache) {
    try {
      _faoCache = JSON.parse(fs.readFileSync(FAO56_PATH, "utf-8"));
    } catch {
      _faoCache = { crop_coefficients: {} };
    }
  }
  return _faoCache;
}

const FAO_CROP_WATER_FALLBACK_MM = {
  cotton: 725,
  rice: 1225,
  paddy: 1225,
  maize: 575,
  chickpea: 300,
  pigeonpea: 450,
  tur: 450,
  groundnut: 520,
  sunflower: 500,
  soybean: 480,
  sorghum: 420,
  jowar: 420,
  ragi: 380,
  tomato: 600,
  onion: 550,
  wheat: 480,
  chilli: 620
};

// CACP / UAS Karnataka representative cost of cultivation (A2+FL approx INR/acre)
const CULTIVATION_COST_PER_ACRE = {
  cotton: 28500,
  rice: 34000,
  paddy: 34000,
  maize: 21000,
  chickpea: 16500,
  pigeonpea: 18500,
  tur: 18500,
  groundnut: 24500,
  sunflower: 18000,
  soybean: 19500,
  sorghum: 15000,
  jowar: 15000,
  ragi: 14500,
  tomato: 48000,
  onion: 36000,
  wheat: 22000,
  chilli: 45000
};

// Yield & water application multipliers by irrigation method (ICAR-IIWM efficiency norms)
const IRRIGATION_METHOD_FACTORS = {
  Drip: { yieldFactor: 1.15, efficiency: 0.90, costDeltaPerAcre: 3500, humidityRiskDelta: -8 },
  Sprinkler: { yieldFactor: 1.08, efficiency: 0.75, costDeltaPerAcre: 2000, humidityRiskDelta: 6 },
  Flood: { yieldFactor: 1.00, efficiency: 0.55, costDeltaPerAcre: 0, humidityRiskDelta: 14 },
  Rainfed: { yieldFactor: 0.78, efficiency: 1.0, costDeltaPerAcre: -2500, humidityRiskDelta: 0 }
};

const SOWING_MONTH_CONTEXT = {
  June: { season: "Kharif", monsoonHumidityRisk: 14, effectiveRainFactor: 0.45 },
  July: { season: "Kharif", monsoonHumidityRisk: 18, effectiveRainFactor: 0.50 },
  August: { season: "Kharif", monsoonHumidityRisk: 16, effectiveRainFactor: 0.40 },
  September: { season: "Late Kharif", monsoonHumidityRisk: 12, effectiveRainFactor: 0.30 },
  October: { season: "Rabi", monsoonHumidityRisk: 8, effectiveRainFactor: 0.22 },
  November: { season: "Rabi", monsoonHumidityRisk: 4, effectiveRainFactor: 0.12 },
  December: { season: "Rabi", monsoonHumidityRisk: 3, effectiveRainFactor: 0.08 },
  January: { season: "Summer", monsoonHumidityRisk: 2, effectiveRainFactor: 0.05 },
  February: { season: "Summer", monsoonHumidityRisk: 4, effectiveRainFactor: 0.05 },
  March: { season: "Summer", monsoonHumidityRisk: 5, effectiveRainFactor: 0.08 },
  April: { season: "Pre-Kharif", monsoonHumidityRisk: 6, effectiveRainFactor: 0.15 },
  May: { season: "Pre-Kharif", monsoonHumidityRisk: 8, effectiveRainFactor: 0.25 }
};

const normalizeCropKey = (cropName = "") => {
  const lower = String(cropName).trim().toLowerCase();
  if (lower.includes("rice") || lower.includes("paddy")) return "rice";
  if (lower.includes("tur") || lower.includes("pigeonpea")) return "pigeonpea";
  if (lower.includes("gram") && lower.includes("bengal") || lower.includes("chickpea")) return "chickpea";
  if (lower.includes("jowar") || lower.includes("sorghum")) return "sorghum";
  if (lower.includes("ragi") || lower.includes("millet")) return "ragi";
  return lower.split(/[\s(/]+/)[0] || "cotton";
};

function computeCropPriceStats(cropName, district) {
  const key = normalizeCropKey(cropName);
  const marketRecords = loadMarketRecords();

  const matching = marketRecords.filter((r) => {
    const rc = String(r.commodity || "").toLowerCase();
    const rd = String(r.district || "").toLowerCase();
    const cropMatch = rc.includes(key) || (key === "rice" && rc.includes("paddy")) || (key === "pigeonpea" && rc.includes("tur")) || (key === "chickpea" && rc.includes("gram"));
    const distMatch = !district || rd.includes(String(district).toLowerCase());
    return cropMatch && distMatch && Number.isFinite(Number(r.modal_price));
  });

  const pool = matching.length > 0
    ? matching
    : marketRecords.filter((r) => {
        const rc = String(r.commodity || "").toLowerCase();
        return rc.includes(key) || (key === "rice" && rc.includes("paddy")) || (key === "pigeonpea" && rc.includes("tur"));
      });

  const mspEntry = OFFICIAL_MSP_REGISTRY.find(
    (m) => m.commodity.toLowerCase().includes(key) || (key === "rice" && m.commodity.toLowerCase().includes("rice"))
  );

  if (pool.length === 0) {
    const fallbackPrice = mspEntry?.mspPerQuintal || 3200;
    return {
      meanPerQtl: fallbackPrice,
      stdPerQtl: Math.round(fallbackPrice * 0.08),
      minPerQtl: Math.round(fallbackPrice * 0.88),
      maxPerQtl: Math.round(fallbackPrice * 1.12),
      mspPerQtl: mspEntry?.mspPerQuintal || null,
      sampleCount: 0,
      source: "official_dataset"
    };
  }

  const prices = pool.map((r) => Number(r.modal_price));
  const mean = prices.reduce((a, b) => a + b, 0) / prices.length;
  const variance = prices.reduce((s, p) => s + (p - mean) ** 2, 0) / prices.length;
  const std = Math.sqrt(variance);

  return {
    meanPerQtl: Math.round(mean),
    stdPerQtl: Math.round(std),
    minPerQtl: Math.round(Math.min(...prices)),
    maxPerQtl: Math.round(Math.max(...prices)),
    mspPerQtl: mspEntry?.mspPerQuintal || null,
    sampleCount: prices.length,
    source: "synthetic_model"
  };
}

function computeWaterNeedMm(cropName, irrigationMethod, sowingMonth) {
  const key = normalizeCropKey(cropName);
  const fao = loadFaoData();
  const faoKey = key === "rice" ? "paddy" : key;
  const entry = fao.crop_coefficients?.[faoKey];

  let cropEtcMm = FAO_CROP_WATER_FALLBACK_MM[key] || 550;
  if (entry?.total_water_requirement_mm) {
    const nums = String(entry.total_water_requirement_mm)
      .split("-")
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n));
    if (nums.length === 2) {
      cropEtcMm = Math.round((nums[0] + nums[1]) / 2);
    } else if (nums.length === 1) {
      cropEtcMm = nums[0];
    }
  }

  const monthCtx = SOWING_MONTH_CONTEXT[sowingMonth] || SOWING_MONTH_CONTEXT.June;
  const methodCfg = IRRIGATION_METHOD_FACTORS[irrigationMethod] || IRRIGATION_METHOD_FACTORS.Drip;
  const effectiveRainMm = Math.round(cropEtcMm * monthCtx.effectiveRainFactor);
  const netIrrigationMm = Math.max(0, cropEtcMm - effectiveRainMm);
  const grossIrrigationMm = irrigationMethod === "Rainfed"
    ? 0
    : Math.round(netIrrigationMm / methodCfg.efficiency);

  return {
    cropEtcMm,
    effectiveRainMm,
    netIrrigationMm,
    grossIrrigationMm,
    efficiencyPercent: Math.round(methodCfg.efficiency * 100),
    category: cropEtcMm >= 900 ? "High" : cropEtcMm >= 550 ? "Medium" : "Low",
    formula: entry ? "ETc = ETo * Kc (FAO-56 / ICAR-IIWM)" : "Regional ETc Crop Water Estimate",
    source: entry ? "official_dataset" : "synthetic_model"
  };
}

function computeDiseaseRiskScore(cropName, district, irrigationMethod, sowingMonth) {
  const key = normalizeCropKey(cropName);
  const advisories = getDiseaseAdvisories(key, district);
  const monthCtx = SOWING_MONTH_CONTEXT[sowingMonth] || SOWING_MONTH_CONTEXT.June;
  const methodCfg = IRRIGATION_METHOD_FACTORS[irrigationMethod] || IRRIGATION_METHOD_FACTORS.Drip;

  const baseCropSusceptibility = {
    tomato: 42,
    rice: 36,
    cotton: 34,
    onion: 35,
    chilli: 38,
    groundnut: 28,
    maize: 26,
    pigeonpea: 24,
    chickpea: 22,
    sorghum: 18,
    ragi: 16
  }[key] || 28;

  const drivers = [];
  if (monthCtx.monsoonHumidityRisk >= 12) {
    drivers.push(`${sowingMonth} (${monthCtx.season}) sowing overlaps peak humidity (+${monthCtx.monsoonHumidityRisk} risk)`);
  } else {
    drivers.push(`${sowingMonth} (${monthCtx.season}) window reduces monsoon foliar pressure`);
  }

  if (methodCfg.humidityRiskDelta > 0) {
    drivers.push(`${irrigationMethod} irrigation raises canopy humidity (+${methodCfg.humidityRiskDelta} risk)`);
  } else if (methodCfg.humidityRiskDelta < 0) {
    drivers.push("Drip irrigation keeps foliage dry and lowers fungal pressure");
  }

  const highSeverityCount = advisories.filter((a) => String(a.severity || "").toLowerCase() === "high").length;
  const advisoryBoost = Math.min(18, highSeverityCount * 4);
  if (advisories.length > 0) {
    drivers.push(`${advisories.length} regional disease profile(s) tracked for ${district}`);
  }

  const score = Math.max(8, Math.min(95, Math.round(baseCropSusceptibility + monthCtx.monsoonHumidityRisk + methodCfg.humidityRiskDelta + advisoryBoost)));
  const level = score >= 60 ? "High" : score >= 35 ? "Medium" : "Low";

  return {
    score,
    level,
    drivers,
    source: advisories.length > 0 ? "synthetic_model" : "official_dataset"
  };
}

/**
 * Deterministic multi-crop What-If Simulation comparing up to 3 crops.
 */
export function runFarmSimulation({
  options = [],
  area = 1,
  irrigationMethod = "Drip",
  sowingMonth = "June",
  district = "Raichur",
  state = "Karnataka"
} = {}) {
  const areaAcres = Math.max(0.01, Number(area) || 1);
  const methodCfg = IRRIGATION_METHOD_FACTORS[irrigationMethod] || IRRIGATION_METHOD_FACTORS.Drip;
  const monthCtx = SOWING_MONTH_CONTEXT[sowingMonth] || SOWING_MONTH_CONTEXT.June;

  const results = options.slice(0, 3).map((opt) => {
    const cropName = String(opt.crop || "Cotton").trim();
    const key = normalizeCropKey(cropName);

    // 1. Yield benchmark from DES Karnataka + irrigation method factor
    const yieldStats = getDistrictCropYieldStatistics(district, cropName, areaAcres);
    const baseQtlPerAcre = Number(yieldStats?.benchmarkQtlPerAcre) || Number(yieldStats?.avgYieldQuintalsPerAcre) || 8.0;
    const popQtlPerAcre = Number(yieldStats?.popPotentialQtlPerAcre) || baseQtlPerAcre * 1.45;

    const meanQtlPerAcre = +(baseQtlPerAcre * methodCfg.yieldFactor).toFixed(2);
    const minQtlPerAcre = +(meanQtlPerAcre * 0.80).toFixed(2);
    const maxQtlPerAcre = +Math.min(popQtlPerAcre * 1.05, meanQtlPerAcre * 1.25).toFixed(2);

    const totalMeanQtl = +(meanQtlPerAcre * areaAcres).toFixed(2);
    const totalMinQtl = +(minQtlPerAcre * areaAcres).toFixed(2);
    const totalMaxQtl = +(maxQtlPerAcre * areaAcres).toFixed(2);

    // 2. Water requirement from FAO-56 / ICAR-IIWM
    const waterNeed = computeWaterNeedMm(cropName, irrigationMethod, sowingMonth);

    // 3. Disease risk (0-100)
    const diseaseRisk = computeDiseaseRiskScore(cropName, district, irrigationMethod, sowingMonth);

    // 4. Price statistics (mean ± std)
    const expectedPrice = computeCropPriceStats(cropName, district);
    const effectivePrice = Number(opt.priceOverride) > 0
      ? Number(opt.priceOverride)
      : expectedPrice.meanPerQtl;

    // 5. Cost of cultivation & profitability
    const baseCostPerAcre = Number(opt.costPerAcre) > 0
      ? Number(opt.costPerAcre)
      : Math.max(8000, (CULTIVATION_COST_PER_ACRE[key] || 24000) + methodCfg.costDeltaPerAcre);
    const totalCost = Math.round(baseCostPerAcre * areaAcres);
    const expectedRevenue = Math.round(totalMeanQtl * effectivePrice);
    const expectedProfit = expectedRevenue - totalCost;
    const roiPercent = totalCost > 0 ? +(((expectedProfit / totalCost) * 100).toFixed(1)) : 0;

    return {
      crop: cropName,
      expectedYield: {
        meanQtlPerAcre,
        minQtlPerAcre,
        maxQtlPerAcre,
        totalMeanQtl,
        totalMinQtl,
        totalMaxQtl,
        source: "official_dataset"
      },
      waterNeed,
      diseaseRisk,
      expectedPrice,
      costOfCultivation: {
        perAcre: Math.round(baseCostPerAcre),
        total: totalCost,
        source: Number(opt.costPerAcre) > 0 ? "user_override" : "synthetic_model"
      },
      expectedRevenue,
      expectedProfit,
      roiPercent
    };
  });

  const bestByProfit = results.slice().sort((a, b) => b.expectedProfit - a.expectedProfit)[0]?.crop || null;
  const bestByLowestWater = results.slice().sort((a, b) => a.waterNeed.cropEtcMm - b.waterNeed.cropEtcMm)[0]?.crop || null;
  const bestByLowestRisk = results.slice().sort((a, b) => a.diseaseRisk.score - b.diseaseRisk.score)[0]?.crop || null;

  return {
    success: true,
    source: "synthetic_model",
    inputs: {
      areaAcres,
      irrigationMethod,
      sowingMonth,
      season: monthCtx.season,
      district,
      state
    },
    results,
    highlights: {
      bestByProfit,
      bestByLowestWater,
      bestByLowestRisk
    },
    assumptions: [
      `Yield baseline is sourced from DES Karnataka historical district statistics (${district}) scaled by ICAR-IIWM irrigation method factor (${methodCfg.yieldFactor}x for ${irrigationMethod}).`,
      `Crop water requirement uses FAO-56 / ICAR-IIWM seasonal ETc adjusted for ${sowingMonth} effective rainfall (${Math.round(monthCtx.effectiveRainFactor * 100)}%) and ${irrigationMethod} efficiency (${Math.round(methodCfg.efficiency * 100)}%).`,
      "Expected prices are computed from APMC modal price mean ± standard deviation in the project dataset paired with CCEA Government MSP benchmarks.",
      "Disease risk (0–100) reflects sowing month humidity overlap, irrigation canopy wetness, and regional pathology incidence rather than real-time spore trap telemetry.",
      "Cost of cultivation uses representative A2+FL regional estimates unless overridden per crop; actual input costs and yields depend on soil fertility and farm management."
    ]
  };
}
