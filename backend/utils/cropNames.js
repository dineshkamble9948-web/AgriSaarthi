/**
 * Shared explicit crop-name normalizer & matcher.
 * Avoids substring collisions (e.g. "turmeric"/"turnip" matching "tur" -> pigeonpea,
 * or "bajra"/"foxtail millet" matching "millet" -> ragi).
 */

const MULTI_WORD_ALIASES = [
  [/\bred\s+gram\b/i, "pigeonpea"],
  [/\bpigeon\s+pea(s)?\b/i, "pigeonpea"],
  [/\bbengal\s+gram\b/i, "chickpea"],
  [/\bblack\s+gram\b/i, "blackgram"],
  [/\bgreen\s+gram\b/i, "mungbean"],
  [/\bhorse\s+gram\b/i, "horsegram"],
  [/\bfinger\s+millet\b/i, "ragi"],
  [/\bpearl\s+millet\b/i, "bajra"],
  [/\bfoxtail\s+millet\b/i, "foxtail_millet"],
  [/\bsweet\s+corn\b/i, "maize"]
];

const TOKEN_ALIASES = {
  // Cereals & Millets
  rice: "rice",
  paddy: "rice",
  dhan: "rice",
  bhatta: "rice",
  maize: "maize",
  corn: "maize",
  makka: "maize",
  sorghum: "sorghum",
  jowar: "sorghum",
  jola: "sorghum",
  ragi: "ragi",
  bajra: "bajra",
  sajje: "bajra",
  wheat: "wheat",

  // Pulses
  pigeonpea: "pigeonpea",
  pigeonpeas: "pigeonpea",
  tur: "pigeonpea",
  arhar: "pigeonpea",
  togari: "pigeonpea",
  chickpea: "chickpea",
  chana: "chickpea",
  gram: "chickpea",
  kadale: "chickpea",
  blackgram: "blackgram",
  urad: "blackgram",
  mungbean: "mungbean",
  moong: "mungbean",
  horsegram: "horsegram",
  lentil: "lentil",
  kidneybeans: "kidneybeans",
  mothbeans: "mothbeans",

  // Oilseeds & Commercial
  cotton: "cotton",
  kapas: "cotton",
  groundnut: "groundnut",
  peanut: "groundnut",
  sunflower: "sunflower",
  soybean: "soybean",
  soyabean: "soybean",
  soya: "soybean",
  sugarcane: "sugarcane",
  sesame: "sesame",
  tobacco: "tobacco",
  jute: "jute",
  mulberry: "mulberry",

  // Spices & Vegetables & Fruits
  turmeric: "turmeric",
  haldi: "turmeric",
  tomato: "tomato",
  onion: "onion",
  chilli: "chilli",
  chillies: "chilli",
  pepper: "pepper",
  cardamom: "cardamom",
  ginger: "ginger",
  arecanut: "arecanut",
  coconut: "coconut",
  coffee: "coffee",
  cashew: "cashew",
  banana: "banana",
  mango: "mango",
  guava: "guava",
  sapota: "sapota",
  grapes: "grapes",
  pomegranate: "pomegranate",
  papaya: "papaya",
  watermelon: "watermelon",
  muskmelon: "muskmelon",
  apple: "apple",
  orange: "orange"
};

function sanitizeInput(cropName) {
  return String(cropName || "")
    .toLowerCase()
    .replace(/[()[\],/\\_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Normalize an arbitrary crop name into its canonical lowercase crop key.
 * Returns null if the crop name is unknown (never silently guesses another crop).
 */
export function normalizeCropKey(cropName) {
  const cleaned = sanitizeInput(cropName);
  if (!cleaned) return null;

  if (Object.hasOwn(TOKEN_ALIASES, cleaned)) {
    return TOKEN_ALIASES[cleaned];
  }

  for (const [pattern, target] of MULTI_WORD_ALIASES) {
    if (pattern.test(cleaned)) {
      return target;
    }
  }

  const tokens = cleaned.split(" ").filter(Boolean);
  for (const token of tokens) {
    if (Object.hasOwn(TOKEN_ALIASES, token)) {
      return TOKEN_ALIASES[token];
    }
  }

  return null;
}

/**
 * Strict word/canonical crop equality helper (replaces unsafe substring .includes()).
 */
export function cropsMatch(cropA, cropB) {
  const cleanA = sanitizeInput(cropA);
  const cleanB = sanitizeInput(cropB);
  if (!cleanA || !cleanB) return false;

  const keyA = normalizeCropKey(cleanA);
  const keyB = normalizeCropKey(cleanB);
  if (keyA && keyB) {
    return keyA === keyB;
  }

  return cleanA === cleanB;
}
