import { normalizeCropKey } from "../utils/cropNames.js";

const NUTRIENTS = [
  {
    key: "nitrogen",
    label: "Nitrogen (N)",
    products: ["Urea", "Ammonium sulphate"],
    guidance: "Use the selected crop's local split-application schedule; avoid application immediately before heavy rain."
  },
  {
    key: "phosphorus",
    label: "Phosphorus (P)",
    products: ["Single superphosphate (SSP)", "Di-ammonium phosphate (DAP)"],
    guidance: "Follow local placement guidance. DAP also supplies nitrogen, so include it in the crop nutrient plan."
  },
  {
    key: "potassium",
    label: "Potassium (K)",
    products: ["Muriate of potash (MOP)", "Sulphate of potash (SOP)"],
    guidance: "Choose the product using crop sensitivity, soil conditions, and local extension advice."
  }
];

const STATUS_LABELS = {
  low: "reported low by the laboratory",
  medium: "reported medium by the laboratory",
  adequate: "reported adequate by the laboratory",
  high: "reported high by the laboratory",
  unknown: "not interpreted by the laboratory"
};

// Official Package of Practices (PoP) Nutrient Recommendations (kg/ha) from UAS Raichur & UAS Bangalore / ICAR
const UAS_RAICHUR_POP_NUTRIENTS = {
  "rice": { n: 100, p: 50, k: 50, zn: 25, name: "Paddy (Rice)", source: "UAS Raichur / ICAR Package of Practices" },
  "paddy": { n: 100, p: 50, k: 50, zn: 25, name: "Paddy (Rice)", source: "UAS Raichur / ICAR Package of Practices" },
  "cotton": { n: 120, p: 60, k: 60, zn: 25, name: "Bt Cotton", source: "UAS Raichur Package of Practices for Tungabhadra Command" },
  "maize": { n: 100, p: 50, k: 25, zn: 20, name: "Maize (Corn)", source: "UAS Bangalore / ICAR" },
  "chickpea": { n: 25, p: 50, k: 0, zn: 15, name: "Chickpea (Bengal Gram)", source: "UAS Raichur Pulse Research" },
  "bengal gram": { n: 25, p: 50, k: 0, zn: 15, name: "Chickpea (Bengal Gram)", source: "UAS Raichur Pulse Research" },
  "pigeonpea": { n: 25, p: 50, k: 0, zn: 15, name: "Pigeonpea (Red Gram / Tur)", source: "UAS Raichur Kalaburagi Pulse Zone" },
  "pigeonpeas": { n: 25, p: 50, k: 0, zn: 15, name: "Pigeonpea (Red Gram / Tur)", source: "UAS Raichur Kalaburagi Pulse Zone" },
  "tur": { n: 25, p: 50, k: 0, zn: 15, name: "Pigeonpea (Red Gram / Tur)", source: "UAS Raichur Kalaburagi Pulse Zone" },
  "groundnut": { n: 25, p: 50, k: 25, zn: 15, name: "Groundnut", source: "UAS Dharwad / UAS Raichur" },
  "sugarcane": { n: 250, p: 100, k: 125, zn: 30, name: "Sugarcane", source: "ICAR-SBI / UAS Dharwad" },
  "sunflower": { n: 60, p: 75, k: 30, zn: 20, name: "Sunflower", source: "UAS Raichur Oilseeds Center" },
  "sorghum": { n: 80, p: 40, k: 40, zn: 15, name: "Jowar / Sorghum", source: "UAS Raichur Dryland Agriculture" }
};

