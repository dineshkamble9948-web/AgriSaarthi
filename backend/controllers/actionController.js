import Farm from "../models/Farm.js";
import CropCycle from "../models/CropCycle.js";
import SoilAssessment from "../models/SoilAssessment.js";
import {
  findFarmByIdAndOwner,
  getFarmByOwner,
  isFallbackMode,
  listCropCyclesByFarm,
  listSoilAssessmentsByOwner
} from "../config/fallbackStore.js";
import { getWeatherForCoordinates, getWeatherForLocation } from "../services/weatherService.js";
import { createIrrigationRecommendation } from "../services/irrigationRecommendationService.js";
import { generateNextBestActions } from "../services/nextBestActionService.js";

import logger from "../utils/logger.js";
export const getNextBestActions = async (req, res) => {
  try {
    const requestedFarmId = typeof req.query?.farmId === "string" ? req.query.farmId.trim() : "";

    let farm = null;
    if (isFallbackMode()) {
      farm = requestedFarmId
        ? findFarmByIdAndOwner(requestedFarmId, req.user._id)
        : getFarmByOwner(req.user._id);
    } else {
      farm = requestedFarmId
        ? await Farm.findOne({ _id: requestedFarmId, owner: req.user._id }).lean()
        : await Farm.findOne({ owner: req.user._id }).sort({ createdAt: 1 }).lean();
    }

    if (requestedFarmId && !farm) {
      return res.status(404).json({ success: false, message: "Farm not found." });
    }

    const farmId = farm?._id || farm?.id;
    let cropCycles = [];
    let soilAssessment = null;

    if (farmId) {
      if (isFallbackMode()) {
        cropCycles = listCropCyclesByFarm(farmId, req.user._id);
        soilAssessment = listSoilAssessmentsByOwner(req.user._id, farmId)[0] || null;
      } else {
        const [cycles, soils] = await Promise.all([
          CropCycle.find({ farm: farmId, owner: req.user._id }).sort({ sowingDate: -1 }).lean(),
          SoilAssessment.find({ farmerId: req.user._id, farm: farmId }).sort({ retrievedAt: -1, createdAt: -1 }).limit(1).lean()
        ]);
        cropCycles = cycles;
        soilAssessment = soils[0] || null;
      }
    }

    let weather = null;
    const apiKey = process.env.OPENWEATHER_API_KEY?.trim();
    if (apiKey && farm) {
      try {
        if (Number.isFinite(farm.latitude) && Number.isFinite(farm.longitude)) {
          weather = await getWeatherForCoordinates(farm.latitude, farm.longitude, apiKey, farm.farmName);
        } else if (farm.location) {
          weather = await getWeatherForLocation(farm.location, farm.state || "Karnataka", apiKey);
        }
      } catch {
        weather = null;
      }
    }

    const irrigationGuidance = farm
      ? createIrrigationRecommendation({
          cropCycle: cropCycles[0] || null,
          weather,
          soilAssessment,
          soilType: farm.soilType || ""
        })
      : null;

    const result = generateNextBestActions({
      farm,
      weather,
      soilAssessment,
      cropCycles,
      irrigationGuidance
    });

    return res.status(200).json({
      success: true,
      farmId: farmId || null,
      farmName: farm?.farmName || "My Farm",
      generatedAt: new Date().toISOString(),
      ...result
    });
  } catch (error) {
    if (error?.name === "CastError") {
      return res.status(400).json({ success: false, message: "Farm ID is invalid." });
    }
    logger.error({ err: error?.message || String(error) }, "Next best action error:");
    return res.status(500).json({
      success: false,
      message: "Could not compute next best actions."
    });
  }
};
