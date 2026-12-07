import { normalizeCropKey } from "../utils/cropNames.js";

// Verified Major Crops Agronomic Process Guide (UAS Raichur / Dharwad / Bangalore & ICAR Package of Practices)
export const MAJOR_CALENDAR_CROPS = [
  { id: "cotton", name: "Cotton", kannada: "ಹತ್ತಿ", hindi: "कपास", durationDays: 165 },
  { id: "rice", name: "Paddy (Rice)", kannada: "ಭತ್ತ", hindi: "धान (चावल)", durationDays: 125 },
  { id: "maize", name: "Maize (Corn)", kannada: "ಮೆಕ್ಕೆಜೋಳ", hindi: "मक्का", durationDays: 105 },
  { id: "chickpea", name: "Chickpea (Bengal Gram)", kannada: "ಕಡಲೆ", hindi: "चना", durationDays: 95 },
  { id: "groundnut", name: "Groundnut", kannada: "ಶೇಂಗಾ", hindi: "मूंगफली", durationDays: 110 },
  { id: "pigeonpea", name: "Tur (Pigeonpea)", kannada: "ತೊಗರಿ", hindi: "अरहर / तुअर", durationDays: 155 },
  { id: "ragi", name: "Ragi (Finger Millet)", kannada: "ರಾಗಿ", hindi: "रागी", durationDays: 115 },
  { id: "sugarcane", name: "Sugarcane", kannada: "ಕಬ್ಬು", hindi: "गन्ना", durationDays: 330 }
];

function buildYoutubeLinks(cropLabel, stage, queryTerms) {
  const enQuery = `${cropLabel} ${queryTerms} farming step by step ICAR UAS`;
  const knQuery = `${cropLabel} ${queryTerms} ಕೃಷಿ ಮಾಹಿತಿ kannada`;
  return {
    title: `${cropLabel}: ${stage} — Video Guide`,
    searchQuery: enQuery,
    url: `https://www.youtube.com/results?search_query=${encodeURIComponent(enQuery)}`,
    kannadaUrl: `https://www.youtube.com/results?search_query=${encodeURIComponent(knQuery)}`
  };
}

