import express from "express";
import protect from "../middleware/authMiddleware.js";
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

// Protect every dataset route behind JWT authentication
router.use(protect);

const MAX_LIMIT = 100;

function parsePagination(query = {}) {
  const rawLimit = Number(query.limit);
  const rawPage = Number(query.page);
  const limit = Number.isFinite(rawLimit) && rawLimit > 0
    ? Math.min(Math.floor(rawLimit), MAX_LIMIT)
    : 50;
  const page = Number.isFinite(rawPage) && rawPage > 0 ? Math.floor(rawPage) : 1;
  const offset = (page - 1) * limit;
  return { page, limit, offset };
}

function paginate(items, query) {
  const { page, limit, offset } = parsePagination(query);
  const total = Array.isArray(items) ? items.length : 0;
  const data = Array.isArray(items) ? items.slice(offset, offset + limit) : [];
  return {
    page,
    limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / limit)),
    count: data.length,
    data
  };
}

/**
 * GET /api/datasets/summary
 * Returns record counts and provenance for datasets.
 */
router.get("/summary", (req, res) => {
  try {
    const summary = getDatasetSummary();
    return res.status(200).json({
      success: true,
      message: "AgriSaarthi Master Agricultural Datasets Inventory",
      ...summary
    });
  } catch (error) {
    console.error("Error generating dataset summary:", error);
    return res.status(500).json({ success: false, message: "Could not generate dataset summary" });
  }
});

/**
 * GET /api/datasets/soil
 */
router.get("/soil", (req, res) => {
  try {
    const { district, summaryOnly } = req.query;
    if (summaryOnly === "true" || summaryOnly === "1") {
      const summary = getSoilBenchmarkSummary(district || "Raichur");
      return res.status(200).json({ success: true, district: district || "Raichur", data: summary });
    }
    const records = getSoilByDistrict(district);
    const paged = paginate(records, req.query);
    return res.status(200).json({
      success: true,
      district: district || "All",
      totalAvailable: records.length,
      ...paged
    });
  } catch (error) {
    console.error("Soil dataset query error:", error);
    return res.status(500).json({ success: false, message: "Error querying soil dataset" });
  }
});

/**
 * GET /api/datasets/disease
 */
router.get("/disease", (req, res) => {
  try {
    const { crop, district } = req.query;
    const advisories = getDiseaseAdvisories(crop, district);
    const paged = paginate(advisories, req.query);
    return res.status(200).json({
      success: true,
      crop: crop || "All",
      district: district || "All",
      ...paged
    });
  } catch (error) {
    console.error("Disease dataset query error:", error);
    return res.status(500).json({ success: false, message: "Error querying disease dataset" });
  }
});

/**
 * GET /api/datasets/fertilizer
 */
router.get("/fertilizer", (req, res) => {
  try {
    const { crop, soilType, growthStage, district } = req.query;
    const guidance = getFertilizerGuidance(crop, soilType, growthStage, district);
    const paged = paginate(guidance, req.query);
    return res.status(200).json({
      success: true,
      filters: { crop, soilType, growthStage, district },
      ...paged
    });
  } catch (error) {
    console.error("Fertilizer dataset query error:", error);
    return res.status(500).json({ success: false, message: "Error querying fertilizer dataset" });
  }
});

/**
 * GET /api/datasets/irrigation
 */
router.get("/irrigation", (req, res) => {
  try {
    const { crop, district, method } = req.query;
    const requirements = getIrrigationRequirements(crop, district, method);
    const paged = paginate(requirements, req.query);
    return res.status(200).json({
      success: true,
      filters: { crop, district, method },
      ...paged
    });
  } catch (error) {
    console.error("Irrigation dataset query error:", error);
    return res.status(500).json({ success: false, message: "Error querying irrigation dataset" });
  }
});

/**
 * GET /api/datasets/schemes
 */
router.get("/schemes", (req, res) => {
  try {
    const { district, category } = req.query;
    const schemes = getSchemesForDistrict(district, category);
    const paged = paginate(schemes, req.query);
    return res.status(200).json({
      success: true,
      district: district || "All",
      category: category || "All",
      ...paged
    });
  } catch (error) {
    console.error("Schemes dataset query error:", error);
    return res.status(500).json({ success: false, message: "Error querying schemes dataset" });
  }
});

/**
 * GET /api/datasets/officers
 */
router.get("/officers", (req, res) => {
  try {
    const { district, taluk, orgType } = req.query;
    const officers = getOfficersForDistrict(district, taluk, orgType);
    const paged = paginate(officers, req.query);
    return res.status(200).json({
      success: true,
      filters: { district, taluk, orgType },
      ...paged
    });
  } catch (error) {
    console.error("Officers dataset query error:", error);
    return res.status(500).json({ success: false, message: "Error querying officers dataset" });
  }
});

/**
 * GET /api/datasets/rainfall
 */
router.get("/rainfall", (req, res) => {
  try {
    const { district, year } = req.query;
    const rainfall = getRainfallNormals(district, year);
    const paged = paginate(rainfall, req.query);
    return res.status(200).json({
      success: true,
      district: district || "All",
      year: year || "All",
      ...paged
    });
  } catch (error) {
    console.error("Rainfall dataset query error:", error);
    return res.status(500).json({ success: false, message: "Error querying rainfall dataset" });
  }
});

/**
 * GET /api/datasets/crop-production
 */
router.get("/crop-production", (req, res) => {
  try {
    const { district, crop, year } = req.query;
    const stats = getCropProductionStats(district, crop, year);
    const paged = paginate(stats, req.query);
    return res.status(200).json({
      success: true,
      filters: { district, crop, year },
      ...paged
    });
  } catch (error) {
    console.error("Crop production dataset query error:", error);
    return res.status(500).json({ success: false, message: "Error querying crop production dataset" });
  }
});

/**
 * GET /api/datasets/market
 */
router.get("/market", (req, res) => {
  try {
    const { district, commodity, market } = req.query;
    const { page, limit, offset } = parsePagination(req.query);
    const allMatched = getMarketPricesFromDataset({
      district,
      commodity,
      market,
      limit: Math.min(offset + limit, 200)
    });
    const data = allMatched.slice(offset, offset + limit);
    return res.status(200).json({
      success: true,
      filters: { district: district || "All", commodity: commodity || "All", market: market || "All" },
      page,
      limit,
      count: data.length,
      data
    });
  } catch (error) {
    console.error("Market dataset query error:", error);
    return res.status(500).json({ success: false, message: "Error querying market dataset" });
  }
});

export default router;
