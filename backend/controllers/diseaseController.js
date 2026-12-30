import {
  createDiseaseReport,
  listDiseaseReportsByOwner
} from "../config/fallbackStore.js";
import {
  getDiseaseCatalog,
  identifyDisease,
  PlantNetServiceError
} from "../services/plantNetDiseaseService.js";
import {
  diagnoseCropDiseaseAccurate,
  diagnoseBySymptoms,
  getCropPathologyReference,
  ICAR_CROP_PATHOLOGY_MATRIX
} from "../services/governmentDiseaseDiagnosisService.js";
import { getMlServiceHeaders } from "./cropRecommendationController.js";

import logger from "../utils/logger.js";
// Verified ICAR & CIBRC Plant Protection Advisory Knowledge Base
const ICAR_DISEASE_ADVISORY = {
  "Early Blight": {
    pathogen: "Alternaria solani",
    symptoms: ["Concentric dark brown rings ('target spots') on older leaves", "Yellowing chlorotic halos around lesions", "Premature defoliation"],
    culturalManagement: "Destroy and burn lower infected foliage. Ensure 2-year rotation with non-solanaceous crops.",
    biologicalControl: "Foliar spray of Trichoderma harzianum @ 5g/L or Pseudomonas fluorescens @ 10g/L.",
    chemicalControl: "Spray Mancozeb 75% WP @ 2.5 g/L or Azoxystrobin 23% SC @ 1 ml/L (Wait period: 3 days).",
    officialSource: "ICAR-IIHR & CIBRC Approved Fungicides Bulletin"
  },
  "Late Blight": {
    pathogen: "Phytophthora infestans",
    symptoms: ["Water-soaked dark lesions on foliage", "White downy mildew on leaf underside during high humidity", "Rapid black rot of stems"],
    culturalManagement: "Avoid overhead sprinkler irrigation; maintain adequate field drainage; burn infected haulms.",
    biologicalControl: "Prophylactic bio-fungicide seed and soil treatment with Trichoderma viride.",
    chemicalControl: "Prophylactic: Mancozeb 75% WP @ 2.5 g/L. Curative: Cymoxanil 8% + Mancozeb 64% WP @ 3 g/L.",
    officialSource: "ICAR-CPRI & UAS Dharwad Plant Pathology Department"
  },
  "Bacterial Spot": {
    pathogen: "Xanthomonas campestris / perforans",
    symptoms: ["Small, circular, dark water-soaked spots with yellow halos", "Cracked scab-like fruit lesions"],
    culturalManagement: "Use hot-water treated certified seeds (50°C for 25 min); avoid field work while plants are wet.",
    biologicalControl: "Seed treatment with Pseudomonas fluorescens @ 10g/kg seed.",
    chemicalControl: "Spray Copper Oxychloride 50% WP @ 2.5 g/L + Streptocycline @ 0.1 g/L.",
    officialSource: "ICAR-IARI Division of Plant Pathology"
  },
  "Yellow Leaf Curl": {
    pathogen: "Tomato Yellow Leaf Curl Virus (TYLCV - Vector: Whitefly)",
    symptoms: ["Upward curling and cupping of leaflets", "Severe bushiness and stunted growth", "No fruit formation"],
    culturalManagement: "Install 15 yellow sticky traps per acre; plant border rows of maize or sorghum as a living barrier.",
    biologicalControl: "Spray Neem oil (1500 ppm) @ 3-5 ml/L or Lecanicillium lecanii @ 5 g/L.",
    chemicalControl: "Spray Diafenthiuron 50% WP @ 1.2 g/L or Imidacloprid 17.8% SL @ 0.4 ml/L for whitefly control.",
    officialSource: "ICAR-IIHR National Vector Management Guidelines"
  },
  "Common Rust": {
    pathogen: "Puccinia sorghi",
    symptoms: ["Golden-brown to cinnamon-brown powdery pustules on both leaf surfaces"],
    culturalManagement: "Plant rust-tolerant hybrids; eradicate volunteer maize plants.",
    biologicalControl: "Foliar spray with Bacillus subtilis @ 5g/L.",
    chemicalControl: "Spray Mancozeb 75% WP @ 2.5 g/L or Azoxystrobin + Difenoconazole @ 1 ml/L.",
    officialSource: "ICAR-IIMR (Indian Institute of Maize Research)"
  },
  "Powdery Mildew": {
    pathogen: "Erysiphe / Podosphaera / Oidium spp.",
    symptoms: ["White talcum-like powdery fungal growth on upper leaf surfaces", "Curling and premature yellowing of foliage"],
    culturalManagement: "Improve plant spacing and air circulation; avoid excess nitrogen and evening overhead irrigation.",
    biologicalControl: "Spray wettable Sulphur 80% WP @ 2 g/L or Neem oil (1500 ppm) @ 4 ml/L.",
    chemicalControl: "Spray Hexaconazole 5% EC @ 1 ml/L or Penconazole 10% EC @ 0.5 ml/L or Azoxystrobin 23% SC @ 1 ml/L.",
    officialSource: "ICAR-IIHR & CIBRC Approved Fungicides Bulletin"
  },
  "Leaf Mold": {
    pathogen: "Passalora fulva (Cladosporium fulvum)",
    symptoms: ["Pale green/yellowish spots on upper leaf surface", "Olive-green to velvety purple mold on leaf underside"],
    culturalManagement: "Prune lower leaves for aeration; reduce greenhouse/canopy humidity.",
    biologicalControl: "Foliar spray with Trichoderma harzianum @ 5 g/L.",
    chemicalControl: "Spray Chlorothalonil 75% WP @ 2 g/L or Azoxystrobin 23% SC @ 1 ml/L.",
    officialSource: "ICAR-IIHR Horticultural Pathology Division"
  },
  "Septoria Leaf Spot": {
    pathogen: "Septoria lycopersici",
    symptoms: ["Numerous small circular spots with grey-white centers and dark brown borders on lower leaves"],
    culturalManagement: "Remove and burn lower infected leaves; stake plants; avoid splashing water onto lower foliage.",
    biologicalControl: "Prophylactic spray of Pseudomonas fluorescens @ 10 g/L.",
    chemicalControl: "Spray Mancozeb 75% WP @ 2.5 g/L or Copper Oxychloride 50% WP @ 2.5 g/L.",
    officialSource: "ICAR-IIHR & CIBRC"
  },
  "Target Spot": {
    pathogen: "Corynespora cassiicola",
    symptoms: ["Pinpoint necrotic spots enlarging with concentric rings and yellow margins"],
    culturalManagement: "Remove lower senescing leaves; rotate crops for 2 seasons.",
    biologicalControl: "Spray Trichoderma viride @ 5 g/L.",
    chemicalControl: "Spray Azoxystrobin 23% SC @ 1 ml/L or Difenoconazole 25% EC @ 0.5 ml/L.",
    officialSource: "ICAR-IIHR & CIBRC"
  },
  "Spider Mites": {
    pathogen: "Tetranychus urticae (Two-spotted Spider Mite)",
    symptoms: ["Fine yellow stippling on upper leaf surface", "Silky webbing on undersides during hot, dry weather"],
    culturalManagement: "Avoid water stress; conserve predatory mites; wash foliage with water jets.",
    biologicalControl: "Spray Neem oil 1500 ppm @ 4 ml/L or Verticillium lecanii @ 5 g/L.",
    chemicalControl: "Spray Spiromesifen 22.9% SC @ 1 ml/L or Abamectin 1.9% EC @ 0.75 ml/L or Fenpyroximate 5% EC @ 1 ml/L.",
    officialSource: "ICAR-NBAIR & CIBRC Miticide Recommendations"
  },
  "Mosaic Virus": {
    pathogen: "Tobamovirus / Cucumovirus (Sap / Aphid / Tool transmitted)",
    symptoms: ["Light and dark green mottled mosaic pattern on leaves", "Distortion, fern-leaf narrowing, and stunted growth"],
    culturalManagement: "Uproot and destroy infected plants; wash hands/tools with soap or skim milk; control aphids.",
    biologicalControl: "Spray Neem oil 1500 ppm @ 3-4 ml/L for vector deterrence.",
    chemicalControl: "No direct viricide; manage aphid/thrips vectors with Imidacloprid 17.8% SL @ 0.4 ml/L.",
    officialSource: "ICAR-IIHR Virus Management Guidelines"
  },
  "Northern Leaf Blight": {
    pathogen: "Exserohilum turcicum",
    symptoms: ["Long cigar-shaped greyish-green to tan necrotic lesions (2.5-15 cm) along leaves"],
    culturalManagement: "Grow tolerant maize hybrids; incorporate infected crop residue deeply after harvest.",
    biologicalControl: "Foliar application of Trichoderma harzianum @ 5 g/L.",
    chemicalControl: "Spray Mancozeb 75% WP @ 2.5 g/L or Azoxystrobin 18.2% + Difenoconazole 11.4% SC @ 1 ml/L.",
    officialSource: "ICAR-IIMR Maize Pathology Advisory"
  },
  "Gray Leaf Spot": {
    pathogen: "Cercospora zeae-maydis",
    symptoms: ["Rectangular, blocky tan-to-grey lesions strictly bounded by parallel leaf veins"],
    culturalManagement: "Practice 2-year crop rotation with pulses; plow under maize stover.",
    biologicalControl: "Foliar spray of Bacillus subtilis @ 5 g/L.",
    chemicalControl: "Spray Azoxystrobin 23% SC @ 1 ml/L or Propiconazole 25% EC @ 1 ml/L.",
    officialSource: "ICAR-IIMR & CIBRC"
  },
  "Healthy": {
    pathogen: "No pathogen detected",
    symptoms: ["Uniform green foliage without visible fungal, bacterial, or viral lesions"],
    culturalManagement: "Continue balanced nutrition, proper spacing, and regular weekly scouting.",
    biologicalControl: "Maintain soil biological health with FYM/compost and Trichoderma/Pseudomonas soil enrichment.",
    chemicalControl: "No chemical pesticide or fungicide spray required.",
    officialSource: "ICAR Integrated Pest & Disease Management Standards"
  }
};