const CROP_PROCESS_TEMPLATES = {
  cotton: [
    {
      dayOffset: 0,
      dayRange: "Day 0–7",
      stage: "Land Preparation & Sowing",
      activity: "Deep summer ploughing, basal DAP (100 kg/ha) & MOP (50 kg/ha), and 90x60 cm sowing.",
      howToDoIt: [
        "Plough deeply twice to expose soil pupae to sunlight and level the seedbed.",
        "Mix recommended basal DAP + MOP into seed furrows—not loose on top.",
        "Sow treated Bt-cotton seeds at 4–5 cm depth with 90 cm row-to-row and 60 cm plant-to-plant spacing."
      ],
      commonMistakes: [
        "Sowing deeper than 6 cm or in waterlogged soil causes poor germination.",
        "Skipping seed treatment exposes young seedlings to early sucking pests."
      ],
      videoQuery: "land preparation sowing spacing basal fertilizer",
      category: "Sowing",
      important: true
    },
    {
      dayOffset: 15,
      dayRange: "Day 12–18",
      stage: "Emergence & Gap Filling",
      activity: "Inspect germination gaps, thin extra plants, and keep one healthy plant per hill.",
      howToDoIt: [
        "Re-sow empty spots immediately after rain or light irrigation so crop height stays uniform.",
        "Thin weak seedlings to leave 1 vigorous plant per hill."
      ],
      commonMistakes: [
        "Leaving 2–3 plants per hill causes severe crowding, weak stems, and fewer bolls.",
        "Waiting past Day 20 to fill gaps leads to shaded stunted plants."
      ],
      videoQuery: "gap filling thinning seedling care",
      category: "Monitoring",
      important: false
    },
    {
      dayOffset: 30,
      dayRange: "Day 25–35",
      stage: "First Weeding & Nitrogen Top Dressing",
      activity: "Inter-cultivation weeding followed by first split of Urea (65 kg/ha) near the root zone.",
      howToDoIt: [
        "Clear weeds between rows using blade harrow or manual hoeing before applying fertilizer.",
        "Ring-band Urea 5–7 cm away from the stem when soil has light moisture, then cover with soil."
      ],
      commonMistakes: [
        "Broadcasting Urea over standing weeds wastes fertilizer on weed growth.",
        "Dumping Urea directly touching stems can scorch young plants."
      ],
      videoQuery: "weeding intercultivation urea top dressing",
      category: "Fertilizer",
      important: true
    },
    {
      dayOffset: 50,
      dayRange: "Day 45–55",
      stage: "Square Formation & Sucking Pest Scouting",
      activity: "Install yellow sticky traps and scout leaves for aphids, jassids, and thrips.",
      howToDoIt: [
        "Check undersides of 3–4 upper leaves per plant across 10 random spots in the field.",
        "Apply Neem Seed Kernel Extract (NSKE 5%) or recommended bio-spray only if pest crosses threshold."
      ],
      commonMistakes: [
        "Spraying strong synthetic pyrethroids early kills beneficial ladybird beetles and triggers pest flare-up.",
        "Spraying under hot midday sun reduces effectiveness and burns tender squares."
      ],
      videoQuery: "square formation sucking pest aphids jassids control",
      category: "Pest Scouting",
      important: true
    },
    {
      dayOffset: 65,
      dayRange: "Day 60–75",
      stage: "Flowering & Peak Vegetative Nutrition",
      activity: "Second Urea split (65 kg/ha) and growth regulation to prevent flower/square shedding.",
      howToDoIt: [
        "Apply second split nitrogen when soil has adequate moisture after rain or irrigation.",
        "Check soil moisture stress carefully so flowers do not shed during peak bloom."
      ],
      commonMistakes: [
        "Over-irrigating or applying excess Nitrogen causes tall leafy 'rank growth' with fewer bolls.",
        "Mixing incompatible pesticides together without jar testing."
      ],
      videoQuery: "flowering flower drop management fertilizer split",
      category: "Fertilizer",
      important: true
    },
    {
      dayOffset: 85,
      dayRange: "Day 80–100",
      stage: "Boll Formation & Pink Bollworm Vigilance",
      activity: "Maintain uniform irrigation and monitor pheromone traps for pink bollworm moths.",
      howToDoIt: [
        "Install pheromone traps (5 per acre) and inspect rosette flowers weekly.",
        "Keep furrow irrigation light and regular—never let water stagnate near roots."
      ],
      commonMistakes: [
        "Ignoring pink bollworm until bolls open—by then internal lint is already damaged.",
        "Allowing alternate severe drought and heavy flood cycles causing boll crack."
      ],
      videoQuery: "boll formation pink bollworm pheromone trap irrigation",
      category: "Irrigation",
      important: true
    },
    {
      dayOffset: 115,
      dayRange: "Day 110–125",
      stage: "Boll Maturation & Leaf Reddening Prevention",
      activity: "Foliar spray of 1% Magnesium Sulphate + 1% Potassium Nitrate (13:0:45) if reddening appears.",
      howToDoIt: [
        "Check older leaves for reddish-purple margins showing Magnesium or Potassium hunger.",
        "Spray clean nutrient solution in morning or evening with fine mist coverage."
      ],
      commonMistakes: [
        "Confusing nutrient reddening with fungal disease and spraying expensive fungicides unnecessarily."
      ],
      videoQuery: "cotton leaf reddening magnesium potassium foliar spray",
      category: "Fertilizer",
      important: false
    },
    {
      dayOffset: 145,
      dayRange: "Day 140–165",
      stage: "Clean Picking & Stalk Shredding",
      activity: "Pick dry opened bolls in clean cotton bags and shred stalks after final harvest.",
      howToDoIt: [
        "Harvest only fully burst dry bolls after morning dew evaporates.",
        "Keep clean lint separate from stained/damaged bolls for higher APMC price.",
        "Uproot or shred stalks immediately after final picking—never extend crop past season."
      ],
      commonMistakes: [
        "Storing damp cotton indoors turns lint yellow and cuts mandi rate sharply.",
        "Leaving old stalks standing feeds pink bollworm into next season."
      ],
      videoQuery: "cotton harvesting clean picking stalk management",
      category: "Harvest",
      important: true
    }
  ],
  rice: [
    {
      dayOffset: 0,
      dayRange: "Day 0–10",
      stage: "Nursery Preparation & Seed Priming",
      activity: "Treat certified paddy seeds, prepare raised nursery bed, and incorporate organic compost.",
      howToDoIt: [
        "Soak healthy seeds 12–24 hours and keep in moist gunny bag until tiny white sprouts appear.",
        "Prepare raised nursery beds with proper drainage channels and apply FYM."
      ],
      commonMistakes: [
        "Sowing nursery too densely produces thin, weak seedlings that break during transplanting.",
        "Skipping salt-water / clean-seed selection lets chaffy seeds germinate poorly."
      ],
      videoQuery: "paddy nursery preparation seed treatment",
      category: "Sowing",
      important: true
    },
    {
      dayOffset: 22,
      dayRange: "Day 20–25",
      stage: "Main Field Puddling & Transplanting",
      activity: "Level puddled field, apply basal NPK + Zinc Sulphate (25 kg/ha), and transplant 2–3 seedlings/hill.",
      howToDoIt: [
        "Level field carefully so water stands uniformly (2–3 cm shallow depth) without dry mounds.",
        "Transplant 20–25 day seedlings shallow (2–3 cm depth) at 20x10 cm spacing (or 25x25 cm for SRI)."
      ],
      commonMistakes: [
        "Transplanting seedlings deeper than 5 cm delays tillering by 7–10 days.",
        "Submerging fresh seedlings in 10+ cm deep water rots growing tips."
      ],
      videoQuery: "paddy transplanting puddling sri spacing water level",
      category: "Sowing",
      important: true
    },
    {
      dayOffset: 42,
      dayRange: "Day 38–48",
      stage: "Active Tillering & Weed Control",
      activity: "Run cono-weeder / hand weeding and apply first split Urea (40 kg/ha).",
      howToDoIt: [
        "Weed first before top-dressing Urea; draining water to wet-soil stage helps Urea absorption.",
        "Re-flood gently 24–48 hours after Urea application."
      ],
      commonMistakes: [
        "Throwing Urea into deep flowing standing water washes nitrogen out to neighboring plots."
      ],
      videoQuery: "paddy tillering cono weeder urea top dressing",
      category: "Fertilizer",
      important: true
    },
    {
      dayOffset: 65,
      dayRange: "Day 60–72",
      stage: "Panicle Initiation & Blast Scouting",
      activity: "Apply second split Urea (40 kg/ha) + balance MOP (25 kg/ha); inspect for leaf blast & stem borer.",
      howToDoIt: [
        "Split a main tiller gently to confirm tiny fluffy panicle primordium before applying PI fertilizer.",
        "Scout for dead-hearts (stem borer) or spindle spots on leaves (blast)."
      ],
      commonMistakes: [
        "Applying excess nitrogen late invites neck blast disease and lodging (falling plants)."
      ],
      videoQuery: "paddy panicle initiation fertilizer blast stem borer",
      category: "Fertilizer",
      important: true
    },
    {
      dayOffset: 88,
      dayRange: "Day 85–95",
      stage: "Flowering & Continuous Moisture Care",
      activity: "Maintain 3–5 cm standing water during flowering and watch for Brown Plant Hopper (BPH).",
      howToDoIt: [
        "Avoid moisture stress completely from booting through 50% flowering.",
        "Part plant bases gently to inspect stems near waterline for BPH hoppers."
      ],
      commonMistakes: [
        "Draining field dry during flowering causes empty white chaffy grains."
      ],
      videoQuery: "paddy flowering water management brown plant hopper",
      category: "Irrigation",
      important: true
    },
    {
      dayOffset: 112,
      dayRange: "Day 108–125",
      stage: "Drainage, Harvesting & Safe Grain Drying",
      activity: "Drain water 10 days before harvest; cut when 85% grains turn golden and dry to 12% moisture.",
      howToDoIt: [
        "Drain standing water 10–12 days before harvest so soil firms up and grains mature evenly.",
        "Sun-dry threshed paddy evenly on clean tarpaulins—turning frequently—until moisture hits ~12%."
      ],
      commonMistakes: [
        "Harvesting too late causes shattering losses; bagging warm wet grain triggers mould and heat damage."
      ],
      videoQuery: "paddy harvesting moisture drying storage",
      category: "Harvest",
      important: true
    }
  ],
  maize: [
    {
      dayOffset: 0,
      dayRange: "Day 0–7",
      stage: "Ridge/Furrow Sowing & Basal Fertilizer",
      activity: "Sow on ridges at 60x20 cm spacing with basal NPK + Zinc Sulphate (15 kg/ha).",
      howToDoIt: [
        "Place seed 3–4 cm deep on the side of ridges so excess rain drains into furrows.",
        "Apply full Phosphorus & Potash plus 1/3 Nitrogen as basal dose below seed band."
      ],
      commonMistakes: [
        "Flat-sowing in heavy black soil without drainage causes yellowing and root rot after heavy showers."
      ],
      videoQuery: "maize sowing ridge furrow spacing basal fertilizer",
      category: "Sowing",
      important: true
    },
    {
      dayOffset: 20,
      dayRange: "Day 15–25",
      stage: "Knee-High Stage & Fall Armyworm Check",
      activity: "Weed field, apply first Nitrogen top dressing, and inspect leaf whorls for Fall Armyworm.",
      howToDoIt: [
        "Check central whorls for pinhole leaf feeding or fresh sawdust-like frass.",
        "Apply targeted whorl treatment (sand + lime or recommended bio/IPM spray) immediately if spotted."
      ],
      commonMistakes: [
        "Spraying broadly over leaves instead of targeting the central whorl misses hidden larvae."
      ],
      videoQuery: "maize fall armyworm control knee high stage",
      category: "Pest Scouting",
      important: true
    },
    {
      dayOffset: 45,
      dayRange: "Day 42–52",
      stage: "Tasseling & Second Urea Split",
      activity: "Earth up rows, apply remaining Nitrogen top dressing, and ensure zero drought stress.",
      howToDoIt: [
        "Earthing-up soil around bases prevents wind lodging once plants grow tall.",
        "Ensure critical irrigation during tassel emergence."
      ],
      commonMistakes: [
        "Missing water during tasseling/silking stops pollination, leaving half-empty cobs."
      ],
      videoQuery: "maize tasseling silking irrigation earthing up",
      category: "Irrigation",
      important: true
    },
    {
      dayOffset: 75,
      dayRange: "Day 70–85",
      stage: "Cob Filling & Stalk Rot Check",
      activity: "Maintain steady moisture for plumpy kernels and avoid sudden waterlogging.",
      howToDoIt: [
        "Irrigate lightly along alternate furrows if dry spell exceeds 10–12 days during dough stage."
      ],
      commonMistakes: [
        "Flooding mature fields weakens roots and spreads post-flowering stalk rot."
      ],
      videoQuery: "maize grain filling cob development water",
      category: "Monitoring",
      important: false
    },
    {
      dayOffset: 100,
      dayRange: "Day 95–110",
      stage: "Black-Layer Maturity & Drying",
      activity: "Harvest when husks turn straw dry and grains show black tip layer; shell and dry to 12%.",
      howToDoIt: [
        "Peel a grain from mid-cob: a dark black layer at the base confirms full physiological weight.",
        "Dry cobs before mechanical shelling so kernels do not crack."
      ],
      commonMistakes: [
        "Shelling wet cobs crushes grains and causes fungal aflatoxin spoilage in bags."
      ],
      videoQuery: "maize harvesting black layer drying shelling",
      category: "Harvest",
      important: true
    }
  ],
  chickpea: [
    {
      dayOffset: 0,
      dayRange: "Day 0–5",
      stage: "Seed Inoculation & Rabi Sowing",
      activity: "Treat seed with Trichoderma + Rhizobium culture and drill at 30x10 cm with basal DAP (100 kg/ha).",
      howToDoIt: [
        "Coat seed gently in shade with Trichoderma bio-fungicide first, then Rhizobium culture, and sow within 2 hours.",
        "Sow at 5–7 cm depth in conserved Rabi moisture."
      ],
      commonMistakes: [
        "Drying Rhizobium-coated seeds in direct sunlight kills beneficial nitrogen-fixing bacteria.",
        "Applying excess Urea suppresses natural root nodulation."
      ],
      videoQuery: "chickpea bengal gram rhizobium seed treatment sowing",
      category: "Sowing",
      important: true
    },
    {
      dayOffset: 25,
      dayRange: "Day 22–30",
      stage: "Branching & Nipping / Weeding",
      activity: "Complete hand weeding and give one light irrigation only if soil has severe cracks.",
      howToDoIt: [
        "Keep plots weed-free in first 30 days; light tip-nipping on vigorous varieties boosts side branches."
      ],
      commonMistakes: [
        "Heavy flood irrigation causes fatal Fusarium wilt ('sudden drying') in chickpea."
      ],
      videoQuery: "chickpea vegetative weeding wilt prevention",
      category: "Irrigation",
      important: false
    },
    {
      dayOffset: 45,
      dayRange: "Day 42–55",
      stage: "Pre-Flowering & Pod Borer Trap Setup",
      activity: "Install pheromone traps (5/ha) + bird perches (10/acre) for Helicoverpa pod borer.",
      howToDoIt: [
        "Install T-shaped bamboo bird perches so insect-eating birds control caterpillars naturally.",
        "Spray HaNPV or Neem oil early if tiny green larvae appear on tender buds."
      ],
      commonMistakes: [
        "Waiting until big borers enter pods—late spraying barely reaches inside thick pod walls."
      ],
      videoQuery: "chickpea pod borer pheromone trap HaNPV",
      category: "Pest Scouting",
      important: true
    },
    {
      dayOffset: 68,
      dayRange: "Day 65–75",
      stage: "Pod Development Foliar Nutrition",
      activity: "Spray 2% Urea or 19:19:19 foliar feed during pod fill if moisture allows.",
      howToDoIt: [
        "Dissolve 20 g Urea (or water-soluble 19:19:19) per liter of water and spray evenly in cool evening."
      ],
      commonMistakes: [
        "Irrigating when field already has residual moisture lowers pod setting."
      ],
      videoQuery: "chickpea pod development foliar spray irrigation",
      category: "Fertilizer",
      important: true
    },
    {
      dayOffset: 95,
      dayRange: "Day 90–100",
      stage: "Harvesting & Bruchids Storage Protection",
      activity: "Harvest when leaves turn yellow and pods rattle; dry pods well before threshing.",
      howToDoIt: [
        "Cut plants early morning to avoid pod shattering, bundle, sun-dry 2–3 days, and thresh."
      ],
      commonMistakes: [
        "Harvesting over-dried plants in hot noon splits pods and drops grain on ground."
      ],
      videoQuery: "chickpea harvesting threshing storage",
      category: "Harvest",
      important: true
    }
  ],
  groundnut: [
    {
      dayOffset: 0,
      dayRange: "Day 0–7",
      stage: "Fine Seedbed & Kernel Seed Treatment",
      activity: "Prepare friable soil, treat kernels carefully, apply basal NPK + Gypsum starter at 30x10 cm.",
      howToDoIt: [
        "Shell pods shortly before sowing—never use old damaged kernels with broken seed coats.",
        "Treat kernels gently by hand (avoid rough drum mixers) to protect delicate seed skin."
      ],
      commonMistakes: [
        "Deep sowing (>5 cm) or hard crusted soil prevents emergence.",
        "Using seed stored after shelling for months cuts germination below 50%."
      ],
      videoQuery: "groundnut sowing seed treatment spacing",
      category: "Sowing",
      important: true
    },
    {
      dayOffset: 30,
      dayRange: "Day 25–35",
      stage: "Flowering, Pegging & Gypsum Application",
      activity: "Apply Gypsum (500 kg/ha) near plant base and earth up softly before pegging starts.",
      howToDoIt: [
        "Weed cleanly at Day 25–30, apply Gypsum around the root zone, and stop inter-cultivation once yellow flowers form pegs."
      ],
      commonMistakes: [
        "Hoeing or disturbing soil AFTER Day 40 snaps flower pegs entering the ground—losing pods directly.",
        "Skipping Gypsum/Calcium causes empty 'pops' (shells with no kernels inside)."
      ],
      videoQuery: "groundnut pegging gypsum application earthing up",
      category: "Fertilizer",
      important: true
    },
    {
      dayOffset: 55,
      dayRange: "Day 50–70",
      stage: "Pod Formation & Tikka Leaf Spot Watch",
      activity: "Keep soil moist for peg penetration and scout lower leaves for Tikka spots & rust.",
      howToDoIt: [
        "Ensure uniform moisture at flowering and pod development—avoid hard dry soil crust."
      ],
      commonMistakes: [
        "Allowing late Tikka leaf drop weakens pods and reduces oil weight."
      ],
      videoQuery: "groundnut tikka leaf spot pod formation irrigation",
      category: "Pest Scouting",
      important: true
    },
    {
      dayOffset: 105,
      dayRange: "Day 100–115",
      stage: "Maturity Test & Safe Pod Drying",
      activity: "Pull sample plants: harvest when inner pod shells turn dark black-brown; dry to 8–9% moisture.",
      howToDoIt: [
        "Check 10 random pods: when 75–80% show dark netted veins inside the shell, crop is ready.",
        "Dry pods under shade/gentle sun without scorching and store dry away from damp floors."
      ],
      commonMistakes: [
        "Waiting too long in moist soil causes pods to sprout inside ground; storing damp pods risks aflatoxin mould."
      ],
      videoQuery: "groundnut maturity check harvesting drying",
      category: "Harvest",
      important: true
    }
  ],
  pigeonpea: [
    {
      dayOffset: 0,
      dayRange: "Day 0–7",
      stage: "Deep Soil Preparation & Sowing (Tur)",
      activity: "Sow on ridges/broad beds (90x20 cm) with Rhizobium seed treatment and basal DAP (100 kg/ha).",
      howToDoIt: [
        "Ensure good field drainage (ridge-furrow) because Tur roots rot quickly in standing water.",
        "Use recommended wilt-resistant variety and maintain wide row spacing for branching."
      ],
      commonMistakes: [
        "Planting Tur in flat low-lying waterlogged plots triggers Phytophthora blight and wilt."
      ],
      videoQuery: "tur pigeonpea sowing ridge furrow spacing",
      category: "Sowing",
      important: true
    },
    {
      dayOffset: 30,
      dayRange: "Day 25–35",
      stage: "Early Branching & Nipping",
      activity: "First weeding and terminal bud nipping at Day 30–35 to multiply flower-bearing branches.",
      howToDoIt: [
        "Pinch top 3–4 cm tender shoot at 30–35 days (before flowering) to encourage wide bushy branching."
      ],
      commonMistakes: [
        "Letting weeds shade slow-growing Tur seedlings during first 45 days."
      ],
      videoQuery: "pigeonpea tur nipping weeding branching",
      category: "Monitoring",
      important: true
    },
    {
      dayOffset: 85,
      dayRange: "Day 80–100",
      stage: "Flowering & Pod Borer / Maruca Management",
      activity: "Scout flower clusters for Maruca webber and Helicoverpa pod borer; spray neem/IPM timely.",
      howToDoIt: [
        "Inspect webbed flowers early and keep pheromone traps installed before peak podding."
      ],
      commonMistakes: [
        "Ignoring early bud/flower stage pests lets larvae wipe out entire flower flushes."
      ],
      videoQuery: "tur pigeonpea flowering pod borer maruca control",
      category: "Pest Scouting",
      important: true
    },
    {
      dayOffset: 150,
      dayRange: "Day 145–160",
      stage: "Pod Maturity & Harvesting",
      activity: "Harvest when 80% pods turn brown and dry; sun-dry bundles before threshing.",
      howToDoIt: [
        "Cut plants neatly at base, stack upright to dry 4–5 days, then thresh clean."
      ],
      commonMistakes: [
        "Storing harvested Tur grain warm causes pulse beetle bruchid damage rapidly."
      ],
      videoQuery: "tur pigeonpea harvesting threshing storage",
      category: "Harvest",
      important: true
    }
  ],
  ragi: [
    {
      dayOffset: 0,
      dayRange: "Day 0–10",
      stage: "Nursery / Direct Line Sowing",
      activity: "Prepare fine seedbed, mix FYM, and line-sow at 22.5x10 cm (or prepare nursery for transplanting).",
      howToDoIt: [
        "Sow shallow (1.5–2 cm deep) because Ragi seeds are tiny—mixing with fine sand helps even spacing.",
        "Apply basal 50% Nitrogen and full Phosphorus & Potash."
      ],
      commonMistakes: [
        "Broadcasting thickly wastes seed, increases lodging, and cuts earhead size."
      ],
      videoQuery: "ragi finger millet sowing spacing transplanting",
      category: "Sowing",
      important: true
    },
    {
      dayOffset: 30,
      dayRange: "Day 25–35",
      stage: "Tillering, Thinning & Top Dressing",
      activity: "Pass inter-row hoe, thin crowded seedlings to 10 cm, and apply balance Urea.",
      howToDoIt: [
        "Pass blade harrow or wheel hoe between lines after light rain, then apply remaining Urea."
      ],
      commonMistakes: [
        "Skipping thinning leaves weak crowded tillers with tiny earheads."
      ],
      videoQuery: "ragi weeding thinning urea top dressing",
      category: "Fertilizer",
      important: true
    },
    {
      dayOffset: 65,
      dayRange: "Day 60–80",
      stage: "Earhead Emergence & Finger Blast Watch",
      activity: "Scout finger heads for neck/finger blast and give life-saving irrigation if drought hits.",
      howToDoIt: [
        "Check neck region just below fingers for brownish dark lesions during cloudy humid mornings."
      ],
      commonMistakes: [
        "Ignoring neck blast early causes empty chaffy fingers instead of heavy red-brown grains."
      ],
      videoQuery: "ragi earhead neck blast disease irrigation",
      category: "Pest Scouting",
      important: true
    },
    {
      dayOffset: 110,
      dayRange: "Day 105–120",
      stage: "Earhead Harvesting & Clean Threshing",
      activity: "Harvest golden-brown earheads in 1–2 pickings and dry grains cleanly.",
      howToDoIt: [
        "Cut mature brown earheads first; dry thoroughly on clean concrete/tarpaulin floors (not dusty mud roads)."
      ],
      commonMistakes: [
        "Threshing on muddy/stone roads mixes grit and stones into Ragi grain."
      ],
      videoQuery: "ragi harvesting threshing grain cleaning",
      category: "Harvest",
      important: true
    }
  ],
  sugarcane: [
    {
      dayOffset: 0,
      dayRange: "Day 0–15",
      stage: "Deep Furrow Planting & Sett Treatment",
      activity: "Select 2–3 budded healthy setts from top 2/3 cane, treat setts, and plant in 90–120 cm furrows.",
      howToDoIt: [
        "Use healthy disease-free seed cane (7–8 months old) and dip setts against sett rot & scale insects.",
        "Lay setts end-to-end in deep furrows with basal Phosphorus & Potash and cover lightly (2–3 cm soil)."
      ],
      commonMistakes: [
        "Covering buds too deep (>8 cm soil) or using old over-mature cane cuts sprouting severely."
      ],
      videoQuery: "sugarcane sett treatment furrow planting",
      category: "Sowing",
      important: true
    },
    {
      dayOffset: 45,
      dayRange: "Day 40–50",
      stage: "Tillering, Gap Filling & First Nitrogen Split",
      activity: "Fill missing gaps using nursery polybag/single-bud seedlings and apply first Urea top dressing.",
      howToDoIt: [
        "Keep inter-row soil weed-free and apply Nitrogen in splits rather than all at once."
      ],
      commonMistakes: [
        "Leaving large gaps unfilled wastes sunlight and water all year."
      ],
      videoQuery: "sugarcane tillering gap filling fertilizer split",
      category: "Fertilizer",
      important: true
    },
    {
      dayOffset: 110,
      dayRange: "Day 100–130",
      stage: "Grand Growth & Final Earthing-Up",
      activity: "Apply final fertilizer split, perform deep earthing-up against lodging, and mulch trash.",
      howToDoIt: [
        "Heap moist soil firmly around cane clumps by Day 120 so tall stalks resist monsoon wind lodging.",
        "Detrash lower dry leaves to conserve moisture and reduce pyrilla/scale pests."
      ],
      commonMistakes: [
        "Skipping earthing-up causes tall sugarcane to fall flat in rain, dropping sugar brix drastically."
      ],
      videoQuery: "sugarcane earthing up detrashing grand growth",
      category: "Irrigation",
      important: true
    },
    {
      dayOffset: 320,
      dayRange: "Day 300–340",
      stage: "Maturity Testing (Brix) & Clean Harvest",
      activity: "Withhold irrigation 15 days before cutting; cut flush at ground level and transport within 24 hours.",
      howToDoIt: [
        "Check hand refractometer Brix (>18%) for sugar maturity before harvesting.",
        "Cut cane cleanly at ground level (leave no high stumps) to get a strong ratoon crop."
      ],
      commonMistakes: [
        "Letting cut cane bake in sun for 3+ days loses juice weight and sugar recovery."
      ],
      videoQuery: "sugarcane harvesting ground level cut ratoon",
      category: "Harvest",
      important: true
    }
  ]
};

