import { findNearbyAgroInputShops, getOfficers } from "../services/agriculturalOfficersService.js";
import Farm from "../models/Farm.js";
import { findFarmByIdAndOwner, isFallbackMode } from "../config/fallbackStore.js";

import logger from "../utils/logger.js";
export const listOfficers = async (req, res) => {
  try {
    const { district, taluk, category, farmId } = req.query;

    let targetDistrict = district || "";
    let targetTaluk = taluk || "";

    if (!targetDistrict && farmId && req.user?._id) {
      const farm = isFallbackMode()
        ? findFarmByIdAndOwner(farmId, req.user._id)
        : await Farm.findOne({ _id: farmId, owner: req.user._id });
      if (farm) {
        targetDistrict = farm.district || targetDistrict;
        targetTaluk = farm.taluk || farm.village || targetTaluk;
      }
    } else if (!targetDistrict && req.user) {
      targetDistrict = req.user.district || "Raichur";
      targetTaluk = req.user.taluk || req.user.village || "";
    }

    const officers = getOfficers({
      district: targetDistrict,
      taluk: targetTaluk,
      category
    });

    return res.status(200).json({
      success: true,
      source: "official_dataset",
      count: officers.length,
      total: officers.length,
      filter: { district: targetDistrict, taluk: targetTaluk, category },
      officers,
      data: officers,
      disclaimer: "Contacts represent verified public agricultural extension offices. Officer postings may vary periodically. For 24/7 nationwide telephone assistance in Kannada or English, contact the Kisan Call Center at 1800-180-1551.",
      provenance: "Department of Agriculture, Government of Karnataka (agri.karnataka.gov.in) & ICAR-ATARI KVK Directory."
    });
  } catch (error) {
    logger.error({ err: error?.message || String(error) }, "Officers directory lookup error:");
    return res.status(500).json({
      success: false,
      message: "Could not retrieve agricultural officers directory."
    });
  }
};

export const listNearbyAgroShops = async (req, res) => {
  try {
    const { district, taluk, farmId, latitude, longitude } = req.query;

    let targetDistrict = district || "";
    let targetTaluk = taluk || "";
    let targetLat = latitude != null && latitude !== "" ? Number(latitude) : null;
    let targetLng = longitude != null && longitude !== "" ? Number(longitude) : null;

    if (farmId && req.user?._id) {
      const farm = isFallbackMode()
        ? findFarmByIdAndOwner(farmId, req.user._id)
        : await Farm.findOne({ _id: farmId, owner: req.user._id });
      if (farm) {
        targetDistrict = targetDistrict || farm.district || "";
        targetTaluk = targetTaluk || farm.taluk || farm.village || "";
        if (!Number.isFinite(targetLat) && Number.isFinite(Number(farm.latitude))) {
          targetLat = Number(farm.latitude);
        }
        if (!Number.isFinite(targetLng) && Number.isFinite(Number(farm.longitude))) {
          targetLng = Number(farm.longitude);
        }
      }
    } else if (!targetDistrict && req.user) {
      targetDistrict = req.user.district || "Raichur";
      targetTaluk = targetTaluk || req.user.taluk || req.user.village || "";
    }

    const result = await findNearbyAgroInputShops({
      district: targetDistrict || "Raichur",
      taluk: targetTaluk,
      latitude: targetLat,
      longitude: targetLng
    });

    return res.status(200).json({
      success: true,
      ...result
    });
  } catch (error) {
    logger.error({ err: error?.message || String(error) }, "Nearby agro-input shops lookup error:");
    return res.status(500).json({
      success: false,
      message: "Could not retrieve nearby fertilizer and pesticide shops."
    });
  }
};