const getVerifiedAdvisory = (diseaseName = "") => {
  const name = String(diseaseName);
  for (const [key, advisory] of Object.entries(ICAR_DISEASE_ADVISORY)) {
    if (name.toLowerCase().includes(key.toLowerCase())) {
      return {
        ...advisory,
        disclaimer: "Advisory compiled from ICAR and CIBRC approved label claims. AI screening requires physical verification before chemical pesticide application."
      };
    }
  }
  return {
    pathogen: "Agricultural pathogen requiring field inspection",
    symptoms: ["Leaf discoloration, necrosis or spotting"],
    culturalManagement: "Maintain field sanitation, remove diseased plant debris, and avoid excess nitrogen.",
    biologicalControl: "Prophylactic application of bio-agents (Trichoderma / Pseudomonas).",
    chemicalControl: "Consult local Raitha Samparka Kendra (RSK) officer before applying chemical fungicides.",
    officialSource: "ICAR Integrated Pest & Disease Management Standards",
    disclaimer: "AI prediction provides screening only; physical inspection by an agricultural officer is advised."
  };
};

const MOBILENET_CATALOG = [
  { id: 0, crop: "Apple", name: "Apple Scab", type: "Fungal" },
  { id: 1, crop: "Apple", name: "Apple with Black Rot", type: "Fungal" },
  { id: 2, crop: "Apple", name: "Cedar Apple Rust", type: "Fungal" },
  { id: 3, crop: "Apple", name: "Healthy Apple", type: "Healthy" },
  { id: 4, crop: "Blueberry", name: "Healthy Blueberry Plant", type: "Healthy" },
  { id: 5, crop: "Cherry", name: "Cherry with Powdery Mildew", type: "Fungal" },
  { id: 6, crop: "Cherry", name: "Healthy Cherry Plant", type: "Healthy" },
  { id: 7, crop: "Corn", name: "Corn (Maize) with Cercospora and Gray Leaf Spot", type: "Fungal" },
  { id: 8, crop: "Corn", name: "Corn (Maize) with Common Rust", type: "Fungal" },
  { id: 9, crop: "Corn", name: "Corn (Maize) with Northern Leaf Blight", type: "Fungal" },
  { id: 10, crop: "Corn", name: "Healthy Corn (Maize) Plant", type: "Healthy" },
  { id: 11, crop: "Grape", name: "Grape with Black Rot", type: "Fungal" },
  { id: 12, crop: "Grape", name: "Grape with Esca (Black Measles)", type: "Fungal" },
  { id: 13, crop: "Grape", name: "Grape with Isariopsis Leaf Spot", type: "Fungal" },
  { id: 14, crop: "Grape", name: "Healthy Grape Plant", type: "Healthy" },
  { id: 15, crop: "Orange", name: "Orange with Citrus Greening", type: "Bacterial" },
  { id: 16, crop: "Peach", name: "Peach with Bacterial Spot", type: "Bacterial" },
  { id: 17, crop: "Peach", name: "Healthy Peach Plant", type: "Healthy" },
  { id: 18, crop: "Bell Pepper", name: "Bell Pepper with Bacterial Spot", type: "Bacterial" },
  { id: 19, crop: "Bell Pepper", name: "Healthy Bell Pepper Plant", type: "Healthy" },
  { id: 20, crop: "Potato", name: "Potato with Early Blight", type: "Fungal" },
  { id: 21, crop: "Potato", name: "Potato with Late Blight", type: "Fungal / Oomycete" },
  { id: 22, crop: "Potato", name: "Healthy Potato Plant", type: "Healthy" },
  { id: 23, crop: "Raspberry", name: "Healthy Raspberry Plant", type: "Healthy" },
  { id: 24, crop: "Soybean", name: "Healthy Soybean Plant", type: "Healthy" },
  { id: 25, crop: "Squash", name: "Squash with Powdery Mildew", type: "Fungal" },
  { id: 26, crop: "Strawberry", name: "Strawberry with Leaf Scorch", type: "Fungal" },
  { id: 27, crop: "Strawberry", name: "Healthy Strawberry Plant", type: "Healthy" },
  { id: 28, crop: "Tomato", name: "Tomato with Bacterial Spot", type: "Bacterial" },
  { id: 29, crop: "Tomato", name: "Tomato with Early Blight", type: "Fungal" },
  { id: 30, crop: "Tomato", name: "Tomato with Late Blight", type: "Oomycete" },
  { id: 31, crop: "Tomato", name: "Tomato with Leaf Mold", type: "Fungal" },
  { id: 32, crop: "Tomato", name: "Tomato with Septoria Leaf Spot", type: "Fungal" },
  { id: 33, crop: "Tomato", name: "Tomato with Spider Mites", type: "Pest / Mites" },
  { id: 34, crop: "Tomato", name: "Tomato with Target Spot", type: "Fungal" },
  { id: 35, crop: "Tomato", name: "Tomato Yellow Leaf Curl Virus", type: "Viral" },
  { id: 36, crop: "Tomato", name: "Tomato Mosaic Virus", type: "Viral" },
  { id: 37, crop: "Tomato", name: "Healthy Tomato Plant", type: "Healthy" }
];

