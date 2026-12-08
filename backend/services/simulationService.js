import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getDistrictCropYieldStatistics } from "./karnatakaAgriculturalService.js";
import { OFFICIAL_MSP_REGISTRY } from "./marketPriceService.js";
import { loadMarketRecords, getDiseaseAdvisories } from "./datasetLoaderService.js";
import { normalizeCropKey, cropsMatch } from "../utils/cropNames.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FAO56_PATH = path.resolve(__dirname, "../../data/government/irrigation/icar_fao56_crop_water_requirements.json");
const SIM_CONSTANTS_PATH = path.resolve(__dirname, "../../data/government/simulation_constants.json");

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

let _simConstantsCache = null;
export function loadSimulationConstants() {
  if (!_simConstantsCache) {
    _simConstantsCache = JSON.parse(fs.readFileSync(SIM_CONSTANTS_PATH, "utf-8"));
  }
  return _simConstantsCache;
}

function getSupportedSimulationCrops() {
  const constants = loadSimulationConstants();
  return Object.keys(constants.cultivation_cost_per_acre || {});
}

function resolveSupportedCropKey(cropName) {
  const constants = loadSimulationConstants();
  const costTable = constants.cultivation_cost_per_acre || {};
  const key = normalizeCropKey(cropName);
  if (!key || !Object.hasOwn(costTable, key)) {
    const supported = getSupportedSimulationCrops();
    const err = new Error(
      `Unsupported crop: "${cropName}". Supported crops: ${supported.join(", ")}.`
    );
    err.statusCode = 400;
    throw err;
  }
  return key;
}

