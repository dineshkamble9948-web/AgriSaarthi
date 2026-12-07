import { OFFICIAL_MSP_REGISTRY } from "./marketPriceService.js";
import { loadMarketRecords } from "./datasetLoaderService.js";
import { withCropStageEstimate } from "./cropLifecycleService.js";
import { getRegionalSoilProfile } from "./karnatakaAgriculturalService.js";
import { cropsMatch } from "../utils/cropNames.js";

const PRIORITY_RANK = { high: 3, medium: 2, low: 1 };

const CROP_CRITICAL_STAGES = new Set([
  "flowering",
  "pod formation",
  "panicle initiation",
  "boll formation",
  "silking",
  "tasseling",
  "grain filling",
  "maturity"
]);

function getLatestMarketSignal(commodity, district) {
  const targetCrop = String(commodity || "Cotton").trim().toLowerCase();
  const targetDist = String(district || "Raichur").trim().toLowerCase();

  const mspEntry = OFFICIAL_MSP_REGISTRY.find((item) => cropsMatch(item.commodity, targetCrop));

  try {
    const records = loadMarketRecords().filter((r) => {
      const rd = String(r.district || "").toLowerCase();
      const cropMatch = cropsMatch(r.commodity, targetCrop);
      const distMatch = !targetDist || rd.includes(targetDist);
      return cropMatch && distMatch;
    });

    const sorted = records
      .filter((r) => r.arrival_date && Number.isFinite(Number(r.modal_price)))
      .sort((a, b) => String(a.arrival_date).localeCompare(String(b.arrival_date)));

    if (sorted.length > 0) {
      const latest = sorted[sorted.length - 1];
      const previous = sorted[Math.max(0, sorted.length - 7)];
      const modalPrice = Number(latest.modal_price);
      const prevPrice = Number(previous?.modal_price || modalPrice);
      const changePct = prevPrice > 0 ? +(((modalPrice - prevPrice) / prevPrice) * 100).toFixed(1) : 0;
      return {
        commodity: latest.commodity,
        market: latest.market_center,
        arrivalDate: latest.arrival_date,
        modalPrice,
        mspBenchmark: Number(latest.msp_benchmark) || mspEntry?.mspPerQuintal || null,
        changePct,
        source: "synthetic_model"
      };
    }
  } catch {
    // fallback cleanly below
  }

  return mspEntry
    ? {
        commodity: mspEntry.commodity,
        market: `${district || "Karnataka"} APMC`,
        arrivalDate: null,
        modalPrice: null,
        mspBenchmark: mspEntry.mspPerQuintal,
        changePct: null,
        source: "official_dataset"
      }
    : null;
}

/**
 * Deterministic, explainable Next-Best-Action engine combining weather,
 * soil assessment, crop cycle age/stage, irrigation, disease risk, and market prices.
 */