const supportedCrops = new Set([
  "Apple",
  "Blueberry",
  "Cherry",
  "Chickpea",
  "Chilli",
  "Corn",
  "Corn (Maize)",
  "Cotton",
  "Grape",
  "Maize",
  "Onion",
  "Orange",
  "Other",
  "Peach",
  "Pepper, Bell",
  "Pigeonpea",
  "Potato",
  "Raspberry",
  "Rice",
  "Soybean",
  "Squash",
  "Strawberry",
  "Sugarcane",
  "Tomato",
  "Wheat"
]);

export const detectImageFormatByMagicBytes = (buffer) => {
  if (!Buffer.isBuffer(buffer) || buffer.length < 3) return null;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "image/jpeg";
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer.length >= 8 &&
    buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) {
    return "image/png";
  }

  // WebP: RIFF....WEBP
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }

  return null;
};

const isSupportedImage = (file) => {
  if (!file || !Buffer.isBuffer(file.buffer)) return false;
  const detectedMime = detectImageFormatByMagicBytes(file.buffer);
  if (!detectedMime) return false;
  if (file.mimetype && ["image/jpeg", "image/png", "image/webp"].includes(file.mimetype)) {
    return file.mimetype === detectedMime;
  }
  return true;
};

const sendProviderError = (res, error, action) => {
  if (error instanceof PlantNetServiceError) {
    return res.status(error.statusCode).json({
      success: false,
      message: error.message
    });
  }

  logger.error({ err: error?.message || String(error) }, `${action} error:`);
  return res.status(502).json({
    success: false,
    message: "Disease detection is temporarily unavailable. Please try again."
  });
};

