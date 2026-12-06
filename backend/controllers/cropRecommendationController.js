import fs from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  getKarnatakaDistricts,
  getKarnatakaTaluks,
  getKarnatakaSoilProfile,
  getKarnatakaRainfallProfile,
  enhanceCropRecommendations,
  getDistrictCropYieldStatistics,
  calculateSoilWaterBalance,
  KARNATAKA_AGRO_CLIMATIC_ZONES
} from "../services/karnatakaAgriculturalService.js";

import logger from "../utils/logger.js";
const REQUEST_TIMEOUT_MS = 25000;

export function getMlServiceHeaders(extra = {}) {
  const token = process.env.ML_INTERNAL_TOKEN?.trim();
  return token ? { ...extra, "X-Internal-Token": token } : { ...extra };
}

const featureRanges = {
  N: [0, 400],
  P: [0, 200],
  K: [0, 300],
  temperature: [-10, 60],
  humidity: [0, 100],
  ph: [0, 14],
  rainfall: [0, 5000]
};

const CROP_CENTROIDS = {
  arecanut: { N: 139.23, P: 54.07, K: 155.17, temperature: 26.61, humidity: 77.52, ph: 6.09, rainfall: 742.06 },
  bajra: { N: 75.83, P: 41.7, K: 30.74, temperature: 29.98, humidity: 57.42, ph: 6.63, rainfall: 573.81 },
  banana: { N: 149.95, P: 51.03, K: 175.64, temperature: 27.66, humidity: 78.93, ph: 6.41, rainfall: 285.12 },
  blackgram: { N: 20.13, P: 43.19, K: 37.09, temperature: 29.16, humidity: 70.45, ph: 6.57, rainfall: 582.04 },
  cardamom: { N: 77.77, P: 42.04, K: 98.86, temperature: 23.99, humidity: 76.67, ph: 5.89, rainfall: 459.18 },
  cashew: { N: 61.65, P: 28.88, K: 60.8, temperature: 28.48, humidity: 76.8, ph: 6.05, rainfall: 945.88 },
  chickpea: { N: 24.32, P: 47.82, K: 32.05, temperature: 23.25, humidity: 46.07, ph: 6.68, rainfall: 164.77 },
  chilli: { N: 79.33, P: 50.91, K: 59.56, temperature: 26.39, humidity: 58.93, ph: 6.67, rainfall: 341.1 },
  coconut: { N: 150.08, P: 56.73, K: 152.42, temperature: 26.31, humidity: 78.64, ph: 6.45, rainfall: 588.78 },
  coffee: { N: 149.02, P: 40.95, K: 100.97, temperature: 23.87, humidity: 76.91, ph: 6.03, rainfall: 564.21 },
  cotton: { N: 74.5, P: 47.2, K: 68.63, temperature: 29.77, humidity: 61.09, ph: 6.69, rainfall: 529.89 },
  ginger: { N: 73.91, P: 48.66, K: 83.85, temperature: 25.06, humidity: 83.45, ph: 6.05, rainfall: 1761.87 },
  grapes: { N: 59.82, P: 45.44, K: 89.35, temperature: 24.67, humidity: 62.3, ph: 7.22, rainfall: 451.98 },
  groundnut: { N: 19.64, P: 49.79, K: 69.99, temperature: 28.99, humidity: 57.2, ph: 6.47, rainfall: 388.6 },
  guava: { N: 52.11, P: 29.81, K: 53.84, temperature: 25.84, humidity: 61.25, ph: 6.47, rainfall: 304.51 },
  horsegram: { N: 19.57, P: 29.02, K: 27.8, temperature: 24.62, humidity: 51.89, ph: 6.22, rainfall: 193.96 },
  jowar: { N: 54.35, P: 29.89, K: 33.17, temperature: 28.45, humidity: 52.92, ph: 6.49, rainfall: 353.49 },
  kidneybeans: { N: 31.96, P: 46.41, K: 39.71, temperature: 23.17, humidity: 60.83, ph: 6.52, rainfall: 1411.64 },
  maize: { N: 95.89, P: 46.04, K: 50.31, temperature: 24.83, humidity: 63.69, ph: 6.46, rainfall: 476.09 },
  mango: { N: 85.25, P: 30.16, K: 85.24, temperature: 27.69, humidity: 51.6, ph: 6.46, rainfall: 243.46 },
  mothbeans: { N: 19.94, P: 27.97, K: 23.87, temperature: 31.46, humidity: 54.4, ph: 6.86, rainfall: 447.9 },
  mulberry: { N: 122.42, P: 46.81, K: 80.2, temperature: 24.02, humidity: 68.55, ph: 6.58, rainfall: 297.04 },
  mungbean: { N: 20.21, P: 43.26, K: 37.38, temperature: 29.63, humidity: 66.63, ph: 6.62, rainfall: 578.31 },
  muskmelon: { N: 73.26, P: 48.33, K: 73.17, temperature: 32.84, humidity: 40.69, ph: 6.53, rainfall: 116.61 },
  onion: { N: 73.71, P: 48.22, K: 59.36, temperature: 24.09, humidity: 56.26, ph: 6.5, rainfall: 373.83 },
  papaya: { N: 151.47, P: 46.61, K: 150.79, temperature: 27.96, humidity: 69.28, ph: 6.48, rainfall: 276.21 },
  pepper: { N: 81.67, P: 39.88, K: 101.7, temperature: 25.47, humidity: 79.91, ph: 5.99, rainfall: 833.25 },
  pigeonpeas: { N: 20.11, P: 47.62, K: 31.77, temperature: 27.4, humidity: 53.02, ph: 6.71, rainfall: 364.44 },
  pomegranate: { N: 44.63, P: 35.54, K: 60.2, temperature: 27.99, humidity: 47.3, ph: 6.45, rainfall: 348.74 },
  ragi: { N: 52.95, P: 29.0, K: 33.07, temperature: 25.58, humidity: 63.58, ph: 6.32, rainfall: 680.44 },
  rice: { N: 95.35, P: 47.23, K: 49.4, temperature: 26.6, humidity: 85.09, ph: 6.22, rainfall: 1388.94 },
  sapota: { N: 51.84, P: 29.81, K: 53.23, temperature: 28.54, humidity: 69.36, ph: 6.6, rainfall: 299.01 },
  sesame: { N: 47.41, P: 30.93, K: 31.95, temperature: 27.02, humidity: 45.86, ph: 6.55, rainfall: 169.36 },
  sugarcane: { N: 239.63, P: 79.88, K: 131.42, temperature: 28.17, humidity: 67.6, ph: 6.69, rainfall: 412.74 },
  sunflower: { N: 71.11, P: 47.18, K: 52.27, temperature: 26.09, humidity: 53.66, ph: 6.63, rainfall: 348.83 },
  tobacco: { N: 78.58, P: 28.92, K: 100.9, temperature: 23.77, humidity: 60.76, ph: 6.31, rainfall: 205.26 },
  tomato: { N: 99.74, P: 53.43, K: 77.67, temperature: 22.78, humidity: 65.5, ph: 6.41, rainfall: 305.78 },
  turmeric: { N: 73.23, P: 48.44, K: 72.37, temperature: 25.06, humidity: 79.17, ph: 6.29, rainfall: 1302.69 },
  watermelon: { N: 73.14, P: 48.53, K: 74.39, temperature: 32.4, humidity: 41.45, ph: 6.52, rainfall: 117.2 }
};