export function generateNextBestActions({
  farm = null,
  weather = null,
  soilAssessment = null,
  cropCycles = [],
  irrigationGuidance = null,
  marketHistory = [],
  now = new Date()
} = {}) {
  const actions = [];
  const district = farm?.district || "Raichur";
  const daily = Array.isArray(weather?.daily) ? weather.daily : [];
  const todayForecast = daily[0] || null;
  const maxRainProb = daily.slice(0, 2).reduce((m, d) => Math.max(m, Number(d?.precipitationProbabilityPercent) || 0), 0);
  const totalRain48h = daily.slice(0, 2).reduce((s, d) => s + (Number(d?.rainfallMm) || 0), 0);
  const tempC = Number(weather?.current?.temperatureC);
  const humidity = Number(weather?.current?.humidityPercent);
  const windKph = Number(weather?.current?.windSpeedKph);

  const enrichedCycles = Array.isArray(cropCycles)
    ? cropCycles.map((c) => (c?.currentStage ? c : withCropStageEstimate(c, now)))
    : [];
  const activeCycle = enrichedCycles.find((c) => !c.actualHarvestDate) || enrichedCycles[0] || null;
  const activeCropName = activeCycle?.cropName || farm?.currentCrop || farm?.primaryCrop || "Cotton";
  const regionalSoil = getRegionalSoilProfile(district, farm?.village);

  // 1. Weather + Irrigation Rule
  if (!farm?.location && !farm?.district) {
    actions.push({
      id: "setup-farm-location",
      title: "Set farm district & coordinates",
      reason: "Location metadata is required for local weather, soil benchmarks, and APMC price advisories.",
      priority: "high",
      category: "Farm Profile",
      dueBy: "Today",
      actionPath: "/digital-twin",
      actionLabel: "Update Farm Location",
      evidence: ["Farm profile has no district or coordinates configured."],
      source: "official_dataset"
    });
  } else if (
    irrigationGuidance?.status === "rainfall-likely"
    || maxRainProb >= 60
    || totalRain48h >= 5
  ) {
    actions.push({
      id: "defer-irrigation-rain",
      title: "Delay irrigation — rain expected in 48h",
      reason: `Forecast indicates up to ${Math.round(maxRainProb)}% rain probability (${totalRain48h.toFixed(1)} mm); hold irrigation to save water and prevent root rot.`,
      priority: "high",
      category: "Irrigation",
      dueBy: "Before next irrigation",
      actionPath: "/irrigation",
      actionLabel: "Open Smart Irrigation",
      evidence: [
        `48h rain probability: ${Math.round(maxRainProb)}%`,
        `48h expected rainfall: ${totalRain48h.toFixed(1)} mm`,
        todayForecast?.condition?.description ? `Forecast: ${todayForecast.condition.description}` : null
      ].filter(Boolean),
      source: weather?.cacheHit ? "fallback" : "live_api"
    });
  } else if (
    irrigationGuidance?.status === "field-check-recommended"
    || irrigationGuidance?.status === "irrigate-now"
    || (Number.isFinite(tempC) && tempC >= 35 && totalRain48h < 1)
  ) {
    actions.push({
      id: "schedule-irrigation",
      title: `Irrigate ${activeCropName} root zone`,
      reason: irrigationGuidance?.recommendation || `High temperature (${Math.round(tempC)}°C) with dry 48h forecast increases crop evapotranspiration demand.`,
      priority: "high",
      category: "Irrigation",
      dueBy: "Within 24 hours",
      actionPath: "/irrigation",
      actionLabel: "Open Smart Irrigation",
      evidence: [
        Number.isFinite(tempC) ? `Current temp: ${Math.round(tempC)}°C` : null,
        irrigationGuidance?.recommendedTiming ? `Timing: ${irrigationGuidance.recommendedTiming}` : null
      ].filter(Boolean),
      source: weather ? "live_api" : "official_dataset"
    });
  }

  // 2. Disease Risk Rule (Humidity + Temperature + Wind spray check)
  if (Number.isFinite(humidity) && humidity >= 75 && Number.isFinite(tempC) && tempC >= 20 && tempC <= 33) {
    actions.push({
      id: "disease-scouting-humidity",
      title: `Scout ${activeCropName} leaves for fungal blight`,
      reason: `${Math.round(humidity)}% relative humidity at ${Math.round(tempC)}°C favors fungal/bacterial infection; inspect undersides before spraying.`,
      priority: humidity >= 85 ? "high" : "medium",
      category: "Crop Protection",
      dueBy: "Today",
      actionPath: "/disease",
      actionLabel: "Open Disease Detection",
      evidence: [
        `Humidity: ${Math.round(humidity)}% (threshold >= 75%)`,
        `Temperature: ${Math.round(tempC)}°C (favorable 20–33°C band)`,
        Number.isFinite(windKph) && windKph >= 20
          ? `Wind ${Math.round(windKph)} km/h — postpone foliar spraying until calm`
          : "Inspect leaves and confirm symptoms with Disease Detection module"
      ],
      source: weather?.cacheHit ? "fallback" : "live_api"
    });
  }

  // 3. Crop-Cycle Stage & Age Rule
  if (activeCycle) {
    const stageLower = String(activeCycle.currentStage || "").toLowerCase();
    const progress = Number(activeCycle.progressPercent);
    const daysElapsed = Number(activeCycle.daysElapsed);
    const durationDays = Number(activeCycle.durationDays);
    const daysRemaining = Number.isFinite(durationDays) && Number.isFinite(daysElapsed)
      ? Math.max(0, durationDays - daysElapsed)
      : null;

    if (daysRemaining !== null && (daysRemaining <= 14 || progress >= 85)) {
      actions.push({
        id: "harvest-readiness",
        title: `Prepare harvest & APMC sale for ${activeCycle.cropName}`,
        reason: `Crop is at ${Math.round(progress)}% of cycle (~${daysRemaining} days remaining); check grain/boll moisture and compare mandi prices against MSP.`,
        priority: "high",
        category: "Crop Lifecycle",
        dueBy: `Within ${Math.max(1, daysRemaining)} days`,
        actionPath: "/calendar",
        actionLabel: "Open Crop Farming Process",
        evidence: [
          `Current stage: ${activeCycle.currentStage}`,
          `Days since sowing: ${daysElapsed} of ${durationDays}`,
          `Expected harvest: ${String(activeCycle.expectedHarvestDate).slice(0, 10)}`
        ],
        source: "official_dataset"
      });
    } else if (CROP_CRITICAL_STAGES.has(stageLower)) {
      actions.push({
        id: "critical-growth-stage",
        title: `Protect ${activeCycle.cropName} during ${activeCycle.currentStage}`,
        reason: `${activeCycle.currentStage} is a yield-critical phase; maintain uniform soil moisture and balanced top-dressing.`,
        priority: "medium",
        category: "Crop Lifecycle",
        dueBy: "This week",
        actionPath: "/calendar",
        actionLabel: "Open Crop Farming Process",
        evidence: [
          `Active stage: ${activeCycle.currentStage} (day ${daysElapsed ?? "—"})`,
          "ICAR/UAS package of practices marks flowering/reproductive phase as moisture-critical"
        ],
        source: "official_dataset"
      });
    } else {
      actions.push({
        id: "follow-crop-process-steps",
        title: `Check ${activeCycle.cropName} farming step checklist (${activeCycle.currentStage || "Active"})`,
        reason: `Review step-by-step practices, common mistakes to avoid, and YouTube guides for ${activeCycle.cropName}.`,
        priority: "medium",
        category: "Crop Lifecycle",
        dueBy: "This week",
        actionPath: "/calendar",
        actionLabel: "Open Crop Farming Process",
        evidence: [
          `Active stage: ${activeCycle.currentStage || "In progress"}`,
          Number.isFinite(progress) ? `Timeline progress: ${Math.round(progress)}%` : null
        ].filter(Boolean),
        source: "official_dataset"
      });
    }
  } else {
    actions.push({
      id: "register-crop-cycle",
      title: `Log active sowing date & crop cycle (${activeCropName})`,
      reason: "Adding your sowing date unlocks FAO-56 stage water coefficients, stage-wise crop process alerts, and harvest readiness warnings.",
      priority: "medium",
      category: "Crop Lifecycle",
      dueBy: "This week",
      actionPath: "/digital-twin",
      actionLabel: "Add Crop Cycle",
      evidence: ["No active crop cycle found for this farm."],
      source: "official_dataset"
    });
  }

  // 4. Soil Assessment & Regional Micronutrient Rule
  if (!soilAssessment) {
    actions.push({
      id: "run-soil-assessment",
      title: "Complete soil pH & nutrient check",
      reason: regionalSoil?.deficiencies?.length
        ? `${district} benchmark soils commonly show ${regionalSoil.deficiencies.join(", ")} deficiency (pH ${regionalSoil.ph}). Fetch SoilGrids estimates or enter your lab Soil Health Card.`
        : "No recent soil report linked; fetch SoilGrids estimates or enter your Soil Health Card NPK values.",
      priority: "medium",
      category: "Soil Health",
      dueBy: "Within 7 days",
      actionPath: "/soil",
      actionLabel: "Open Fertilizer & Soil",
      evidence: [
        "0 linked SoilAssessment records for this farm.",
        regionalSoil ? `${district} benchmark: pH ${regionalSoil.ph}, N ${regionalSoil.nitrogen_kg_ha} kg/ha` : null
      ].filter(Boolean),
      source: "official_dataset"
    });
  } else {
    const ph = soilAssessment?.soilParameters?.ph?.value;
    if (typeof ph === "number" && Number.isFinite(ph) && (ph < 5.5 || ph > 8.2)) {
      const isAcidic = ph < 5.5;
      actions.push({
        id: "soil-ph-correction",
        title: `Amend ${isAcidic ? "acidic" : "alkaline"} soil (pH ${ph.toFixed(1)})`,
        reason: `Soil pH ${ph.toFixed(1)} limits phosphorus & micronutrient availability; ${isAcidic ? "apply agricultural lime" : "incorporate gypsum + farmyard manure"}.`,
        priority: "medium",
        category: "Soil Health",
        dueBy: "Before next basal dose",
        actionPath: "/soil",
        actionLabel: "Open Fertilizer & Soil",
        evidence: [`Recorded pH: ${ph.toFixed(2)}`, `Source: ${soilAssessment.source || "Soil Assessment"}`],
        source: soilAssessment.source === "SoilGrids" ? "live_api" : "official_dataset"
      });
    }
  }

  // 5. Market Price Trend & MSP Rule
  const marketSignal = Array.isArray(marketHistory) && marketHistory.length > 0
    ? {
        commodity: marketHistory[marketHistory.length - 1].commodity || activeCropName,
        market: marketHistory[marketHistory.length - 1].market || `${district} APMC`,
        arrivalDate: marketHistory[marketHistory.length - 1].arrivalDate,
        modalPrice: Number(marketHistory[marketHistory.length - 1].modalPrice),
        mspBenchmark: getLatestMarketSignal(activeCropName, district)?.mspBenchmark,
        changePct: marketHistory.length > 1 && Number(marketHistory[0].modalPrice) > 0
          ? +(((Number(marketHistory[marketHistory.length - 1].modalPrice) - Number(marketHistory[0].modalPrice)) / Number(marketHistory[0].modalPrice)) * 100).toFixed(1)
          : 0,
        source: "fallback"
      }
    : getLatestMarketSignal(activeCropName, district);

  if (marketSignal && Number.isFinite(marketSignal.modalPrice) && Number.isFinite(marketSignal.mspBenchmark)) {
    const diff = Math.round(marketSignal.modalPrice - marketSignal.mspBenchmark);
    if (diff < 0) {
      actions.push({
        id: "market-hold-below-msp",
        title: `Avoid distress sale on ${marketSignal.commodity}`,
        reason: `Modal price ₹${marketSignal.modalPrice}/Q is ₹${Math.abs(diff)} below MSP (₹${marketSignal.mspBenchmark}/Q); pledge stock in WDRA warehouse or wait for MSP procurement.`,
        priority: "high",
        category: "Market Intelligence",
        dueBy: "Before mandi dispatch",
        actionPath: "/market",
        actionLabel: "Open Market Prices",
        evidence: [
          `Latest modal quote (${marketSignal.market}): ₹${marketSignal.modalPrice}/Q`,
          `CCEA Government MSP: ₹${marketSignal.mspBenchmark}/Q`,
          marketSignal.arrivalDate ? `Date: ${marketSignal.arrivalDate}` : null
        ].filter(Boolean),
        source: marketSignal.source
      });
    } else if (diff >= 350) {
      actions.push({
        id: "market-favorable-window",
        title: `Consider staggered sale of ${marketSignal.commodity}`,
        reason: `APMC modal price (₹${marketSignal.modalPrice}/Q) trades +₹${diff}/Q above MSP; favorable window to sell part of produce.`,
        priority: "medium",
        category: "Market Intelligence",
        dueBy: "Next 5 trading days",
        actionPath: "/market",
        actionLabel: "Open Market Prices",
        evidence: [
          `Modal price: ₹${marketSignal.modalPrice}/Q (+₹${diff} vs MSP)`,
          marketSignal.changePct != null ? `Trend change: ${marketSignal.changePct >= 0 ? "+" : ""}${marketSignal.changePct}%` : null
        ].filter(Boolean),
        source: marketSignal.source
      });
    } else {
      actions.push({
        id: "market-track-mandi",
        title: `Compare ${marketSignal.commodity} mandi rates against MSP`,
        reason: `Latest ${marketSignal.market} modal quote is ₹${marketSignal.modalPrice}/Q vs MSP ₹${marketSignal.mspBenchmark}/Q (+₹${diff}/Q). Track arrivals before selling.`,
        priority: "low",
        category: "Market Intelligence",
        dueBy: "This week",
        actionPath: "/market",
        actionLabel: "Open Market Prices",
        evidence: [
          `Latest modal quote (${marketSignal.market}): ₹${marketSignal.modalPrice}/Q`,
          `CCEA Government MSP: ₹${marketSignal.mspBenchmark}/Q`
        ],
        source: marketSignal.source
      });
    }
  }

  // Fallback low-priority check if fewer than 2 actions triggered
  if (actions.length < 2) {
    actions.push({
      id: "weekly-field-walk",
      title: `Log weekly ${activeCropName} field observation`,
      reason: "Record growth, moisture, or input usage in Farm History to sharpen yield and profit forecasts.",
      priority: "low",
      category: "Farm Records",
      dueBy: "This week",
      actionPath: "/farm-history",
      actionLabel: "Open Farm History",
      evidence: ["Routine agronomic monitoring rule"],
      source: "official_dataset"
    });
  }

  const ranked = actions
    .sort((a, b) => (PRIORITY_RANK[b.priority] || 0) - (PRIORITY_RANK[a.priority] || 0))
    .slice(0, 5);

  return {
    actions: ranked,
    count: ranked.length,
    district,
    activeCrop: activeCropName,
    signals: {
      weather: {
        available: Boolean(weather),
        temperatureC: Number.isFinite(tempC) ? Math.round(tempC) : null,
        humidityPercent: Number.isFinite(humidity) ? Math.round(humidity) : null,
        rain48hMm: weather ? Number(totalRain48h.toFixed(1)) : null
      },
      crop: {
        cropName: activeCropName,
        hasCycle: Boolean(activeCycle),
        stage: activeCycle?.currentStage || null
      },
      soil: {
        hasAssessment: Boolean(soilAssessment),
        ph: soilAssessment?.soilParameters?.ph?.value ?? regionalSoil?.ph ?? null,
        source: soilAssessment ? (soilAssessment.source || "Soil Assessment") : `${district} benchmark`
      },
      irrigation: {
        status: irrigationGuidance?.status || "insufficient-data"
      },
      market: marketSignal
        ? {
            commodity: marketSignal.commodity,
            modalPrice: marketSignal.modalPrice,
            mspBenchmark: marketSignal.mspBenchmark
          }
        : null
    },
    source: weather && !weather.cacheHit ? "live_api" : "official_dataset"
  };
}