export const analyzeDisease = async (req, res) => {
  if (!req.file) {
    return res.status(400).json({
      success: false,
      message: "Please upload a leaf image to analyze."
    });
  }

  if (!isSupportedImage(req.file)) {
    return res.status(400).json({
      success: false,
      message: "The image content must be a valid JPEG or PNG or WebP file."
    });
  }

  const crop = typeof req.body?.crop === "string" ? req.body.crop.trim() : "";
  if (!supportedCrops.has(crop)) {
    return res.status(400).json({
      success: false,
      message: "Choose a crop from the list, or select Other."
    });
  }

  // Check if Government Diagnostic Engine is specifically requested
  if (req.body?.engine === "government" || req.headers?.["x-diagnostic-engine"] === "government") {
    return diagnoseGovernmentDisease(req, res);
  }

  // 1. Try MobileNetV2 Deep Learning via ML Service
  const mlApiUrl = (process.env.ML_API_URL || "http://localhost:8000").replace(/\/+$/, "");
  let mlData = null;

  try {
    const formData = new FormData();
    const blob = new Blob([req.file.buffer], { type: req.file.mimetype });
    formData.append("file", blob, req.file.originalname || "leaf.jpg");
    if (crop) formData.append("crop", crop);

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 45000);

    const mlResponse = await fetch(`${mlApiUrl}/predict-disease`, {
      method: "POST",
      headers: getMlServiceHeaders(),
      body: formData,
      signal: controller.signal
    });
    clearTimeout(timeout);

    if (mlResponse.ok) {
      mlData = await mlResponse.json();
    } else {
      logger.warn({ status: mlResponse.status }, "MobileNetV2 ML service returned non-OK HTTP status");
    }
  } catch (mlErr) {
    logger.warn({ err: mlErr.message }, "MobileNetV2 ML service call did not succeed, checking fallback");
  }

  if (mlData?.success && mlData?.prediction) {
    const pred = mlData.prediction;
    const mode = mlData.mode || pred.mode || (pred.prediction_source === "heuristic_fallback" ? "heuristic" : "model");
    const isNonDiagnostic =
      mode === "heuristic" ||
      mode === "non_leaf" ||
      mode === "uncertain" ||
      mlData.is_diagnosis === false ||
      mlData.is_plant_leaf === false ||
      pred.is_diagnosis === false ||
      pred.is_plant_leaf === false ||
      pred.prediction_source === "heuristic_fallback";

    if (isNonDiagnostic) {
      const defaultWarning = mode === "non_leaf"
        ? "No crop leaf detected in this image (non-plant object or unclear background). Please upload a close-up photograph of a crop leaf."
        : mode === "uncertain"
          ? "Uncertain image: could not reliably identify a crop leaf disease. Please upload a clearer leaf photograph or consult an RSK/KVK officer."
          : "Model unavailable: this is a rough colour check, not a diagnosis. Consult the nearest RSK/KVK officer.";

      const warning = pred.warning || mlData.warning || defaultWarning;
      const resolvedMode = mode === "model" ? "heuristic" : mode;
      const isPlantLeaf = mlData.is_plant_leaf ?? pred.is_plant_leaf ?? (resolvedMode !== "non_leaf");

      const safePrediction = {
        ...pred,
        mode: resolvedMode,
        is_diagnosis: false,
        is_plant_leaf: isPlantLeaf,
        prediction: null,
        disease_name: null,
        confidence: null,
        confidence_percent: null
      };

      const shouldPersistHistory = resolvedMode === "heuristic";
      const report = shouldPersistHistory
        ? createDiseaseReport(req.user.id, {
            fileName: req.file.originalname,
            fileType: req.file.mimetype,
            crop,
            provider: "HeuristicColourCheck",
            model: pred.model_name || "Rough Colour Check (ML model unavailable)",
            mode: resolvedMode,
            is_diagnosis: false,
            prediction: safePrediction,
            results: [],
            symptoms: pred.symptoms || [],
            recommendation: pred.recommendation || warning,
            success: true,
            analysisTime: new Date().toISOString()
          })
        : null;

      return res.status(200).json({
        success: true,
        mode: resolvedMode,
        is_diagnosis: false,
        is_plant_leaf: isPlantLeaf,
        source: "fallback",
        provider: resolvedMode === "non_leaf" ? "LeafPreScreen" : "HeuristicColourCheck",
        model: pred.model_name || pred.model_architecture || "Leaf Screening Gate",
        warning,
        message: warning,
        crop,
        prediction: safePrediction,
        results: [],
        symptoms: pred.symptoms || [],
        recommendation: pred.recommendation || warning,
        cropPathologyReference: resolvedMode === "non_leaf" ? [] : getCropPathologyReference(crop),
        ...(report ? { report } : {})
      });
    }

    const topPredictions = pred.top_predictions || [];
    const results = topPredictions.map((tp) => ({
      name: tp.class,
      score: tp.score,
      score_percent: tp.score_percent
    }));

    const report = createDiseaseReport(req.user.id, {
      fileName: req.file.originalname,
      fileType: req.file.mimetype,
      crop: pred.crop || crop,
      provider: "MobileNetV2",
      model: pred.model_architecture || "MobileNetV2 (PlantVillage Pretrained)",
      mode: "model",
      is_diagnosis: true,
      prediction: { ...pred, mode: "model", is_diagnosis: true },
      results,
      symptoms: pred.symptoms || [],
      recommendation: pred.recommendation || "",
      success: true,
      analysisTime: new Date().toISOString()
    });

    const icarAdvisory = getVerifiedAdvisory(pred.prediction);

    return res.status(200).json({
      success: true,
      mode: "model",
      is_diagnosis: true,
      source: "ml_model",
      provider: "MobileNetV2",
      model: pred.model_architecture || "MobileNetV2 (PlantVillage Pretrained)",
      message: `Identified condition: ${pred.prediction} (${pred.confidence_percent || Math.round(pred.confidence * 100)}% confidence).`,
      crop: pred.crop || crop,
      prediction: { ...pred, mode: "model", is_diagnosis: true },
      results,
      symptoms: pred.symptoms || icarAdvisory.symptoms,
      recommendation: pred.recommendation || `${icarAdvisory.culturalManagement} ${icarAdvisory.chemicalControl}`,
      verifiedIcarAdvisory: icarAdvisory,
      report
    });
  }

  // 2. Fallback to Pl@ntNet if PLANTNET_API_KEY is configured
  const plantNetApiKey = process.env.PLANTNET_API_KEY?.trim();
  if (plantNetApiKey) {
    try {
      const identification = await identifyDisease({ file: req.file, apiKey: plantNetApiKey });
      const results = identification.results;
      const topMatch = results[0] || null;
      const topDiseaseLabel = topMatch?.description || topMatch?.name || "";
      const topScore = Number(topMatch?.score || 0);
      const icarAdvisory = topDiseaseLabel ? getVerifiedAdvisory(topDiseaseLabel) : null;
      const normalizedPrediction = topMatch
        ? {
            mode: "model",
            is_diagnosis: true,
            prediction: topDiseaseLabel,
            crop,
            is_healthy: topDiseaseLabel.toLowerCase().includes("healthy"),
            confidence: topScore,
            confidence_percent: Math.round(topScore * 100),
            symptoms: icarAdvisory?.symptoms || [],
            recommendation: icarAdvisory
              ? `${icarAdvisory.culturalManagement} ${icarAdvisory.chemicalControl}`
              : "Consult local RSK officer for field verification.",
            model_architecture: "Pl@ntNet Diseases API"
          }
        : {
            mode: "uncertain",
            is_diagnosis: false,
            prediction: null,
            crop,
            confidence: null,
            confidence_percent: null,
            warning: "Pl@ntNet did not identify a clear disease match. Try a closer leaf image or use the Symptom Matrix.",
            model_architecture: "Pl@ntNet Diseases API"
          };

      const report = createDiseaseReport(req.user.id, {
        fileName: req.file.originalname,
        fileType: req.file.mimetype,
        crop,
        provider: "Pl@ntNet",
        mode: normalizedPrediction.mode,
        is_diagnosis: normalizedPrediction.is_diagnosis,
        prediction: normalizedPrediction,
        results,
        language: identification.language || "en",
        success: true,
        analysisTime: new Date().toISOString()
      });

      return res.status(200).json({
        success: true,
        mode: normalizedPrediction.mode,
        is_diagnosis: normalizedPrediction.is_diagnosis,
        source: "live_api",
        provider: "Pl@ntNet",
        message: results.length
          ? "Possible disease matches returned by Pl@ntNet."
          : "Pl@ntNet did not identify a disease match.",
        crop,
        prediction: normalizedPrediction,
        ...(icarAdvisory ? { verifiedIcarAdvisory: icarAdvisory } : {}),
        results,
        cropPathologyReference: getCropPathologyReference(crop),
        language: identification.language || "en",
        version: identification.version || null,
        remainingIdentificationRequests: identification.remainingIdentificationRequests ?? null,
        report
      });
    } catch (error) {
      return sendProviderError(res, error, "Disease analysis");
    }
  }

  return res.status(503).json({
    success: false,
    message: "Disease detection is not configured. Add PLANTNET_API_KEY to backend/.env or start the ML service."
  });
};