export const generateCropCalendar = (cropName, sowingDateStr) => {
  const normalized = normalizeCropKey(cropName);
  const cropKey = CROP_PROCESS_TEMPLATES[normalized] ? normalized : "cotton";
  const cropMeta = MAJOR_CALENDAR_CROPS.find((c) => c.id === cropKey) || MAJOR_CALENDAR_CROPS[0];
  const template = CROP_PROCESS_TEMPLATES[cropKey];
  const sowingDate = sowingDateStr ? new Date(sowingDateStr) : new Date();
  const safeSowing = Number.isNaN(sowingDate.getTime()) ? new Date() : sowingDate;

  const today = new Date();
  const daysSinceSowing = Math.max(0, Math.floor((today.getTime() - safeSowing.getTime()) / 86400000));

  // Pick the active stage closest to today's crop age
  let activeStageIdx = 0;
  for (let i = 0; i < template.length; i += 1) {
    if (daysSinceSowing >= template[i].dayOffset) {
      activeStageIdx = i;
    }
  }

  return template.map((item, idx) => {
    const taskDate = new Date(safeSowing.getTime() + item.dayOffset * 86400000);
    return {
      taskId: `task_${cropKey}_${idx + 1}`,
      cropKey,
      cropName: cropMeta.name,
      stage: item.stage,
      dayRange: item.dayRange,
      activity: item.activity,
      howToDoIt: item.howToDoIt,
      commonMistakes: item.commonMistakes,
      youtubeVideo: buildYoutubeLinks(cropMeta.name, item.stage, item.videoQuery),
      category: item.category,
      dayOffset: item.dayOffset,
      scheduledDate: taskDate.toISOString().split("T")[0],
      isCompleted: false,
      isCurrentStage: idx === activeStageIdx,
      isImportant: item.important
    };
  });
};

export const generateFarmingCalendar = (params = {}) => {
  const cropName = typeof params === "string" ? params : params.crop || "Cotton";
  const sowingDateStr = typeof params === "object" ? params.sowingDate : null;
  const tasks = generateCropCalendar(cropName, sowingDateStr);

  const stageMap = new Map();
  tasks.forEach((task) => {
    if (!stageMap.has(task.stage)) {
      stageMap.set(task.stage, {
        stageName: task.stage,
        dayOffset: task.dayOffset,
        tasks: []
      });
    }
    stageMap.get(task.stage).tasks.push(task);
  });

  const stages = Array.from(stageMap.values());
  const maxDay = tasks.length > 0 ? Math.max(...tasks.map((t) => t.dayOffset)) : 0;

  return {
    crop: cropName,
    variety: params.variety || "Standard Hybrid",
    totalDays: maxDay,
    majorCrops: MAJOR_CALENDAR_CROPS,
    tasks,
    stages
  };
};