function computeCropPriceStats(cropName, district, liveMarketPrice = null) {
  const mspEntry = OFFICIAL_MSP_REGISTRY.find((m) => cropsMatch(m.commodity, cropName));

  // 1. Prefer live / real API price when supplied
  if (liveMarketPrice && Number.isFinite(Number(liveMarketPrice.modalPrice)) && Number(liveMarketPrice.modalPrice) > 0) {
    const liveMean = Math.round(Number(liveMarketPrice.modalPrice));
    return {
      meanPerQtl: liveMean,
      stdPerQtl: Math.round(liveMean * 0.08),
      minPerQtl: Math.round(liveMean * 0.90),
      maxPerQtl: Math.round(liveMean * 1.10),
      mspPerQtl: mspEntry?.mspPerQuintal || null,
      sampleCount: 1,
      price_source: "live_api",
      confidence: "cited",
      source: "live_api",
      provenanceNote: liveMarketPrice.market ? `Live APMC (${liveMarketPrice.market})` : "Live Mandi API"
    };
  }

  // 2. Prefer official Government CCEA MSP over 10k synthetic CSV
  if (mspEntry && Number.isFinite(Number(mspEntry.mspPerQuintal))) {
    const msp = Math.round(Number(mspEntry.mspPerQuintal));
    return {
      meanPerQtl: msp,
      stdPerQtl: Math.round(msp * 0.08),
      minPerQtl: Math.round(msp * 0.90),
      maxPerQtl: Math.round(msp * 1.12),
      mspPerQtl: msp,
      sampleCount: 1,
      price_source: "official_msp",
      confidence: "cited",
      source: "official_dataset",
      provenanceNote: `${mspEntry.cceaApproval || "CCEA"} Official MSP (${mspEntry.season})`
    };
  }

  // 3. Synthetic dataset / baseline fallback when neither live API nor MSP is available
  const marketRecords = loadMarketRecords();
  const matching = marketRecords.filter((r) => {
    const rd = String(r.district || "").toLowerCase();
    const cropMatch = cropsMatch(r.commodity, cropName);
    const distMatch = !district || rd.includes(String(district).toLowerCase());
    return cropMatch && distMatch && Number.isFinite(Number(r.modal_price));
  });

  const pool = matching.length > 0
    ? matching
    : marketRecords.filter((r) => cropsMatch(r.commodity, cropName));

  if (pool.length === 0) {
    const fallbackPrice = 3200;
    return {
      meanPerQtl: fallbackPrice,
      stdPerQtl: Math.round(fallbackPrice * 0.12),
      minPerQtl: Math.round(fallbackPrice * 0.85),
      maxPerQtl: Math.round(fallbackPrice * 1.15),
      mspPerQtl: null,
      sampleCount: 0,
      price_source: "synthetic",
      confidence: "estimated",
      source: "synthetic_model",
      provenanceNote: "team estimate - verify"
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
    mspPerQtl: null,
    sampleCount: prices.length,
    price_source: "synthetic",
    confidence: "estimated",
    source: "synthetic_model",
    provenanceNote: "Synthetic APMC CSV (apmc_market_prices_karnataka_10k.csv) — verify local mandi rates"
  };
}

function computeWaterNeedMm(cropName, irrigationMethod, sowingMonth) {
  const key = resolveSupportedCropKey(cropName);
  const constants = loadSimulationConstants();
  const fao = loadFaoData();
  const faoKey = key === "rice" ? "paddy" : key;
  const entry = fao.crop_coefficients?.[faoKey];
  const fallbackEntry = constants.fao_crop_water_fallback_mm?.[key] || {
    value: 550,
    low: 450,
    high: 650,
    source: "team estimate - verify",
    year: 2025,
    confidence: "estimated"
  };

  let cropEtcMm = Number(fallbackEntry.value) || 550;
  let cropEtcLowMm = Number(fallbackEntry.low) || Math.round(cropEtcMm * 0.85);
  let cropEtcHighMm = Number(fallbackEntry.high) || Math.round(cropEtcMm * 1.15);

  if (entry?.total_water_requirement_mm) {
    const nums = String(entry.total_water_requirement_mm)
      .split("-")
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n));
    if (nums.length === 2) {
      cropEtcLowMm = nums[0];
      cropEtcHighMm = nums[1];
      cropEtcMm = Math.round((nums[0] + nums[1]) / 2);
    } else if (nums.length === 1) {
      cropEtcMm = nums[0];
    }
  }

  const monthCtx = constants.sowing_month_context?.[sowingMonth] || constants.sowing_month_context?.June;
  const methodCfg = constants.irrigation_method_factors?.[irrigationMethod] || constants.irrigation_method_factors?.Drip;
  const effRainFactor = Number(monthCtx.value ?? 0.45);
  const effectiveRainMm = Math.round(cropEtcMm * effRainFactor);
  const netIrrigationMm = Math.max(0, cropEtcMm - effectiveRainMm);
  const grossIrrigationMm = irrigationMethod === "Rainfed"
    ? 0
    : Math.round(netIrrigationMm / methodCfg.efficiency);

  return {
    cropEtcMm,
    cropEtcRangeMm: { low: cropEtcLowMm, high: cropEtcHighMm },
    effectiveRainMm,
    netIrrigationMm,
    grossIrrigationMm,
    efficiencyPercent: Math.round(methodCfg.efficiency * 100),
    category: cropEtcMm >= 900 ? "High" : cropEtcMm >= 550 ? "Medium" : "Low",
    formula: entry ? "ETc = ETo * Kc (FAO-56 / ICAR-IIWM)" : "Regional ETc Crop Water Estimate",
    source: entry ? "official_dataset" : (fallbackEntry.confidence === "cited" ? "official_dataset" : "synthetic_model"),
    confidence: entry ? "cited" : fallbackEntry.confidence,
    citation: entry ? "ICAR-IIWM & FAO-56 (icar_fao56_crop_water_requirements.json)" : fallbackEntry.source
  };
}