export const getDiseaseCatalogList = async (req, res) => {
  // MobileNetV2 38-class plant disease catalog
  return res.status(200).json({
    success: true,
    provider: "MobileNetV2",
    count: MOBILENET_CATALOG.length,
    catalog: MOBILENET_CATALOG
  });
};

export const getDiseaseHistory = async (req, res) => {
  try {
    const reports = listDiseaseReportsByOwner(req.user.id);

    return res.status(200).json({
      success: true,
      history: reports
    });
  } catch (error) {
    logger.error({ err: error?.message || String(error) }, "Disease history error:");
    return res.status(500).json({
      success: false,
      message: "Could not fetch disease history."
    });
  }
};

export const diagnoseGovernmentDisease = async (req, res) => {
  if (!req.file) {
    return res.status(400).json({
      success: false,
      message: "Please upload a leaf image to analyze."
    });
  }

  if (!isSupportedImage(req.file)) {
    return res.status(400).json({
      success: false,
      message: "The image content must be a valid JPEG or PNG or WebP file."
    });
  }

  const crop = typeof req.body?.crop === "string" && req.body.crop.trim() ? req.body.crop.trim() : "Rice";
  const district = req.user?.district || req.body?.district || "Raichur";

  const diagnosis = diagnoseCropDiseaseAccurate({
    crop,
    buffer: req.file.buffer,
    district
  });

  const warning =
    "Model unavailable: this is a rough colour check, not a diagnosis. Consult the nearest RSK/KVK officer.";

  const safePrediction = {
    mode: "heuristic",
    is_diagnosis: false,
    prediction: null,
    disease_name: null,
    confidence: null,
    confidence_percent: null,
    crop,
    visual_metrics: diagnosis.prediction?.visual_metrics,
    warning
  };

  const report = createDiseaseReport(req.user?.id || req.user?._id || "anonymous", {
    fileName: req.file.originalname,
    fileType: req.file.mimetype,
    crop,
    provider: "HeuristicColourCheck",
    model: "Rough Spectral Colour Check (ML model unavailable)",
    mode: "heuristic",
    is_diagnosis: false,
    prediction: safePrediction,
    results: [],
    symptoms: [],
    recommendation: warning,
    success: true,
    analysisTime: new Date().toISOString()
  });

  return res.status(200).json({
    success: true,
    mode: "heuristic",
    is_diagnosis: false,
    source: "fallback",
    provider: "HeuristicColourCheck",
    model: "Rough Spectral Colour Check (ML model unavailable)",
    warning,
    message: warning,
    district,
    crop,
    prediction: safePrediction,
    results: [],
    cropPathologyReference: getCropPathologyReference(crop),
    advisory_disclaimer: warning,
    report
  });
};

