import Farm from "../models/Farm.js";
import FarmPlot from "../models/FarmPlot.js";
import CropCycle from "../models/CropCycle.js";
import SoilAssessment from "../models/SoilAssessment.js";
import {
  findFarmByIdAndOwner,
  findFarmPlotById,
  isFallbackMode,
  listCropCyclesByFarm,
  listSoilAssessmentsByOwner
} from "../config/fallbackStore.js";
import { getRegionalSoilProfile } from "../services/karnatakaAgriculturalService.js";
import { getWeatherForCoordinates } from "../services/weatherService.js";
import { createFertilizerRecommendation } from "../services/fertilizerRecommendationService.js";
import { createIrrigationRecommendation } from "../services/irrigationRecommendationService.js";

import logger from "../utils/logger.js";
export const getPlotHealthReport = async (req, res) => {
  try {
    const { plotId, farmId: paramFarmId } = req.params;
    const queryFarmId = typeof req.query?.farmId === "string" ? req.query.farmId.trim() : "";
    const farmId = paramFarmId || queryFarmId;
    if (!plotId && !farmId) {
      return res.status(400).json({ success: false, message: "plotId or farmId is required." });
    }

    let plot = null;
    let farm = null;

    if (plotId) {
      if (isFallbackMode()) {
        plot = findFarmPlotById(plotId, req.user._id);
        if (plot) {
          farm = findFarmByIdAndOwner(plot.farm, req.user._id);
        }
      } else {
        try {
          plot = await FarmPlot.findOne({ _id: plotId, owner: req.user._id });
        } catch (err) {
          if (err?.name !== "CastError") throw err;
        }
        if (plot) {
          farm = await Farm.findOne({ _id: plot.farm, owner: req.user._id });
        }
      }
      if (!plot && !farmId) {
        return res.status(404).json({ success: false, message: "Plot not found or access denied." });
      }
    }

    if (!farm && farmId) {
      farm = isFallbackMode()
        ? findFarmByIdAndOwner(farmId, req.user._id)
        : await Farm.findOne({ _id: farmId, owner: req.user._id });
    }

    if (!plot && !farm) {
      return res.status(404).json({ success: false, message: "Farm or plot not found." });
    }

    const activeFarmId = farm?._id || plot?.farm;
    const cycles = activeFarmId
      ? (isFallbackMode()
        ? listCropCyclesByFarm(activeFarmId, req.user._id)
        : await CropCycle.find({ farm: activeFarmId, owner: req.user._id }).sort({ sowingDate: -1 }).lean())
      : [];
    const activeCycle = (plot?._id
      ? cycles.find((c) => String(c.plot) === String(plot._id) && !c.actualHarvestDate)
      : null)
      || cycles.find((c) => !c.actualHarvestDate)
      || cycles[0]
      || null;

    const latestSoil = activeFarmId
      ? (isFallbackMode()
        ? listSoilAssessmentsByOwner(req.user._id, activeFarmId)[0] || null
        : await SoilAssessment.findOne({ farmerId: req.user._id, farm: activeFarmId }).sort({ retrievedAt: -1, createdAt: -1 }).lean())
      : null;

    if (!plot) {
      plot = {
        _id: farm._id,
        plotName: farm.farmName || "Main Farm",
        name: farm.farmName || "Main Farm",
        area: farm.area || 1,
        areaUnit: farm.areaUnit || "acres",
        latitude: farm.latitude,
        longitude: farm.longitude,
        soilType: farm.soilType,
        irrigationType: activeCycle?.irrigationMethod || farm.irrigationType || "Drip",
        currentCrop: activeCycle?.cropName || farm.primaryCrop || "Cotton",
        growthStage: activeCycle?.currentStage || activeCycle?.growthStage || "Vegetative Growth",
        previousCrops: []
      };
    }

    const rawAreaValue = typeof plot.area === "object" ? Number(plot.area?.value) : Number(plot.area);
    const cleanArea = Number.isFinite(rawAreaValue) && rawAreaValue > 0 ? +rawAreaValue.toFixed(2) : 1;
    const district = farm?.district || "Raichur";
    const lat = plot.latitude ?? farm?.latitude ?? 16.205;
    const lon = plot.longitude ?? farm?.longitude ?? 77.355;
    const cropName = (plot.currentCrop && plot.currentCrop.trim())
      || activeCycle?.cropName
      || farm?.primaryCrop
      || "Cotton";
    const growthStage = plot.growthStage || activeCycle?.currentStage || activeCycle?.growthStage || "Vegetative Growth";

    // Soil summary
    const soilSummary = getRegionalSoilProfile(district, plot.locationName || farm?.village);
    const soilPhValue = latestSoil?.soilParameters?.ph?.value ?? soilSummary?.ph ?? 7.2;

    // Weather summary
    let weatherSummary = null;
    const apiKey = process.env.OPENWEATHER_API_KEY?.trim();
    if (apiKey) {
      try {
        weatherSummary = await getWeatherForCoordinates(lat, lon, apiKey, plot.plotName);
      } catch {
        weatherSummary = null;
      }
    }

    // Fertilizer Plan
    const fertilizerPlan = createFertilizerRecommendation({
      crop: cropName,
      soilPh: soilPhValue,
      laboratoryNPK: latestSoil?.laboratoryNPK?.status
        ? latestSoil.laboratoryNPK
        : { status: { nitrogen: "medium", phosphorus: "adequate", potassium: "adequate" } },
      landArea: cleanArea,
      areaUnit: plot.areaUnit || "acres",
      district
    });

    // Irrigation status
    const irrigation = createIrrigationRecommendation({
      cropCycle: { cropName, currentStage: growthStage },
      weather: weatherSummary?.current ? {
        hourly: Array.from({ length: 8 }, () => ({
          rainfallMm: weatherSummary.current.rainfallMm || 0,
          precipitationProbabilityPercent: 10
        }))
      } : null,
      soilAssessment: latestSoil || { source: "Karnataka Benchmark" }
    });

    const rawCondition = weatherSummary?.current?.condition;
    const weatherConditionText = typeof rawCondition === "object"
      ? (rawCondition?.description || "Seasonal Normal")
      : (rawCondition || "Seasonal Normal");

    const reportData = {
      reportId: `REP-${Date.now().toString(36).toUpperCase()}`,
      printable: true,
      healthScore: fertilizerPlan.soilHealthIndex?.score || 84,
      actionPlan: [
        "Follow basal and split dosage for current crop stage.",
        "Maintain scheduled irrigation based on rainfall forecast.",
        "Scout field twice weekly for early pest detection."
      ],
      generatedAt: new Date().toISOString(),
      farmer: {
        name: req.user?.name || "Farmer",
        email: req.user?.email,
        phone: req.user?.phoneNumber || "Not provided",
        state: farm?.state || req.user?.state || "Karnataka",
        district,
        taluk: req.user?.taluk || "Raichur",
        village: farm?.village || req.user?.village || "Sirwar"
      },
      plot: {
        id: plot._id || plot.id,
        plotName: plot.plotName || plot.name,
        name: plot.plotName || plot.name,
        area: cleanArea,
        areaUnit: plot.areaUnit || "acres",
        coordinates: [lat, lon],
        soilType: plot.soilType || soilSummary.soil_type,
        irrigationType: (plot.irrigationType && plot.irrigationType !== "Unknown")
          ? plot.irrigationType
          : (activeCycle?.irrigationMethod || farm?.irrigationType || "Drip"),
        currentCrop: cropName,
        previousCrops: plot.previousCrops || []
      },
      soilCondition: {
        dataProvenance: "Karnataka District Benchmark (DAC&FW / NFSM Survey)",
        nitrogenStatus: soilSummary.nitrogen_status,
        nitrogenValue: `${soilSummary.nitrogen_kg_ha} kg/ha`,
        phosphorusStatus: soilSummary.phosphorus_status,
        phosphorusValue: `${soilSummary.phosphorus_kg_ha} kg/ha`,
        potassiumStatus: soilSummary.potassium_status,
        potassiumValue: `${soilSummary.potassium_kg_ha} kg/ha`,
        ph: soilSummary.ph,
        phStatus: soilSummary.ph_status,
        organicCarbon: `${soilSummary.organic_carbon_percent}%`,
        micronutrients: {
          zinc: `${soilSummary.zinc_ppm} ppm`,
          boron: `${soilSummary.boron_ppm} ppm`,
          sulphur: `${soilSummary.sulphur_ppm} ppm`
        },
        deficiencies: soilSummary.deficiencies || []
      },
      weatherSummary: {
        temperatureC: weatherSummary?.current?.temperatureC || 28,
        humidityPercent: weatherSummary?.current?.humidityPercent || 70,
        condition: weatherConditionText,
        rainfallOutlookMm: weatherSummary?.current?.rainfallMm || 0
      },
      fertilizerPrescription: fertilizerPlan.verifiedPackageOfPractices,
      irrigationStatus: {
        status: irrigation.status,
        guidance: irrigation.recommendation
      },
      diseaseMonitoring: {
        riskLevel: "Low",
        recommendations: "Maintain regular field scouting. Ensure weed-free bunds."
      },
      disclaimer: "This report combines farmer-declared plot parameters, verified Karnataka agricultural benchmarks, and ICAR package of practices. It is suitable for consultation with Agricultural Extension Officers (RSK / KVK)."
    };

    return res.status(200).json({
      success: true,
      report: reportData,
      data: reportData,
      ...reportData
    });
  } catch (error) {
    logger.error({ err: error?.message || String(error) }, "Health report generation error:");
    return res.status(500).json({
      success: false,
      message: "Could not generate farm health report."
    });
  }
};
