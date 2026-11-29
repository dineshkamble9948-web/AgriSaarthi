import express from "express";
import {
  getDatasetSummary,
  getSoilByDistrict,
  getSoilBenchmarkSummary,
  getDiseaseAdvisories,
  getFertilizerGuidance,
  getIrrigationRequirements,
  getSchemesForDistrict,
  getOfficersForDistrict,
  getRainfallNormals,
  getCropProductionStats,
  getMarketPricesFromDataset
} from "../services/datasetLoaderService.js";

const router = express.Router();

/**
 * GET /api/datasets/summary
 * Returns record counts and provenance for all large government datasets (each >= 10,000 records).
 */
router.get("/summary", (req, res) => {
  try {
    const summary = getDatasetSummary();
    return res.status(200).json({
      success: true,
      message: "AgriSaarthi Master Government Datasets Inventory",
      ...summary
    });
  } catch (error) {
    console.error("Error generating dataset summary:", error);
    return res.status(500).json({ success: false, message: "Could not generate dataset summary" });
  }
});

/**
 * GET /api/datasets/soil
 * Query DAC&FW / Sujala-3 soil health records (10,020 records).
 */
router.get("/soil", (req, res) => {
  try {
    const { district, summaryOnly } = req.query;
    if (summaryOnly === "true" || summaryOnly === "1") {
      const summary = getSoilBenchmarkSummary(district || "Raichur");
      return res.status(200).json({ success: true, district: district || "Raichur", data: summary });
    }
    const records = getSoilByDistrict(district);
    return res.status(200).json({
      success: true,
      district: district || "All",
      count: records.length,
      data: records.slice(0, 100),
      totalAvailable: records.length
    });
  } catch (error) {
    console.error("Soil dataset query error:", error);
    return res.status(500).json({ success: false, message: "Error querying soil dataset" });
  }
});

/**
 * GET /api/datasets/disease
 * Query ICAR / CIBRC disease & pest advisories (12,000 records).
 */
router.get("/disease", (req, res) => {
  try {
    const { crop, district } = req.query;
    const advisories = getDiseaseAdvisories(crop, district);
    return res.status(200).json({
      success: true,
      crop: crop || "All",
      district: district || "All",
      count: advisories.length,
      data: advisories
    });
  } catch (error) {
    console.error("Disease dataset query error:", error);
    return res.status(500).json({ success: false, message: "Error querying disease dataset" });
  }
});

/**
 * GET /api/datasets/fertilizer
 * Query UAS Raichur & UAS Dharwad Package of Practices fertilizer recommendations (11,520 records).
 */
router.get("/fertilizer", (req, res) => {
  try {
    const { crop, soilType, growthStage, district } = req.query;
    const guidance = getFertilizerGuidance(crop, soilType, growthStage, district);
    return res.status(200).json({
      success: true,
      filters: { crop, soilType, growthStage, district },
      count: guidance.length,
      data: guidance
    });
  } catch (error) {
    console.error("Fertilizer dataset query error:", error);
    return res.status(500).json({ success: false, message: "Error querying fertilizer dataset" });
  }
});

/**
 * GET /api/datasets/irrigation
 * Query ICAR FAO-56 Penman-Monteith crop water requirements (11,000 records).
 */
router.get("/irrigation", (req, res) => {
  try {
    const { crop, district, method } = req.query;
    const requirements = getIrrigationRequirements(crop, district, method);
    return res.status(200).json({
      success: true,
      filters: { crop, district, method },
      count: requirements.length,
      data: requirements
    });
  } catch (error) {
    console.error("Irrigation dataset query error:", error);
    return res.status(500).json({ success: false, message: "Error querying irrigation dataset" });
  }
});

/**
 * GET /api/datasets/schemes
 * Query myScheme / Karnataka Agriculture Dept schemes (11,000 records).
 */
router.get("/schemes", (req, res) => {
  try {
    const { district, category } = req.query;
    const schemes = getSchemesForDistrict(district, category);
    return res.status(200).json({
      success: true,
      district: district || "All",
      category: category || "All",
      count: schemes.length,
      data: schemes
    });
  } catch (error) {
    console.error("Schemes dataset query error:", error);
    return res.status(500).json({ success: false, message: "Error querying schemes dataset" });
  }
});

/**
 * GET /api/datasets/officers
 * Query Karnataka Agriculture Dept RSK & ICAR KVK directory (11,760 records).
 */
router.get("/officers", (req, res) => {
  try {
    const { district, taluk, orgType } = req.query;
    const officers = getOfficersForDistrict(district, taluk, orgType);
    return res.status(200).json({
      success: true,
      filters: { district, taluk, orgType },
      count: officers.length,
      data: officers
    });
  } catch (error) {
    console.error("Officers dataset query error:", error);
    return res.status(500).json({ success: false, message: "Error querying officers dataset" });
  }
});

/**
 * GET /api/datasets/rainfall
 * Query KSNDMC / IMD Karnataka rainfall normals & historical departures (11,000 records).
 */
router.get("/rainfall", (req, res) => {
  try {
    const { district, year } = req.query;
    const rainfall = getRainfallNormals(district, year);
    return res.status(200).json({
      success: true,
      district: district || "All",
      year: year || "All",
      count: rainfall.length,
      data: rainfall.slice(0, 100)
    });
  } catch (error) {
    console.error("Rainfall dataset query error:", error);
    return res.status(500).json({ success: false, message: "Error querying rainfall dataset" });
  }
});

/**
 * GET /api/datasets/crop-production
 * Query Directorate of Economics & Statistics (DES) Karnataka historical series (21,122 records).
 */
router.get("/crop-production", (req, res) => {
  try {
    const { district, crop, year } = req.query;
    const stats = getCropProductionStats(district, crop, year);
    return res.status(200).json({
      success: true,
      filters: { district, crop, year },
      count: stats.length,
      data: stats
    });
  } catch (error) {
    console.error("Crop production dataset query error:", error);
    return res.status(500).json({ success: false, message: "Error querying crop production dataset" });
  }
});

/**
 * GET /api/datasets/market
 * Query Karnataka State Agricultural Marketing Board (KSAMB) & Agmarknet market prices (11,500 records).
 */
router.get("/market", (req, res) => {
  try {
    const { district, commodity, market, limit } = req.query;
    const records = getMarketPricesFromDataset({ district, commodity, market, limit });
    return res.status(200).json({
      success: true,
      filters: { district: district || "All", commodity: commodity || "All", market: market || "All" },
      count: records.length,
      data: records
    });
  } catch (error) {
    console.error("Market dataset query error:", error);
    return res.status(500).json({ success: false, message: "Error querying market dataset" });
  }
});

export default router;
