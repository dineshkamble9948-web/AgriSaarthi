const ACTIVE_CROP_STORAGE_KEY = "agrisaarthi_active_crop";
export const ACTIVE_CROP_EVENT = "agrisaarthi:active-crop-changed";

const CROP_ALIAS_GROUPS = [
  {
    canonical: "rice",
    calendarId: "rice",
    displayName: "Paddy (Rice)",
    aliases: ["rice", "paddy", "rice (paddy)", "paddy (rice)", "paddy (rice - transformed / dsr)", "dhan"]
  },
  {
    canonical: "cotton",
    calendarId: "cotton",
    displayName: "Cotton",
    aliases: ["cotton", "bt cotton", "hybrid cotton", "bt cotton / hybrid cotton"]
  },
  {
    canonical: "maize",
    calendarId: "maize",
    displayName: "Maize",
    aliases: ["maize", "corn", "maize (corn)", "hybrid maize", "hybrid maize (kharif / rabi)"]
  },
  {
    canonical: "chickpea",
    calendarId: "chickpea",
    displayName: "Chickpea",
    aliases: ["chickpea", "bengal gram", "chickpea (bengal gram)", "gram", "chana"]
  },
  {
    canonical: "pigeonpea",
    calendarId: "pigeonpea",
    displayName: "Pigeonpea",
    aliases: ["pigeonpea", "pigeonpeas", "tur", "red gram", "redgram", "pigeonpea (tur / red gram)", "pigeonpea (red gram / tur)", "pigeonpea (tur)"]
  },
  {
    canonical: "groundnut",
    calendarId: "groundnut",
    displayName: "Groundnut",
    aliases: ["groundnut", "peanut", "moongphali"]
  },
  {
    canonical: "sugarcane",
    calendarId: "sugarcane",
    displayName: "Sugarcane",
    aliases: ["sugarcane", "cane"]
  },
  {
    canonical: "soybean",
    calendarId: "cotton",
    displayName: "Soybean",
    aliases: ["soybean", "soybeans", "soya", "soyabean"]
  },
  {
    canonical: "wheat",
    calendarId: "cotton",
    displayName: "Wheat",
    aliases: ["wheat", "gehun"]
  },
  {
    canonical: "sorghum",
    calendarId: "cotton",
    displayName: "Sorghum",
    aliases: ["sorghum", "jowar", "jowar / sorghum", "sorghum (jowar)"]
  },
  {
    canonical: "millet",
    calendarId: "ragi",
    displayName: "Millet",
    aliases: ["millet", "ragi", "finger millet", "finger millet (ragi)", "bajra", "pearl millet", "millets"]
  },
  {
    canonical: "sunflower",
    calendarId: "cotton",
    displayName: "Sunflower",
    aliases: ["sunflower"]
  },
  {
    canonical: "tomato",
    calendarId: "cotton",
    displayName: "Tomato",
    aliases: ["tomato", "tomatoes"]
  },
  {
    canonical: "potato",
    calendarId: "cotton",
    displayName: "Potato",
    aliases: ["potato", "potatoes"]
  },
  {
    canonical: "onion",
    calendarId: "cotton",
    displayName: "Onion",
    aliases: ["onion", "onions"]
  },
  {
    canonical: "chilli",
    calendarId: "cotton",
    displayName: "Chilli",
    aliases: ["chilli", "chillies", "chili"]
  }
];

function findAliasGroup(rawCrop) {
  const lower = String(rawCrop || "").trim().toLowerCase();
  if (!lower) return null;
  for (const group of CROP_ALIAS_GROUPS) {
    if (group.canonical === lower || group.aliases.includes(lower)) {
      return group;
    }
  }
  for (const group of CROP_ALIAS_GROUPS) {
    if (group.aliases.some((alias) => lower.includes(alias) || alias.includes(lower))) {
      return group;
    }
  }
  return null;
}

export function normalizeCropKey(rawCrop) {
  const group = findAliasGroup(rawCrop);
  if (group) return group.canonical;
  return String(rawCrop || "").trim().toLowerCase();
}

export function formatCropDisplay(rawCrop) {
  const trimmed = String(rawCrop || "").trim();
  if (!trimmed) return "";
  const group = findAliasGroup(trimmed);
  if (group) return group.displayName;
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

export function matchCropProcessId(rawCrop, fallback = "cotton") {
  const group = findAliasGroup(rawCrop);
  if (group?.calendarId) return group.calendarId;
  return fallback;
}

export function matchCropFromOptions(options = [], rawCrop, fallback = "") {
  if (!Array.isArray(options) || options.length === 0) return fallback;
  const targetKey = normalizeCropKey(rawCrop);
  if (!targetKey) return fallback;

  const direct = options.find((opt) => normalizeCropKey(opt) === targetKey);
  if (direct) return direct;

  const partial = options.find((opt) => {
    const optLower = String(opt || "").trim().toLowerCase();
    return optLower && (optLower.includes(targetKey) || targetKey.includes(optLower));
  });
  if (partial) return partial;

  if (options.includes("Other")) return "Other";
  return fallback;
}

export function getStoredActiveCropRecord() {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(ACTIVE_CROP_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed?.crop ? parsed : null;
  } catch {
    return null;
  }
}

export function getActiveCropName(farm = null) {
  const stored = getStoredActiveCropRecord();
  if (stored?.crop && (!stored.farmId || !farm?._id || String(stored.farmId) === String(farm._id))) {
    return stored.crop;
  }
  return farm?.currentCrop || farm?.primaryCrop || "";
}

export function hasExplicitActiveCrop(farm = null) {
  const stored = getStoredActiveCropRecord();
  return Boolean(stored?.crop && (!stored.farmId || !farm?._id || String(stored.farmId) === String(farm._id)));
}

export function setActiveRecommendedCrop(rawCrop, farmId = null) {
  const cleaned = String(rawCrop || "").trim();
  if (!cleaned) return null;

  const record = {
    crop: cleaned,
    canonicalKey: normalizeCropKey(cleaned),
    displayName: formatCropDisplay(cleaned),
    farmId: farmId ? String(farmId) : null,
    updatedAt: new Date().toISOString()
  };

  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(ACTIVE_CROP_STORAGE_KEY, JSON.stringify(record));
    } catch {
      // ignore storage quota errors
    }
    window.dispatchEvent(new CustomEvent(ACTIVE_CROP_EVENT, { detail: record }));
  }

  return record;
}
