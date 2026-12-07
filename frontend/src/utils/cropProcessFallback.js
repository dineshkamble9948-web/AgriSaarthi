export const MAJOR_PROCESS_CROPS = [
  { id: "cotton", name: "Cotton", kannada: "ಹತ್ತಿ", hindi: "कपास" },
  { id: "rice", name: "Paddy (Rice)", kannada: "ಭತ್ತ", hindi: "धान (चावल)" },
  { id: "maize", name: "Maize (Corn)", kannada: "ಮೆಕ್ಕೆಜೋಳ", hindi: "मक्का" },
  { id: "chickpea", name: "Chickpea (Bengal Gram)", kannada: "ಕಡಲೆ", hindi: "चना" },
  { id: "groundnut", name: "Groundnut", kannada: "ಶೇಂಗಾ", hindi: "मूंगफली" },
  { id: "pigeonpea", name: "Tur (Pigeonpea)", kannada: "ತೊಗರಿ", hindi: "अरहर / तुअर" },
  { id: "ragi", name: "Ragi (Finger Millet)", kannada: "ರಾಗಿ", hindi: "रागी" },
  { id: "sugarcane", name: "Sugarcane", kannada: "ಕಬ್ಬು", hindi: "गन्ना" }
];

export function buildStepYoutubeVideo(cropName = "Cotton", stage = "Cultivation", extraTerms = "") {
  const cleanCrop = String(cropName || "Cotton").trim();
  const cleanStage = String(stage || "Cultivation").trim();
  const topic = `${cleanCrop} ${cleanStage} ${extraTerms}`.trim();
  const enQuery = `${topic} step by step farming ICAR UAS`;
  const knQuery = `${topic} ಕೃಷಿ ಮಾಹಿತಿ kannada`;
  const hiQuery = `${topic} खेती जानकारी hindi`;
  return {
    title: `${cleanCrop}: ${cleanStage} — Step Video Guide`,
    searchQuery: enQuery,
    url: `https://www.youtube.com/results?search_query=${encodeURIComponent(enQuery)}`,
    kannadaUrl: `https://www.youtube.com/results?search_query=${encodeURIComponent(knQuery)}`,
    hindiUrl: `https://www.youtube.com/results?search_query=${encodeURIComponent(hiQuery)}`
  };
}

const DEFAULT_FALLBACK_GUIDES = {
  Sowing: {
    howToDoIt: [
      "Prepare a clean, well-leveled seedbed and treat seeds before sowing.",
      "Place seeds at uniform recommended depth and row spacing in moist soil."
    ],
    commonMistakes: [
      "Sowing too deep or skipping seed treatment reduces germination and invites early soil diseases."
    ]
  },
  Fertilizer: {
    howToDoIt: [
      "Remove weeds first so crop roots absorb nutrients instead of weeds.",
      "Apply fertilizer in split doses in the root zone when soil is slightly moist."
    ],
    commonMistakes: [
      "Dumping all nitrogen in a single dose or throwing Urea into standing water wastes fertilizer."
    ]
  },
  "Pest Scouting": {
    howToDoIt: [
      "Check 10–15 random plants across the field (including leaf undersides) twice a week.",
      "Use pheromone/sticky traps and neem/bio-control before jumping to heavy sprays."
    ],
    commonMistakes: [
      "Spraying broad-spectrum chemicals blindly kills helpful insects and increases spray costs."
    ]
  },
  Irrigation: {
    howToDoIt: [
      "Give controlled irrigation at critical flowering/grain-filling stages and maintain field drainage."
    ],
    commonMistakes: [
      "Flooding fields or letting severe dry stress hit during flowering slashes yield sharply."
    ]
  },
  Harvest: {
    howToDoIt: [
      "Harvest at full physiological maturity in dry weather and dry produce well before bagging."
    ],
    commonMistakes: [
      "Storing damp produce causes mould, discolouration, and lower mandi prices."
    ]
  },
  Monitoring: {
    howToDoIt: [
      "Inspect plant spacing, drainage, and leaf colour regularly to fix gaps early."
    ],
    commonMistakes: [
      "Leaving crowded plants un-thinned or ignoring early nutrient deficiencies."
    ]
  }
};