const STDS = {
  N: 51.96,
  P: 13.35,
  K: 45.96,
  temperature: 3.81,
  humidity: 13.03,
  ph: 0.51,
  rainfall: 629.36
};

const featureList = ["N", "P", "K", "temperature", "humidity", "ph", "rainfall"];

export const predictCropFallback = (inputs) => {
  const dists = Object.entries(CROP_CENTROIDS).map(([crop, c]) => {
    let dist = 0;
    for (const f of featureList) {
      const val = inputs[f] != null ? inputs[f] : c[f];
      const diff = (val - c[f]) / STDS[f];
      dist += diff * diff;
    }
    return { crop, dist };
  });

  dists.sort((a, b) => a.dist - b.dist);
  const top = dists.slice(0, 3);
  const minD = top[0].dist;
  const unnorm = top.map((t) => ({ crop: t.crop, val: Math.exp(-(t.dist - minD) / 2) }));
  const sumVal = unnorm.reduce((acc, u) => acc + u.val, 0);

  return top.map((t, idx) => ({
    crop: t.crop,
    score: +(unnorm[idx].val / sumVal).toFixed(4),
    score_percent: +((unnorm[idx].val / sumVal) * 100).toFixed(2)
  }));
};

/**
 * Controller to fetch all Karnataka districts
 */