export const diagnoseSymptoms = async (req, res) => {
  try {
    const { crop, symptoms, plantPart, district } = req.body;
    const diagnosis = diagnoseBySymptoms({
      crop: crop || "",
      symptoms: Array.isArray(symptoms) ? symptoms : [symptoms].filter(Boolean),
      plantPart: plantPart || "Leaf",
      district: district || req.user?.district || "Raichur"
    });

    return res.status(200).json({
      ...diagnosis,
      source: "official_dataset",
      advisory_disclaimer: "Advisory screening only. Confirm with an agricultural officer before chemical application."
    });
  } catch (error) {
    logger.error({ err: error?.message || String(error) }, "Symptom diagnosis error:");
    return res.status(500).json({ success: false, message: "Error performing symptom-based diagnosis" });
  }
};

export const getGovernmentDiseaseCatalog = async (req, res) => {
  try {
    const { crop } = req.query;
    let catalog = ICAR_CROP_PATHOLOGY_MATRIX;
    if (crop) {
      const norm = crop.toLowerCase().trim();
      catalog = ICAR_CROP_PATHOLOGY_MATRIX[norm] || [];
    }
    return res.status(200).json({
      success: true,
      source: "ICAR National Integrated Pest & Disease Management Protocols / CIBRC Standards",
      catalog
    });
  } catch (error) {
    logger.error({ err: error?.message || String(error) }, "Catalog fetch error:");
    return res.status(500).json({ success: false, message: "Error fetching catalog" });
  }
};