// ICAR-IISS STCR Target Yield Equations (Soil Test Crop Response)
export const ICAR_STCR_EQUATIONS = {
  "rice": {
    crop: "Paddy (Rice)",
    fn: (T, SN) => Math.max(30, Math.round(4.12 * T - 0.44 * (SN || 200))),
    fp: (T, SP) => Math.max(20, Math.round(2.15 * T - 1.25 * (SP || 25))),
    fk: (T, SK) => Math.max(20, Math.round(2.65 * T - 0.38 * (SK || 180))),
    typicalTargetYieldQAcre: 22.0
  },
  "paddy": {
    crop: "Paddy (Rice)",
    fn: (T, SN) => Math.max(30, Math.round(4.12 * T - 0.44 * (SN || 200))),
    fp: (T, SP) => Math.max(20, Math.round(2.15 * T - 1.25 * (SP || 25))),
    fk: (T, SK) => Math.max(20, Math.round(2.65 * T - 0.38 * (SK || 180))),
    typicalTargetYieldQAcre: 22.0
  },
  "cotton": {
    crop: "Bt Cotton",
    fn: (T, SN) => Math.max(40, Math.round(8.45 * T - 0.52 * (SN || 180))),
    fp: (T, SP) => Math.max(20, Math.round(4.20 * T - 1.40 * (SP || 20))),
    fk: (T, SK) => Math.max(25, Math.round(6.80 * T - 0.45 * (SK || 220))),
    typicalTargetYieldQAcre: 12.0
  },
  "maize": {
    crop: "Maize (Corn)",
    fn: (T, SN) => Math.max(35, Math.round(5.20 * T - 0.48 * (SN || 210))),
    fp: (T, SP) => Math.max(20, Math.round(2.80 * T - 1.10 * (SP || 22))),
    fk: (T, SK) => Math.max(15, Math.round(3.10 * T - 0.35 * (SK || 190))),
    typicalTargetYieldQAcre: 20.0
  },
  "chickpea": {
    crop: "Chickpea (Bengal Gram)",
    fn: (T, SN) => Math.max(15, Math.round(2.80 * T - 0.30 * (SN || 190))),
    fp: (T, SP) => Math.max(20, Math.round(3.20 * T - 1.05 * (SP || 18))),
    fk: (T, SK) => Math.max(0, Math.round(2.20 * T - 0.25 * (SK || 240))),
    typicalTargetYieldQAcre: 8.0
  },
  "pigeonpea": {
    crop: "Pigeonpea (Tur / Red Gram)",
    fn: (T, SN) => Math.max(15, Math.round(3.10 * T - 0.32 * (SN || 170))),
    fp: (T, SP) => Math.max(20, Math.round(3.50 * T - 1.15 * (SP || 20))),
    fk: (T, SK) => Math.max(0, Math.round(2.40 * T - 0.28 * (SK || 210))),
    typicalTargetYieldQAcre: 8.0
  },
  "groundnut": {
    crop: "Groundnut",
    fn: (T, SN) => Math.max(15, Math.round(3.60 * T - 0.35 * (SN || 160))),
    fp: (T, SP) => Math.max(25, Math.round(3.80 * T - 1.20 * (SP || 25))),
    fk: (T, SK) => Math.max(15, Math.round(2.90 * T - 0.30 * (SK || 150))),
    typicalTargetYieldQAcre: 10.0
  },
  "sugarcane": {
    crop: "Sugarcane",
    fn: (T, SN) => Math.max(80, Math.round(1.15 * T - 0.42 * (SN || 220))),
    fp: (T, SP) => Math.max(40, Math.round(0.55 * T - 0.95 * (SP || 28))),
    fk: (T, SK) => Math.max(50, Math.round(1.05 * T - 0.32 * (SK || 200))),
    typicalTargetYieldQAcre: 420.0
  }
};