export const getDistricts = (req, res) => {
  try {
    const districts = getKarnatakaDistricts();
    return res.status(200).json({
      success: true,
      state: "Karnataka",
      districts
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * Controller to fetch taluks for a given Karnataka district
 */
export const getTaluks = (req, res) => {
  try {
    const { district } = req.query;
    const taluks = getKarnatakaTaluks(district);
    return res.status(200).json({
      success: true,
      district: district || "Raichur",
      taluks
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * Controller to fetch soil benchmark profile for Karnataka district/taluk
 */
export const getRegionalSoil = (req, res) => {
  try {
    const { district, taluk } = req.query;
    const profile = getKarnatakaSoilProfile(district, taluk);
    return res.status(200).json({
      success: true,
      soil: profile
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * Controller to fetch normal rainfall for Karnataka district/taluk
 */
export const getRegionalRainfall = (req, res) => {
  try {
    const { district, taluk } = req.query;
    const rainfall = getKarnatakaRainfallProfile(district, taluk);
    return res.status(200).json({
      success: true,
      rainfall
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * Controller to fetch official Directorate of Economics & Statistics (DES) crop yield benchmarks
 */
export const getRegionalCropYields = (req, res) => {
  try {
    const { district, crop, area } = req.query;
    const yieldStats = getDistrictCropYieldStatistics(district, crop, area);
    return res.status(200).json({
      success: true,
      data: yieldStats,
      yieldStats
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * Controller to compute agro-climatic root zone soil moisture balance
 */
export const getRegionalSoilMoisture = (req, res) => {
  try {
    const { soilType, district, temperatureC, humidityPercent, rainfallMm } = req.query;
    const weather = {
      temperatureC: temperatureC != null ? Number(temperatureC) : 28,
      humidityPercent: humidityPercent != null ? Number(humidityPercent) : 65,
      rainfallMm: rainfallMm != null ? Number(rainfallMm) : 0
    };
    const moisture = calculateSoilWaterBalance({ soilType, weather, district });
    return res.status(200).json({
      success: true,
      data: moisture,
      moisture
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * Enhanced Crop Recommendation Controller with Karnataka Government datasets integration
 */
export const recommendCrops = async (req, res) => {
  const inputs = req.body;

  if (!inputs || typeof inputs !== "object" || Array.isArray(inputs)) {
    return res.status(400).json({
      success: false,
      message: "Provide all seven numeric crop inputs."
    });
  }

  const {
    district,
    taluk,
    season,
    is_actual_soil_test = false
  } = inputs;

  // Validate numeric parameters
  for (const [feature, [minimum, maximum]] of Object.entries(featureRanges)) {
    const value = inputs[feature];
    if (typeof value !== "number" || !Number.isFinite(value) || value < minimum || value > maximum) {
      return res.status(400).json({
        success: false,
        message: `${feature} must be a number from ${minimum} to ${maximum}.`
      });
    }
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  let mlResponse = null;

  try {
    const mlApiUrl = (process.env.ML_API_URL || "http://localhost:8000").replace(/\/+$/, "");
    const response = await fetch(`${mlApiUrl}/recommend`, {
      method: "POST",
      headers: getMlServiceHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(inputs),
      signal: controller.signal
    });

    if (response.status === 422) {
      return res.status(400).json({
        success: false,
        message: "One or more crop inputs are invalid."
      });
    }

    if (response.ok) {
      mlResponse = await response.json();
    } else {
      logger.warn(`Crop ML service returned HTTP ${response.status}. Using agronomic fallback.`);
    }
  } catch (error) {
    logger.warn({ err: error.message }, "Crop ML service unreachable or timed out; using agronomic fallback");
  } finally {
    clearTimeout(timeout);
  }

  // If ML service succeeded and already has enhanced recommendations, return directly
  if (mlResponse?.top_three_recommendations) {
    return res.status(200).json({
      success: true,
      source: "ml_model",
      advisory_disclaimer: "Crop predictions are advisory decision support tools based on trained ML patterns and historical benchmarks.",
      recommendations: mlResponse.recommendations || mlResponse.top_three_recommendations.map(r => ({
        crop: r.crop,
        score: +(r.suitability_score / 100).toFixed(4),
        score_percent: r.suitability_score
      })),
      top_three_recommendations: mlResponse.top_three_recommendations,
      location: mlResponse.location,
      regional_soil_profile: mlResponse.regional_soil_profile,
      regional_rainfall_profile: mlResponse.regional_rainfall_profile,
      soil_health_deficiencies: mlResponse.soil_health_deficiencies,
      soil_management_suggestions: mlResponse.soil_management_suggestions,
      score_note: mlResponse.score_note || "Crop predictions generated using Random Forest and validated with agricultural benchmarks."
    });
  }

  // Base predictions from ML service or centroid fallback
  const baseRecs = mlResponse?.recommendations || predictCropFallback(inputs);
  const predictionSource = mlResponse?.recommendations ? "ml_model" : "fallback";

  // If district or Karnataka context is provided, enhance using Karnataka dataset engine
  if (district || taluk || season) {
    const enhanced = enhanceCropRecommendations(
      baseRecs,
      inputs,
      district || "Raichur",
      taluk || "",
      season || "Kharif",
      Boolean(is_actual_soil_test)
    );

    return res.status(200).json({
      success: true,
      source: predictionSource,
      advisory_disclaimer: "Crop predictions are advisory decision support tools based on trained ML patterns and historical benchmarks.",
      recommendations: enhanced.top_three_recommendations.map(r => ({
        crop: r.crop,
        score: +(r.suitability_score / 100).toFixed(4),
        score_percent: r.suitability_score
      })),
      top_three_recommendations: enhanced.top_three_recommendations,
      location: enhanced.location,
      regional_soil_profile: enhanced.regional_soil_profile,
      regional_rainfall_profile: enhanced.regional_rainfall_profile,
      soil_health_deficiencies: enhanced.soil_health_deficiencies,
      soil_management_suggestions: enhanced.soil_management_suggestions,
      score_note: "Recommendations paired with Karnataka soil benchmarks and historical district production records."
    });
  }

  // Backwards compatibility response
  return res.status(200).json({
    success: true,
    source: predictionSource,
    advisory_disclaimer: "Crop predictions are advisory decision support tools based on trained ML patterns and historical benchmarks.",
    recommendations: baseRecs,
    score_note: mlResponse?.score_note || "Recommendations calculated using verified agronomic baseline profiles while the primary ML service is connecting."
  });
};

export const getCropModelInfo = async (req, res) => {
  try {
    const mlApiUrl = (process.env.ML_API_URL || "http://localhost:8000").replace(/\/+$/, "");
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3000);
    try {
      const resp = await fetch(`${mlApiUrl}/model-info`, {
        headers: getMlServiceHeaders(),
        signal: controller.signal
      });
      clearTimeout(timeout);
      if (resp.ok) {
        const data = await resp.json();
        return res.status(200).json({ ...data, source: "ml_model" });
      }
    } catch {
      clearTimeout(timeout);
    }

    const metaPath = resolve(dirname(fileURLToPath(import.meta.url)), "../../ml-service/model_metadata.json");
    if (fs.existsSync(metaPath)) {
      const metadata = JSON.parse(fs.readFileSync(metaPath, "utf-8"));
      return res.status(200).json({
        success: true,
        source: "ml_model",
        model_type: metadata.model_type,
        training_date: metadata.trained_at_utc,
        evaluation_protocol: metadata.evaluation_protocol || metadata.metrics?.evaluation_protocol,
        accuracy: metadata.metrics?.accuracy,
        in_distribution_accuracy: metadata.metrics?.in_distribution_accuracy ?? metadata.metrics?.accuracy,
        f1: metadata.metrics?.f1_weighted,
        cv_folds: metadata.metrics?.cv_folds,
        cv_accuracy_mean: metadata.metrics?.cv_accuracy_mean,
        cv_accuracy_std: metadata.metrics?.cv_accuracy_std,
        cv_accuracy_summary: metadata.metrics?.cv_accuracy_summary,
        per_class_metrics: metadata.metrics?.per_class_metrics,
        limitations: metadata.limitations,
        artifacts: metadata.artifacts,
        class_list: metadata.class_names || [],
        dataset_name: metadata.dataset?.source_file,
        advisory_disclaimer: "ML predictions are advisory decision support tools only."
      });
    }
    return res.status(404).json({ success: false, message: "Model metadata not found." });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * Controller to fetch official Karnataka 10 Agro-Climatic Zones
 */
export const getAgroClimaticZones = (req, res) => {
  try {
    return res.status(200).json({
      success: true,
      state: "Karnataka",
      zones: KARNATAKA_AGRO_CLIMATIC_ZONES
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};