export function getFallbackStepsForCrop(cropId = "cotton", sowingDateStr = "") {
  const cropMeta = MAJOR_PROCESS_CROPS.find((c) => c.id === String(cropId).toLowerCase()) || MAJOR_PROCESS_CROPS[0];
  const baseDate = sowingDateStr ? new Date(sowingDateStr) : new Date();
  const safeDate = Number.isNaN(baseDate.getTime()) ? new Date() : baseDate;

  const baseSteps = [
    { dayOffset: 0, dayRange: "Day 0–7", stage: "Land Preparation & Sowing", category: "Sowing", activity: `Prepare seedbed, treat seeds, and sow ${cropMeta.name} at recommended spacing.` },
    { dayOffset: 25, dayRange: "Day 20–30", stage: "Weeding & First Nutrition Split", category: "Fertilizer", activity: "Clear weeds between rows and apply first top-dressing fertilizer dose." },
    { dayOffset: 45, dayRange: "Day 40–55", stage: "Flowering & Pest Scouting", category: "Pest Scouting", activity: "Inspect leaves, buds, and traps for pests; keep balanced moisture." },
    { dayOffset: 75, dayRange: "Day 65–90", stage: "Pod / Grain Filling & Irrigation", category: "Irrigation", activity: "Avoid moisture stress during critical yield-building stage." },
    { dayOffset: 110, dayRange: "Day 100–125", stage: "Maturity, Harvesting & Safe Drying", category: "Harvest", activity: "Harvest at full maturity and dry produce safely before storage." }
  ];

  return baseSteps.map((step, idx) => {
    const d = new Date(safeDate.getTime() + step.dayOffset * 86400000);
    const guide = DEFAULT_FALLBACK_GUIDES[step.category] || DEFAULT_FALLBACK_GUIDES.Monitoring;
    return {
      taskId: `task_${cropMeta.id}_${idx + 1}`,
      cropKey: cropMeta.id,
      cropName: cropMeta.name,
      stage: step.stage,
      dayRange: step.dayRange,
      dayOffset: step.dayOffset,
      scheduledDate: d.toISOString().split("T")[0],
      activity: step.activity,
      howToDoIt: guide.howToDoIt,
      commonMistakes: guide.commonMistakes,
      youtubeVideo: buildStepYoutubeVideo(cropMeta.name, step.stage, step.category),
      category: step.category,
      isCompleted: false,
      isCurrentStage: idx === 0
    };
  });
}

export function enrichProcessTasks(tasks = [], cropId = "cotton", sowingDateStr = "") {
  if (!Array.isArray(tasks) || tasks.length === 0) {
    return getFallbackStepsForCrop(cropId, sowingDateStr);
  }
  const cropMeta = MAJOR_PROCESS_CROPS.find((c) => c.id === String(cropId).toLowerCase()) || MAJOR_PROCESS_CROPS[0];

  return tasks.map((task, idx) => {
    const cropLabel = task.cropName || cropMeta.name;
    const guide = DEFAULT_FALLBACK_GUIDES[task.category] || DEFAULT_FALLBACK_GUIDES.Monitoring;
    const builtVideo = buildStepYoutubeVideo(cropLabel, task.stage, task.category || "");
    return {
      ...task,
      cropKey: task.cropKey || cropMeta.id,
      cropName: cropLabel,
      dayRange: task.dayRange || `Day ${task.dayOffset ?? idx * 20}`,
      howToDoIt: Array.isArray(task.howToDoIt) && task.howToDoIt.length > 0 ? task.howToDoIt : guide.howToDoIt,
      commonMistakes: Array.isArray(task.commonMistakes) && task.commonMistakes.length > 0 ? task.commonMistakes : guide.commonMistakes,
      youtubeVideo: task.youtubeVideo?.url
        ? { ...builtVideo, ...task.youtubeVideo }
        : builtVideo,
      isCurrentStage: typeof task.isCurrentStage === "boolean" ? task.isCurrentStage : idx === 0
    };
  });
}