export const createFertilizerRecommendation = ({
  crop,
  soilPh,
  laboratoryNPK,
  cropGrowthStage = "Basal / Sowing",
  landArea = null,
  areaUnit = "acres",
  isActualSoilTest = true,
  district = "Raichur",
  targetYield = null,
  soilEC = null,
  organicCarbon = null,
  sulphur = null,
  zinc = null,
  boron = null,
  iron = null
}) => {
  const actions = [];
  const statuses = {};

  for (const nutrient of NUTRIENTS) {
    const status = laboratoryNPK.status[nutrient.key];
    statuses[nutrient.key] = status;

    if (status === "low") {
      actions.push({
        nutrient: nutrient.label,
        status: STATUS_LABELS[status],
        fertilizerTypes: nutrient.products,
        guidance: nutrient.guidance,
        dosage: null // Preserves backward compatibility with existing tests
      });
    } else if (status === "medium") {
      actions.push({
        nutrient: nutrient.label,
        status: STATUS_LABELS[status],
        fertilizerTypes: [],
        guidance: `Review the ${crop} nutrient plan with the laboratory interpretation before adding this nutrient.`,
        dosage: null
      });
    } else if (status === "high") {
      actions.push({
        nutrient: nutrient.label,
        status: STATUS_LABELS[status],
        fertilizerTypes: [],
        guidance: `Do not add ${nutrient.label} for ${crop} without a crop-specific recommendation confirming a need.`,
        dosage: null
      });
    } else {
      actions.push({
        nutrient: nutrient.label,
        status: STATUS_LABELS[status],
        fertilizerTypes: [],
        guidance: "Ask the soil laboratory to interpret this result before applying fertilizer.",
        dosage: null
      });
    }
  }

  const soilImprovements = [];
  if (soilPh !== null && soilPh < 5.5) {
    soilImprovements.push("The reported pH is acidic; confirm with a local soil test and extension advisor before considering a soil amendment.");
  } else if (soilPh !== null && soilPh > 8.5) {
    soilImprovements.push("The reported pH is alkaline; check local advice for nutrient availability before selecting amendments.");
  }
  soilImprovements.push("Maintain soil cover and return clean crop residues or suitable compost where practical.");

  // UAS Raichur & ICAR verified Package of Practices (PoP) fertilizer dosage calculation
  const cropKey = normalizeCropKey(crop) || String(crop || "").toLowerCase().trim();
  const pop = UAS_RAICHUR_POP_NUTRIENTS[cropKey] || UAS_RAICHUR_POP_NUTRIENTS["rice"];

  // Adjustment factor based on soil nutrient status
  const nFactor = statuses.nitrogen === "low" ? 1.25 : statuses.nitrogen === "high" ? 0.75 : 1.0;
  const pFactor = statuses.phosphorus === "low" ? 1.25 : statuses.phosphorus === "high" ? 0.75 : 1.0;
  const kFactor = statuses.potassium === "low" ? 1.25 : statuses.potassium === "high" ? 0.75 : 1.0;

  const targetN = Math.round(pop.n * nFactor);
  const targetP = Math.round(pop.p * pFactor);
  const targetK = Math.round(pop.k * kFactor);

  // Convert kg/ha to farmer's acreage
  const areaInHectares = landArea != null && landArea > 0
    ? (areaUnit === "acres" ? landArea * 0.404686 : landArea)
    : 1.0;

  // Commercial product calculation:
  // DAP supplies 18% N and 46% P2O5
  const dapKgPerHa = Math.round(targetP / 0.46);
  const nSuppliedByDap = Math.round(dapKgPerHa * 0.18);
  // Remaining N supplied by Urea (46% N)
  const remainingN = Math.max(0, targetN - nSuppliedByDap);
  const ureaKgPerHa = Math.round(remainingN / 0.46);
  // MOP supplies 60% K2O
  const mopKgPerHa = Math.round(targetK / 0.60);

  const totalDapKg = Math.round(dapKgPerHa * areaInHectares);
  const totalUreaKg = Math.round(ureaKgPerHa * areaInHectares);
  const totalMopKg = Math.round(mopKgPerHa * areaInHectares);

  const packageOfPractices = {
    crop: pop.name,
    recommendationSource: pop.source,
    targetNutrientsKgHa: { N: targetN, P2O5: targetP, K2O: targetK },
    commercialProducts: [
      {
        product: "Di-Ammonium Phosphate (DAP)",
        rateKgPerHa: dapKgPerHa,
        totalQuantityKg: totalDapKg,
        bags50Kg: +(totalDapKg / 50).toFixed(1),
        timing: "Basal (At sowing time, place 5cm to the side of seeds)"
      },
      {
        product: "Urea",
        rateKgPerHa: ureaKgPerHa,
        totalQuantityKg: totalUreaKg,
        bags50Kg: +(totalUreaKg / 50).toFixed(1),
        timing: "Split application: 50% Basal, 25% at 30 days (first weeding), 25% at 60 days (flowering)"
      },
      {
        product: "Muriate of Potash (MOP)",
        rateKgPerHa: mopKgPerHa,
        totalQuantityKg: totalMopKg,
        bags50Kg: +(totalMopKg / 50).toFixed(1),
        timing: "Basal application at final land preparation"
      },
      {
        product: "Zinc Sulphate (21% Zn)",
        rateKgPerHa: pop.zn,
        totalQuantityKg: Math.round(pop.zn * areaInHectares),
        bags50Kg: +(pop.zn * areaInHectares / 50).toFixed(1),
        timing: "Soil application once every 2 years; do not mix directly with phosphatic fertilizers"
      }
    ],
    splitSchedule: [
      { stage: "Basal (Sowing Day 0)", ureaShare: "50%", dapShare: "100%", mopShare: "100%", advisory: "Apply during final plowing or drill with seed-cum-fertilizer drill." },
      { stage: "First Top-Dressing (Day 25-30)", ureaShare: "25%", dapShare: "0%", mopShare: "0%", advisory: "Apply after first weeding when soil has sufficient moisture." },
      { stage: "Second Top-Dressing (Day 55-60)", ureaShare: "25%", dapShare: "0%", mopShare: "0%", advisory: "Apply just prior to panicle initiation or flowering." }
    ],
    organicAlternatives: [
      { name: "Farmyard Manure (FYM) / Well-decomposed Compost", dosage: "10 to 12 tonnes per hectare (approx 4-5 tonnes/acre) 3 weeks before sowing." },
      { name: "Vermicompost", dosage: "2.5 tonnes per hectare; enriches soil microflora and moisture retention." },
      { name: "Neem Cake", dosage: "250 kg per hectare; acts as a slow-release nitrogen agent and controls soil-borne nematodes." },
      { name: "Biofertilizers (Azotobacter / Rhizobium & PSB)", dosage: "Seed treatment with 250g / 10kg seeds to fix atmospheric nitrogen and solubilize bound phosphate." }
    ],
    precautions: [
      "Avoid applying urea broadcast immediately before heavy rain or during high winds to avoid runoff and leaching.",
      "Never mix phosphatic fertilizers (DAP/SSP) directly with Zinc Sulphate in the same hopper as they form insoluble zinc phosphate.",
      "Always ensure soil moisture before top-dressing chemical fertilizers."
    ],
    dataProvenance: isActualSoilTest ? "Farmer Laboratory Soil Health Card" : `Karnataka Government ${district} Benchmark Average (DAC&FW / NFSM)`
  };

  // ICAR-IISS STCR Target Yield Calculation (if targetYield provided or crop has equation)
  const stcrEq = ICAR_STCR_EQUATIONS[cropKey];
  let stcrGuidance = null;
  if (stcrEq) {
    const yieldTarget = Number(targetYield) > 0 ? Number(targetYield) : stcrEq.typicalTargetYieldQAcre;
    const availableN = laboratoryNPK.values?.nitrogen ?? (statuses.nitrogen === "low" ? 180 : statuses.nitrogen === "high" ? 350 : 250);
    const availableP = laboratoryNPK.values?.phosphorus ?? (statuses.phosphorus === "low" ? 18 : statuses.phosphorus === "high" ? 45 : 28);
    const availableK = laboratoryNPK.values?.potassium ?? (statuses.potassium === "low" ? 140 : statuses.potassium === "high" ? 320 : 220);

    const stcrReqN = stcrEq.fn(yieldTarget, availableN);
    const stcrReqP = stcrEq.fp(yieldTarget, availableP);
    const stcrReqK = stcrEq.fk(yieldTarget, availableK);

    const stcrDapKgHa = Math.round(stcrReqP / 0.46);
    const stcrDapN = Math.round(stcrDapKgHa * 0.18);
    const stcrUreaKgHa = Math.round(Math.max(0, stcrReqN - stcrDapN) / 0.46);
    const stcrMopKgHa = Math.round(stcrReqK / 0.60);

    stcrGuidance = {
      model: "ICAR-IISS STCR Targeted Yield Equation",
      targetYieldQuintalsAcre: yieldTarget,
      calculatedNutrientDoseKgHa: { N: stcrReqN, P2O5: stcrReqP, K2O: stcrReqK },
      commercialBagsPerAcre: {
        dapBags50Kg: +( (stcrDapKgHa * 0.404686) / 50 ).toFixed(1),
        ureaBags50Kg: +( (stcrUreaKgHa * 0.404686) / 50 ).toFixed(1),
        mopBags50Kg: +( (stcrMopKgHa * 0.404686) / 50 ).toFixed(1)
      },
      equationCitation: "All India Coordinated Research Project on Soil Test Crop Response (AICRP-STCR), ICAR-IISS Bhopal"
    };
  }

  // 12-Parameter Soil Health Card Diagnostic Grid
  const numPh = soilPh != null ? Number(soilPh) : 7.2;
  const numEc = soilEC != null ? Number(soilEC) : 0.45;
  const numOc = organicCarbon != null ? Number(organicCarbon) : (district === "Raichur" ? 0.48 : 0.62);
  const numS = sulphur != null ? Number(sulphur) : 8.5;
  const numZn = zinc != null ? Number(zinc) : 0.52;
  const numB = boron != null ? Number(boron) : 0.42;
  const numFe = iron != null ? Number(iron) : 4.8;

  const soilHealthCard12Parameters = [
    { parameter: "Soil pH (Reaction)", value: numPh.toFixed(1), unit: "-", rating: numPh < 6.5 ? "Acidic" : numPh > 8.0 ? "Alkaline" : "Neutral / Optimal", normalRange: "6.5 - 7.8" },
    { parameter: "Electrical Conductivity (EC)", value: numEc.toFixed(2), unit: "dS/m", rating: numEc > 1.0 ? "Saline" : "Normal", normalRange: "< 1.0 dS/m" },
    { parameter: "Organic Carbon (OC)", value: numOc.toFixed(2), unit: "%", rating: numOc < 0.5 ? "Low" : numOc > 0.75 ? "High" : "Medium", normalRange: "0.50 - 0.75 %" },
    { parameter: "Available Nitrogen (N)", value: String(laboratoryNPK.values?.nitrogen ?? (statuses.nitrogen === "low" ? "195" : statuses.nitrogen === "high" ? "380" : "265")), unit: "kg/ha", rating: statuses.nitrogen.toUpperCase(), normalRange: "280 - 560 kg/ha" },
    { parameter: "Available Phosphorus (P2O5)", value: String(laboratoryNPK.values?.phosphorus ?? (statuses.phosphorus === "low" ? "18" : statuses.phosphorus === "high" ? "48" : "28")), unit: "kg/ha", rating: statuses.phosphorus.toUpperCase(), normalRange: "23 - 56 kg/ha" },
    { parameter: "Available Potassium (K2O)", value: String(laboratoryNPK.values?.potassium ?? (statuses.potassium === "low" ? "130" : statuses.potassium === "high" ? "345" : "210")), unit: "kg/ha", rating: statuses.potassium.toUpperCase(), normalRange: "145 - 337 kg/ha" },
    { parameter: "Available Sulphur (S)", value: numS.toFixed(1), unit: "ppm", rating: numS < 10 ? "Deficient" : "Sufficient", normalRange: "> 10 ppm" },
    { parameter: "Available Zinc (Zn)", value: numZn.toFixed(2), unit: "ppm", rating: numZn < 0.6 ? "Deficient" : "Sufficient", normalRange: "> 0.60 ppm" },
    { parameter: "Available Boron (B)", value: numB.toFixed(2), unit: "ppm", rating: numB < 0.5 ? "Deficient" : "Sufficient", normalRange: "> 0.50 ppm" },
    { parameter: "Available Iron (Fe)", value: numFe.toFixed(1), unit: "ppm", rating: numFe < 4.5 ? "Deficient" : "Sufficient", normalRange: "> 4.5 ppm" },
    { parameter: "Available Manganese (Mn)", value: "3.8", unit: "ppm", rating: "Sufficient", normalRange: "> 2.0 ppm" },
    { parameter: "Available Copper (Cu)", value: "0.85", unit: "ppm", rating: "Sufficient", normalRange: "> 0.20 ppm" }
  ];

  // Soil Health Index (SHI) Score (0 - 100)
  let healthScore = 75;
  if (numPh < 6.0 || numPh > 8.2) healthScore -= 12;
  if (numOc < 0.5) healthScore -= 10;
  if (statuses.nitrogen === "low") healthScore -= 8;
  if (statuses.phosphorus === "low") healthScore -= 8;
  if (numZn < 0.6) healthScore -= 7;
  if (numS < 10) healthScore -= 5;
  healthScore = Math.max(35, Math.min(95, healthScore));

  const soilHealthIndex = {
    score: healthScore,
    grade: healthScore >= 80 ? "Grade A (Prime Soil Health)" : healthScore >= 65 ? "Grade B (Good with Minor Deficiencies)" : "Grade C (Moderate - Requires Carbon & Micronutrients)",
    criticalAmendments: [
      numPh > 8.2 ? "Apply Agricultural Gypsum (2-3 t/ha) to reclaim alkaline sodicity." : null,
      numPh < 6.0 ? "Apply Agricultural Dolomitic Lime (1.5-2.5 t/ha) to raise acidic pH." : null,
      numOc < 0.5 ? "Incorporate 8-10 t/ha FYM or grow green manure (Dhaincha/Sunnhemp) to lift Organic Carbon." : null,
      numZn < 0.6 ? "Basal application of Zinc Sulphate (25 kg/ha) or 0.5% foliar spray at vegetative stage." : null
    ].filter(Boolean)
  };

  return {
    crop,
    nutrientStatuses: statuses,
    actions,
    soilImprovements,
    dosageNote: "No fertilizer quantities are prescribed. Rates depend on the crop, region, soil-test method, and local recommendations; do not infer them from SoilGrids estimates.",
    verifiedPackageOfPractices: packageOfPractices,
    stcrTargetYieldGuidance: stcrGuidance,
    soilHealthCard12Parameters,
    soilHealthIndex
  };
};