function computeDiseaseRiskScore(cropName, district, irrigationMethod, sowingMonth) {
  const key = resolveSupportedCropKey(cropName);
  const constants = loadSimulationConstants();
  const advisories = getDiseaseAdvisories(key, district);
  const monthCtx = constants.sowing_month_context?.[sowingMonth] || constants.sowing_month_context?.June;
  const methodCfg = constants.irrigation_method_factors?.[irrigationMethod] || constants.irrigation_method_factors?.Drip;

  const baseCropSusceptibility = {
    tomato: 42,
    rice: 36,
    cotton: 34,
    onion: 35,
    chilli: 38,
    turmeric: 30,
    sugarcane: 26,
    groundnut: 28,
    maize: 26,
    pigeonpea: 24,
    chickpea: 22,
    sorghum: 18,
    ragi: 16,
    bajra: 17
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
    confidence: "estimated",
    source: "synthetic_model"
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
  state = "Karnataka",
  liveMarketPrices = {},
  priceShockPercent = 0,
  yieldFactorPercent = 100
} = {}) {
  const constants = loadSimulationConstants();
  const areaAcres = Math.max(0.001, Number(area) || 1);
  const safePriceShock = Math.max(-60, Math.min(100, Number(priceShockPercent) || 0));
  const safeYieldFactor = Math.max(40, Math.min(150, Number(yieldFactorPercent) || 100));
  const priceMultiplier = Math.max(0.1, 1 + safePriceShock / 100);
  const yieldMultiplier = safeYieldFactor / 100;
  const methodCfg = constants.irrigation_method_factors?.[irrigationMethod] || constants.irrigation_method_factors?.Drip;
  const monthCtx = constants.sowing_month_context?.[sowingMonth] || constants.sowing_month_context?.June;

  const results = options.slice(0, 3).map((opt) => {
    const cropName = String(opt.crop || "").trim();
    const key = resolveSupportedCropKey(cropName);

    // 1. Yield benchmark from DES Karnataka + irrigation method factor + scenario yield multiplier
    const yieldStats = getDistrictCropYieldStatistics(district, cropName, areaAcres);
    const baseQtlPerAcre =
      Number(yieldStats?.benchmarkQtlPerAcre) ||
      Number(yieldStats?.avgYieldQuintalsPerAcre) ||
      Number(yieldStats?.avgYieldQuintalsAcre) ||
      8.0;
    const popQtlPerAcre =
      Number(yieldStats?.popPotentialQtlPerAcre) ||
      Number(yieldStats?.popPotentialQuintalsAcre) ||
      baseQtlPerAcre * 1.45;

    const meanYieldFactor = Number(methodCfg.value ?? 1.0);
    const lowYieldFactor = Number(methodCfg.low ?? meanYieldFactor * 0.92);
    const highYieldFactor = Number(methodCfg.high ?? meanYieldFactor * 1.08);

    const meanQtlPerAcre = +(baseQtlPerAcre * meanYieldFactor * yieldMultiplier).toFixed(2);
    const minQtlPerAcre = +(baseQtlPerAcre * lowYieldFactor * 0.85 * yieldMultiplier).toFixed(2);
    const maxQtlPerAcre = +Math.min(popQtlPerAcre * 1.05 * Math.max(1, yieldMultiplier), baseQtlPerAcre * highYieldFactor * 1.15 * yieldMultiplier).toFixed(2);

    const totalMeanQtl = +(meanQtlPerAcre * areaAcres).toFixed(2);
    const totalMinQtl = +(minQtlPerAcre * areaAcres).toFixed(2);
    const totalMaxQtl = +(Math.max(totalMeanQtl, maxQtlPerAcre * areaAcres)).toFixed(2);

    // 2. Water requirement from FAO-56 / ICAR-IIWM + simulation_constants.json
    const waterNeed = computeWaterNeedMm(cropName, irrigationMethod, sowingMonth);

    // 3. Disease risk (0-100)
    const diseaseRisk = computeDiseaseRiskScore(cropName, district, irrigationMethod, sowingMonth);

    // 4. Price statistics (prefers farmer override > live/MSP > transparent synthetic fallback, adjusted by price shock)
    const liveOverride = liveMarketPrices[key] || null;
    const hasPriceOverride =
      opt.priceOverride !== undefined &&
      opt.priceOverride !== null &&
      String(opt.priceOverride).trim() !== "" &&
      Number.isFinite(Number(opt.priceOverride)) &&
      Number(opt.priceOverride) >= 0;
    const rawOverridePrice = hasPriceOverride ? Number(opt.priceOverride) : NaN;
    const baseExpectedPrice = hasPriceOverride
      ? {
          meanPerQtl: Math.round(rawOverridePrice * 100) / 100,
          stdPerQtl: 0,
          minPerQtl: Math.round(rawOverridePrice * 100) / 100,
          maxPerQtl: Math.round(rawOverridePrice * 100) / 100,
          mspPerQtl: computeCropPriceStats(cropName, district, liveOverride)?.mspPerQtl || null,
          sampleCount: 1,
          price_source: "user_override",
          confidence: "cited",
          source: "live_api",
          provenanceNote: `Farmer price override (₹${Math.round(rawOverridePrice)}/Qtl)`
        }
      : computeCropPriceStats(cropName, district, liveOverride);

    const expectedPrice = safePriceShock === 0
      ? baseExpectedPrice
      : {
          ...baseExpectedPrice,
          baseMeanPerQtl: baseExpectedPrice.meanPerQtl,
          meanPerQtl: Math.round(baseExpectedPrice.meanPerQtl * priceMultiplier),
          minPerQtl: Math.round((baseExpectedPrice.minPerQtl || baseExpectedPrice.meanPerQtl) * priceMultiplier),
          maxPerQtl: Math.round((baseExpectedPrice.maxPerQtl || baseExpectedPrice.meanPerQtl) * priceMultiplier),
          shockAppliedPercent: safePriceShock
        };

    const effectivePrice = expectedPrice.meanPerQtl;
    const lowPrice = expectedPrice.minPerQtl || effectivePrice;
    const highPrice = expectedPrice.maxPerQtl || effectivePrice;

    // 5. Cost of cultivation range & profitability range
    const costEntry = constants.cultivation_cost_per_acre?.[key] || {
      value: 24000,
      low: 20000,
      high: 28000,
      source: "team estimate - verify",
      year: 2025,
      confidence: "estimated"
    };

    const hasCostOverride =
      opt.costPerAcre !== undefined &&
      opt.costPerAcre !== null &&
      String(opt.costPerAcre).trim() !== "" &&
      Number.isFinite(Number(opt.costPerAcre)) &&
      Number(opt.costPerAcre) >= 0;
    const baseCostPerAcre = hasCostOverride
      ? Number(opt.costPerAcre)
      : Math.max(8000, costEntry.value + methodCfg.costDeltaPerAcre);
    const lowCostPerAcre = hasCostOverride
      ? baseCostPerAcre
      : Math.max(8000, costEntry.low + methodCfg.costDeltaPerAcre);
    const highCostPerAcre = hasCostOverride
      ? baseCostPerAcre
      : Math.max(8000, costEntry.high + methodCfg.costDeltaPerAcre);

    const totalCost = Math.round(baseCostPerAcre * areaAcres);
    const lowTotalCost = Math.round(lowCostPerAcre * areaAcres);
    const highTotalCost = Math.round(highCostPerAcre * areaAcres);

    const expectedRevenue = Math.round(totalMeanQtl * effectivePrice);
    const lowRevenue = Math.round(totalMinQtl * lowPrice);
    const highRevenue = Math.round(totalMaxQtl * highPrice);

    const expectedProfit = expectedRevenue - totalCost;
    const profitLow = lowRevenue - highTotalCost;
    const profitHigh = highRevenue - lowTotalCost;

    const roiPercent = totalCost > 0 ? +(((expectedProfit / totalCost) * 100).toFixed(1)) : 0;
    const roiLow = highTotalCost > 0 ? +(((profitLow / highTotalCost) * 100).toFixed(1)) : 0;
    const roiHigh = lowTotalCost > 0 ? +(((profitHigh / lowTotalCost) * 100).toFixed(1)) : 0;

    // 6. Advanced Financial & Agronomic Decision Analytics
    const breakEvenPricePerQtl = totalMeanQtl > 0 ? Math.round(totalCost / totalMeanQtl) : null;
    const breakEvenYieldQtlPerAcre = effectivePrice > 0 ? +(baseCostPerAcre / effectivePrice).toFixed(2) : null;
    const marginOfSafetyPercent = expectedRevenue > 0 ? +(((expectedProfit / expectedRevenue) * 100).toFixed(1)) : 0;
    const profitPerAcre = Math.round(expectedProfit / areaAcres);
    const profitPerMmWater = waterNeed.cropEtcMm > 0 ? +(expectedProfit / waterNeed.cropEtcMm).toFixed(1) : 0;
    const crash20Profit = Math.round(totalMeanQtl * effectivePrice * 0.8) - totalCost;
    const rally20Profit = Math.round(totalMeanQtl * effectivePrice * 1.2) - totalCost;
    const riskAdjustedScore = Math.max(
      5,
      Math.min(
        99,
        Math.round(
          Math.max(0, Math.min(45, (roiPercent / 200) * 45)) +
          Math.max(0, Math.min(25, (marginOfSafetyPercent / 65) * 25)) +
          (100 - diseaseRisk.score) * 0.18 +
          Math.max(0, Math.min(12, 12 - (waterNeed.cropEtcMm / 1300) * 12))
        )
      )
    );

    return {
      crop: cropName,
      cropKey: key,
      expectedYield: {
        meanQtlPerAcre,
        minQtlPerAcre,
        maxQtlPerAcre,
        totalMeanQtl,
        totalMinQtl,
        totalMaxQtl,
        source: "official_dataset",
        confidence: "cited"
      },
      waterNeed,
      diseaseRisk,
      expectedPrice,
      costOfCultivation: {
        perAcre: Math.round(baseCostPerAcre),
        lowPerAcre: Math.round(lowCostPerAcre),
        highPerAcre: Math.round(highCostPerAcre),
        total: totalCost,
        lowTotal: lowTotalCost,
        highTotal: highTotalCost,
        source: hasCostOverride ? "user_override" : "synthetic_model",
        confidence: hasCostOverride ? "cited" : costEntry.confidence,
        citation: hasCostOverride ? "Farmer cost override" : costEntry.source,
        year: costEntry.year
      },
      expectedRevenue,
      expectedRevenueRange: { low: lowRevenue, mid: expectedRevenue, high: highRevenue },
      expectedProfit,
      expectedProfitRange: { low: profitLow, mid: expectedProfit, high: profitHigh },
      roiPercent,
      roiRange: { low: roiLow, mid: roiPercent, high: roiHigh },
      analytics: {
        breakEvenPricePerQtl,
        breakEvenYieldQtlPerAcre,
        marginOfSafetyPercent,
        profitPerAcre,
        profitPerMmWater,
        priceSensitivity: {
          crash20Profit,
          baseProfit: expectedProfit,
          rally20Profit
        },
        riskAdjustedScore
      },
      provenance: {
        priceSource: expectedPrice.price_source,
        priceConfidence: expectedPrice.confidence,
        costSource: hasCostOverride ? "Farmer override" : costEntry.source,
        costConfidence: hasCostOverride ? "cited" : costEntry.confidence,
        waterSource: waterNeed.citation,
        waterConfidence: waterNeed.confidence,
        overallConfidence:
          expectedPrice.confidence === "cited" && waterNeed.confidence === "cited" && hasCostOverride
            ? "cited"
            : "estimated"
      }
    };
  });

  const bestByProfit = results.slice().sort((a, b) => b.expectedProfit - a.expectedProfit)[0]?.crop || null;
  const bestByLowestWater = results.slice().sort((a, b) => a.waterNeed.cropEtcMm - b.waterNeed.cropEtcMm)[0]?.crop || null;
  const bestByLowestRisk = results.slice().sort((a, b) => a.diseaseRisk.score - b.diseaseRisk.score)[0]?.crop || null;
  const bestByWaterProductivity = results.slice().sort((a, b) => (b.analytics?.profitPerMmWater ?? 0) - (a.analytics?.profitPerMmWater ?? 0))[0]?.crop || null;
  const bestByRiskAdjusted = results.slice().sort((a, b) => (b.analytics?.riskAdjustedScore ?? 0) - (a.analytics?.riskAdjustedScore ?? 0))[0]?.crop || null;

  const hasSyntheticPrice = results.some((r) => r.expectedPrice.price_source === "synthetic");
  const hasLivePrice = results.some((r) => r.expectedPrice.price_source === "live_api");
  const hasUserOverridePrice = results.some((r) => r.expectedPrice.price_source === "user_override");
  const priceSource = hasSyntheticPrice
    ? "synthetic"
    : (hasLivePrice ? "live_api" : (hasUserOverridePrice ? "user_override" : "official_msp"));
  const priceWarning = hasSyntheticPrice
    ? "Synthetic price warning: official MSP or live mandi rates were unavailable for at least one crop, so synthetic prices from data/government/market/apmc_market_prices_karnataka_10k.csv are used. Verify local APMC rates before planting."
    : null;

  const overallCited = results.every((r) => r.provenance.overallConfidence === "cited");

  return {
    success: true,
    source: overallCited ? "official_dataset" : "synthetic_model",
    price_source: priceSource,
    price_warning: priceWarning,
    provenance: {
      constantsFile: "data/government/simulation_constants.json",
      confidence: overallCited ? "cited" : "estimated",
      badgeLabel: overallCited ? "Based on official datasets" : "Estimated — verify local costs & yields"
    },
    inputs: {
      areaAcres,
      irrigationMethod,
      sowingMonth,
      season: monthCtx.season,
      district,
      state,
      priceShockPercent: safePriceShock,
      yieldFactorPercent: safeYieldFactor
    },
    results,
    highlights: {
      bestByProfit,
      bestByLowestWater,
      bestByLowestRisk,
      bestByWaterProductivity,
      bestByRiskAdjusted
    },
    assumptions: [
      `Yield baseline is sourced from DES Karnataka historical district statistics (${district}) scaled by irrigation method factor (${methodCfg.value}x [${methodCfg.low}–${methodCfg.high}x] for ${irrigationMethod}, source: ${methodCfg.source}, confidence: ${methodCfg.confidence}).`,
      `Crop water requirement uses FAO-56 / ICAR-IIWM ETc standards where cited in icar_fao56_crop_water_requirements.json and team estimates otherwise, adjusted for ${sowingMonth} effective rainfall (${Math.round(monthCtx.value * 100)}%, confidence: ${monthCtx.confidence}) and ${irrigationMethod} efficiency (${Math.round(methodCfg.efficiency * 100)}%).`,
      hasSyntheticPrice
        ? "Price basis mixes official CCEA MSP where available with synthetic dataset values (apmc_market_prices_karnataka_10k.csv) where MSP/live data is missing — confirm local APMC rates."
        : "Price basis prioritizes CCEA Government MSP / live mandi rates instead of synthetic APMC CSV rows.",
      "Disease risk (0–100) is an estimated index from sowing-month humidity overlap, irrigation canopy wetness, and regional pathology incidence.",
      "Cultivation costs and irrigation/month multipliers are marked 'estimated' ('team estimate - verify') in data/government/simulation_constants.json; override cost per acre with your own input budget."
    ]
  };
}
