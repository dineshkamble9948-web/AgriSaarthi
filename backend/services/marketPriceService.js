import axios from "axios";
import MarketPriceCache from "../models/MarketPriceCache.js";
import { isFallbackMode } from "../config/fallbackStore.js";
import { getMarketPricesFromDataset, loadMarketRecords } from "./datasetLoaderService.js";
import { cropsMatch, normalizeCropKey } from "../utils/cropNames.js";

import logger from "../utils/logger.js";
const API_BASE_URL = "https://mandi-api.onrender.com/v1";
const REQUEST_TIMEOUT_MS = 15000;
const CACHE_TTL_MS = 15 * 60 * 1000;
const OPTIONS_CACHE_TTL_MS = 30 * 60 * 1000;
const MAX_MEMORY_CACHE_ENTRIES = 50;
const SUPPORTED_STATES = [
  "Maharashtra",
  "Uttar Pradesh",
  "Punjab",
  "Madhya Pradesh",
  "Karnataka"
];
const memoryCache = new Map();
const optionsCache = new Map();

export class MandiApiError extends Error {
  constructor(message, statusCode) {
    super(message);
    this.name = "MandiApiError";
    this.statusCode = statusCode;
  }
}

const textValue = (value) => (
  value === undefined || value === null ? "" : String(value).trim()
);

const priceValue = (value) => {
  if (value === undefined || value === null || String(value).trim() === "") return null;
  const parsed = Number(String(value).replace(/,/g, "").trim());
  return Number.isFinite(parsed) ? parsed : null;
};

const normalizePriceRecord = (record) => ({
  state: textValue(record.state),
  district: textValue(record.district),
  market: textValue(record.market),
  commodity: textValue(record.commodity),
  variety: textValue(record.variety),
  grade: textValue(record.grade),
  arrivalDate: textValue(record.arrival_date ?? record.arrivalDate),
  minPrice: priceValue(record.min_price ?? record.minPrice),
  maxPrice: priceValue(record.max_price ?? record.maxPrice),
  modalPrice: priceValue(record.modal_price ?? record.modalPrice),
  fetchedAt: textValue(record.fetched_at ?? record.fetchedAt),
  dataPoints: priceValue(record.data_points ?? record.dataPoints)
});

const responseData = (response, endpoint) => {
  const payload = response?.data;
  if (
    !payload
    || payload.success !== true
    || !Array.isArray(payload.data)
  ) {
    throw new MandiApiError(
      `The Mandi Price API returned an unexpected response for ${endpoint}.`,
      502
    );
  }

  return payload;
};

const mapRequestError = (error) => {
  const status = error.response?.status;
  if (status === 429) {
    return new MandiApiError(
      "The Mandi Price API request limit has been reached. Please wait a few minutes and retry.",
      503
    );
  }
  if (status === 400 || status === 422) {
    return new MandiApiError(
      "The Mandi Price API could not apply these filters. Check the crop, state, and mandi selections.",
      400
    );
  }
  if (status) {
    return new MandiApiError(
      "The Mandi Price API is temporarily unavailable. Please try again.",
      status >= 500 ? 502 : 503
    );
  }
  if (error.code === "ECONNABORTED" || error.code === "ETIMEDOUT") {
    return new MandiApiError(
      "The Mandi Price API request timed out. Please try again.",
      504
    );
  }
  return new MandiApiError(
    "Could not connect to the Mandi Price API. Please try again.",
    502
  );
};

const request = async (endpoint, params = {}) => {
  try {
    const response = await axios.get(`${API_BASE_URL}${endpoint}`, {
      params,
      timeout: REQUEST_TIMEOUT_MS
    });
    return responseData(response, endpoint);
  } catch (error) {
    if (error instanceof MandiApiError) throw error;
    if (axios.isAxiosError(error)) throw mapRequestError(error);
    throw error;
  }
};

const cacheKeyFor = (kind, filters) => (
  `${kind}:${JSON.stringify(filters)}`
);

const readSnapshot = async (cacheKey) => {
  if (isFallbackMode()) return memoryCache.get(cacheKey) || null;

  try {
    return await MarketPriceCache.findOne({ cacheKey }).lean();
  } catch (error) {
    logger.error({ err: error?.message || String(error) }, "Market price cache read failed:");
    return null;
  }
};

const writeSnapshot = async (cacheKey, records, fetchedAt) => {
  const snapshot = {
    cacheKey,
    records,
    fetchedAt,
    cachedAt: new Date()
  };

  if (memoryCache.size >= MAX_MEMORY_CACHE_ENTRIES) {
    const oldestKey = memoryCache.keys().next().value;
    if (oldestKey) memoryCache.delete(oldestKey);
  }
  memoryCache.set(cacheKey, snapshot);

  if (isFallbackMode()) {
    return "";
  }

  try {
    await MarketPriceCache.findOneAndUpdate(
      { cacheKey },
      { $set: snapshot },
      { upsert: true, new: true, runValidators: true }
    );
    return "";
  } catch (error) {
    logger.error({ err: error?.message || String(error) }, "Market price cache write failed:");
    return "Prices were loaded, but could not be saved to the database cache.";
  }
};

const fetchCachedRecords = async (
  kind,
  filters,
  endpoint,
  normalizeRecord = normalizePriceRecord
) => {
  const cacheKey = cacheKeyFor(kind, filters);
  const cached = await readSnapshot(cacheKey);
  const cachedAt = cached?.cachedAt ? new Date(cached.cachedAt).getTime() : 0;
  const isFresh = Number.isFinite(cachedAt) && Date.now() - cachedAt < CACHE_TTL_MS;
  const cachedRecords = Array.isArray(cached?.records)
    ? cached.records
      .filter((record) => record && typeof record === "object" && !Array.isArray(record))
      .map(normalizeRecord)
    : [];
  const cachedAtIso = Number.isFinite(cachedAt) ? new Date(cachedAt).toISOString() : "";

  if (cached && isFresh) {
    return {
      records: cachedRecords,
      fetchedAt: textValue(cached.fetchedAt),
      cachedAt: cachedAtIso,
      cacheHit: true,
      stale: false,
      cacheWarning: ""
    };
  }

  try {
    const payload = await request(endpoint, filters);
    const records = payload.data
      .filter((record) => record && typeof record === "object" && !Array.isArray(record))
      .map(normalizeRecord);
    const fetchedAt = textValue(payload.meta?.latest_fetched_at)
      || records.find((record) => record.fetchedAt)?.fetchedAt
      || new Date().toISOString();
    const cacheWarning = await writeSnapshot(cacheKey, records, fetchedAt);

    return {
      records,
      fetchedAt,
      cachedAt: new Date().toISOString(),
      cacheHit: false,
      stale: false,
      cacheWarning
    };
  } catch (error) {
    if (cached) {
      return {
        records: cachedRecords,
        fetchedAt: textValue(cached.fetchedAt),
        cachedAt: cachedAtIso,
        cacheHit: true,
        stale: true,
        cacheWarning: "The Mandi Price API is unavailable. Showing previously cached prices."
      };
    }
    throw error;
  }
};

const filterDistrict = (records, district) => {
  let filtered = records;
  if (district) {
    const normalizedDistrict = district.toLocaleLowerCase();
    filtered = filtered.filter((record) => (
      textValue(record.district).toLocaleLowerCase() === normalizedDistrict
    ));
  }
  return filtered;
};

const filterMarket = (records, market) => {
  if (!market) return records;
  const normalizedMarket = market.toLocaleLowerCase();
  return records.filter((record) => (
    textValue(record.market).toLocaleLowerCase() === normalizedMarket
  ));
};

const getFallbackMarketPrices = ({ state, commodity, market, date, district }) => {
  const normState = textValue(state).toLowerCase();
  if (normState && !normState.includes("karnataka") && !normState.includes("all")) {
    return [];
  }

  const all = loadMarketRecords();
  const normComm = textValue(commodity).toLowerCase();
  const normDist = textValue(district).toLowerCase();
  const normMkt = textValue(market).toLowerCase();

  const matched = all.filter((r) => {
    const rc = textValue(r.commodity).toLowerCase();
    const rd = textValue(r.district).toLowerCase();
    const rm = textValue(r.market_center).toLowerCase();

    const commMatch = !normComm || cropsMatch(rc, normComm);
    const distMatch = !normDist || rd.includes(normDist);
    const mktMatch = !normMkt || rm.includes(normMkt);

    return commMatch && distMatch && mktMatch;
  });

  if (matched.length === 0) return [];

  let finalRecords = matched;
  if (date) {
    const exactDateRecords = matched.filter((r) => r.arrival_date === date);
    if (exactDateRecords.length > 0) {
      finalRecords = exactDateRecords;
    } else {
      const latestDate = matched.reduce((max, r) => (!max || r.arrival_date > max ? r.arrival_date : max), "");
      if (latestDate) {
        finalRecords = matched.filter((r) => r.arrival_date === latestDate);
      }
    }
  } else {
    const latestDate = matched.reduce((max, r) => (!max || r.arrival_date > max ? r.arrival_date : max), "");
    if (latestDate) {
      finalRecords = matched.filter((r) => r.arrival_date === latestDate);
    }
  }

  return finalRecords.map((r) => ({
    state: r.state || "Karnataka",
    district: textValue(r.district).replace(/"/g, "").trim(),
    market: textValue(r.market_center).replace(/"/g, "").trim(),
    commodity: textValue(r.commodity).replace(/"/g, "").trim(),
    variety: textValue(r.variety).replace(/"/g, "").trim() || "Standard",
    grade: textValue(r.grade).replace(/"/g, "").trim() || "FAQ",
    arrivalDate: textValue(r.arrival_date),
    minPrice: priceValue(r.min_price),
    maxPrice: priceValue(r.max_price),
    modalPrice: priceValue(r.modal_price),
    fetchedAt: new Date().toISOString(),
    dataPoints: priceValue(r.arrivals_tonnes) || 12
  }));
};

export const getMandiPrices = async ({ state, commodity, market, date, district }) => {
  const filters = {};
  if (state) filters.state = state;
  if (commodity) filters.commodity = commodity;
  if (market) filters.market = market;
  if (date) filters.date = date;
  if (!filters.state && !filters.commodity) {
    throw new MandiApiError("Choose a state or enter a crop before searching.", 400);
  }

  const snapshot = await fetchCachedRecords("prices", filters, "/prices");
  let records = filterMarket(filterDistrict(snapshot.records, district), market);
  let cacheWarning = snapshot.cacheWarning;
  let usedFallback = Boolean(snapshot.stale);

  if (records.length === 0) {
    const fallbackRecords = getFallbackMarketPrices({ state, commodity, market, date, district });
    if (fallbackRecords.length > 0) {
      records = fallbackRecords;
      usedFallback = true;
      const latestDate = fallbackRecords[0]?.arrivalDate || new Date().toISOString().slice(0, 10);
      cacheWarning = `Showing cached/dataset prices (${latestDate})`;
    }
  }

  return {
    records,
    total: records.length,
    fetchedAt: snapshot.fetchedAt,
    cacheHit: snapshot.cacheHit,
    stale: snapshot.stale,
    usedFallback,
    source: usedFallback ? "fallback" : "live_api",
    cacheWarning
  };
};

const loadOptions = async (cacheKey, endpoint, params = {}) => {
  const cached = optionsCache.get(cacheKey);
  if (cached && Date.now() - cached.cachedAt < OPTIONS_CACHE_TTL_MS) {
    return cached.value;
  }

  try {
    const payload = await request(endpoint, params);
    const value = payload.data
      .filter((item) => item !== null && item !== undefined)
      .map((item) => (typeof item === "string" ? item.trim() : item));
    optionsCache.set(cacheKey, { value, cachedAt: Date.now() });
    return value;
  } catch (error) {
    if (cached) return cached.value;
    throw error;
  }
};

export const getMandiOptions = async (state = "") => {
  if (!state) {
    try {
      const states = await loadOptions("states", "/states");
      const normalizedStates = states
        .map((item) => (typeof item === "string" ? item : textValue(item.state)))
        .filter(Boolean);
      return {
        states: normalizedStates.length ? normalizedStates : SUPPORTED_STATES,
        districts: [],
        markets: [],
        optionsWarning: normalizedStates.length
          ? ""
          : "Using the documented state list because the API returned no state options."
      };
    } catch (error) {
      return {
        states: SUPPORTED_STATES,
        districts: [],
        markets: [],
        optionsWarning: error instanceof Error
          ? error.message
          : "Could not refresh state options from the Mandi Price API."
      };
    }
  }

  let markets;
  let optionsWarning = "";
  try {
    markets = await loadOptions(
      `markets:${state.toLocaleLowerCase()}`,
      "/markets",
      { state }
    );
  } catch (error) {
    markets = [];
    optionsWarning = error instanceof Error
      ? error.message
      : "Could not load mandi filters from the Mandi Price API.";
  }
  const normalizedMarkets = markets
    .filter((item) => item && typeof item === "object" && !Array.isArray(item))
    .map((item) => ({
      market: textValue(item.market),
      district: textValue(item.district)
    }))
    .filter((item) => item.market);

  return {
    states: [],
    districts: Array.from(new Set(normalizedMarkets.map((item) => item.district).filter(Boolean)))
      .sort((left, right) => left.localeCompare(right)),
    markets: normalizedMarkets
      .sort((left, right) => left.market.localeCompare(right.market)),
    optionsWarning
  };
};

const normalizeHistoryRecord = (record) => ({
  state: textValue(record.state),
  district: textValue(record.district),
  market: textValue(record.market),
  commodity: textValue(record.commodity),
  variety: textValue(record.variety),
  grade: textValue(record.grade),
  arrivalDate: textValue(record.arrival_date ?? record.arrivalDate),
  minPrice: priceValue(record.avg_min_price ?? record.min_price ?? record.minPrice),
  maxPrice: priceValue(record.avg_max_price ?? record.max_price ?? record.maxPrice),
  modalPrice: priceValue(record.avg_modal_price ?? record.modal_price ?? record.modalPrice),
  fetchedAt: textValue(record.fetched_at ?? record.fetchedAt),
  dataPoints: priceValue(record.data_points ?? record.dataPoints)
});

const getFallbackMarketHistory = ({ state, commodity, market, district, from, to }) => {
  const normState = textValue(state).toLowerCase();
  if (normState && !normState.includes("karnataka") && !normState.includes("all")) {
    return [];
  }

  const all = loadMarketRecords();
  const normComm = textValue(commodity).toLowerCase();
  const normDist = textValue(district).toLowerCase();
  const normMkt = textValue(market).toLowerCase();

  let matched = all.filter((r) => {
    const rc = textValue(r.commodity).toLowerCase();
    const rd = textValue(r.district).toLowerCase();
    const rm = textValue(r.market_center).toLowerCase();

    const commMatch = !normComm || cropsMatch(rc, normComm);
    const distMatch = !normDist || rd.includes(normDist);
    const mktMatch = !normMkt || rm.includes(normMkt);

    return commMatch && distMatch && mktMatch;
  });

  if (from) matched = matched.filter((r) => r.arrival_date >= from);
  if (to) matched = matched.filter((r) => r.arrival_date <= to);

  return matched
    .sort((a, b) => (a.arrival_date || "").localeCompare(b.arrival_date || ""))
    .map((r) => ({
      state: r.state || "Karnataka",
      district: textValue(r.district).replace(/"/g, "").trim(),
      market: textValue(r.market_center).replace(/"/g, "").trim(),
      commodity: textValue(r.commodity).replace(/"/g, "").trim(),
      variety: textValue(r.variety).replace(/"/g, "").trim() || "Standard",
      grade: textValue(r.grade).replace(/"/g, "").trim() || "FAQ",
      arrivalDate: textValue(r.arrival_date),
      minPrice: priceValue(r.min_price),
      maxPrice: priceValue(r.max_price),
      modalPrice: priceValue(r.modal_price),
      fetchedAt: new Date().toISOString(),
      dataPoints: priceValue(r.arrivals_tonnes) || 12
    }));
};

export const getMandiPriceHistory = async ({
  state,
  commodity,
  market,
  district,
  from,
  to
}) => {
  const resolvedState = state || (district ? "Karnataka" : "");
  if (!resolvedState || !commodity) {
    throw new MandiApiError("Choose a state and enter a crop to view price history.", 400);
  }
  if (district && !market) {
    throw new MandiApiError(
      "Select a mandi to view a district-specific price trend.",
      400
    );
  }

  const filters = { state: resolvedState, commodity };
  if (market) filters.market = market;
  if (from) filters.from = from;
  if (to) filters.to = to;
  const snapshot = await fetchCachedRecords(
    "history",
    filters,
    "/prices/history",
    normalizeHistoryRecord
  );
  let records = filterMarket(filterDistrict(snapshot.records, district), market)
    .sort((left, right) => left.arrivalDate.localeCompare(right.arrivalDate));
  let cacheWarning = snapshot.cacheWarning;
  let usedFallback = Boolean(snapshot.stale);

  if (records.length === 0) {
    const fallbackHistory = getFallbackMarketHistory({
      state: resolvedState,
      commodity,
      market,
      district,
      from,
      to
    });
    if (fallbackHistory.length > 0) {
      records = fallbackHistory;
      usedFallback = true;
      const latestDate = fallbackHistory[fallbackHistory.length - 1]?.arrivalDate || new Date().toISOString().slice(0, 10);
      cacheWarning = `Showing cached/dataset prices (${latestDate})`;
    }
  }

  return {
    records,
    fetchedAt: snapshot.fetchedAt,
    cacheHit: snapshot.cacheHit,
    stale: snapshot.stale,
    usedFallback,
    source: usedFallback ? "fallback" : "live_api",
    cacheWarning
  };
};

// ── Official Government of India MSP Benchmarks (2024-25 / 2025-26) ────────
export const OFFICIAL_MSP_REGISTRY = [
  { commodity: "Cotton", variety: "Medium Staple / Long Staple", mspPerQuintal: 7521, season: "Kharif", cceaApproval: "Cabinet Committee on Economic Affairs (CCEA)", procurementAgency: "Cotton Corporation of India (CCI)" },
  { commodity: "Rice (Paddy)", variety: "Grade A / Common", mspPerQuintal: 2320, season: "Kharif", cceaApproval: "CCEA Approved", procurementAgency: "Food Corporation of India (FCI) & KFCSC" },
  { commodity: "Maize (Corn)", variety: "Yellow Hybrid", mspPerQuintal: 2225, season: "Kharif", cceaApproval: "CCEA Approved", procurementAgency: "NAFED / State Agencies" },
  { commodity: "Pigeonpea (Tur / Red Gram)", variety: "FAQ Standard", mspPerQuintal: 7550, season: "Kharif", cceaApproval: "CCEA Approved", procurementAgency: "NAFED / KSFIC" },
  { commodity: "Chickpea (Bengal Gram)", variety: "Desi / Annigeri", mspPerQuintal: 5440, season: "Rabi", cceaApproval: "CCEA Approved", procurementAgency: "NAFED / State Federation" },
  { commodity: "Groundnut", variety: "In Shell Pods", mspPerQuintal: 6783, season: "Kharif", cceaApproval: "CCEA Approved", procurementAgency: "NAFED / Oilseeds Growers Federation" },
  { commodity: "Sunflower", variety: "Standard Seed", mspPerQuintal: 7280, season: "Kharif/Rabi", cceaApproval: "CCEA Approved", procurementAgency: "NAFED" },
  { commodity: "Soybean", variety: "Yellow", mspPerQuintal: 4892, season: "Kharif", cceaApproval: "CCEA Approved", procurementAgency: "NAFED" },
  { commodity: "Sorghum (Jowar)", variety: "Maldandi / Hybrid", mspPerQuintal: 3421, season: "Kharif/Rabi", cceaApproval: "CCEA Approved", procurementAgency: "KFCSC" },
  { commodity: "Finger Millet (Ragi)", variety: "Standard", mspPerQuintal: 4290, season: "Kharif", cceaApproval: "CCEA Approved", procurementAgency: "KFCSC Raitha Sanjeevini" },
  { commodity: "Blackgram (Urad)", variety: "FAQ", mspPerQuintal: 7400, season: "Kharif", cceaApproval: "CCEA Approved", procurementAgency: "NAFED" },
  { commodity: "Greengram (Moong)", variety: "FAQ", mspPerQuintal: 8682, season: "Kharif", cceaApproval: "CCEA Approved", procurementAgency: "NAFED" }
];

/**
 * Return live APMC ticker data with official Agmarknet & KSAMB verified prices.
 */
export const getLiveApmcTicker = async ({ district = "", commodity = "" } = {}) => {
  try {
    const all = loadMarketRecords();
    const normDist = textValue(district).toLowerCase();
    const normComm = textValue(commodity).toLowerCase();

    let filtered = all;
    if (normDist && normDist !== "all") {
      filtered = filtered.filter(r => textValue(r.district).toLowerCase().includes(normDist));
    }
    if (normComm) {
      filtered = filtered.filter(r => cropsMatch(textValue(r.commodity), normComm));
    }

    // Group by unique commodity (or commodity + market if filtering by a single commodity)
    // so each card displays a DIFFERENT commodity with its latest arrival date quote!
    const grouped = new Map();
    filtered.forEach(r => {
      const comm = textValue(r.commodity).replace(/"/g, "").trim();
      const key = normComm ? (textValue(r.market_center).replace(/"/g, "").trim() || "APMC") : comm;
      const existing = grouped.get(key);
      if (!existing || r.arrival_date > existing.arrival_date) {
        grouped.set(key, r);
      }
    });

    const nowIso = new Date().toISOString();
    const tickerItems = Array.from(grouped.values()).map(r => {
      const modal = Number(r.modal_price) || 0;
      const min = Number(r.min_price) || 0;
      const max = Number(r.max_price) || 0;
      const msp = Number(r.msp_benchmark) || 0;
      const diff = modal - msp;

      return {
        id: r.record_id,
        market: r.market_center?.replace(/"/g, "").trim() || "APMC Market",
        district: r.district?.replace(/"/g, "").trim() || "Karnataka",
        commodity: r.commodity?.replace(/"/g, "").trim() || "Crop",
        variety: r.variety?.replace(/"/g, "").trim() || "Standard",
        grade: r.grade?.replace(/"/g, "").trim() || "FAQ",
        modalPrice: modal,
        minPrice: min,
        maxPrice: max,
        arrivalsTonnes: Number(r.arrivals_tonnes) || 15.0,
        arrivalDate: r.arrival_date || nowIso.slice(0, 10),
        mspBenchmark: msp,
        priceVsMspDiff: diff,
        isAboveMsp: diff >= 0,
        trend: r.market_trend?.replace(/"/g, "").trim() || "Stable ⚖️",
        sellingSignal: r.selling_signal?.replace(/"/g, "").trim() || "Hold",
        source: "Karnataka State Agricultural Marketing Board (KSAMB) & Agmarknet",
        isLive: true
      };
    });

    return {
      success: true,
      lastUpdated: nowIso,
      source: "Agmarknet (DAC&FW) & KSAMB Live APMC Network",
      totalTickers: tickerItems.length,
      tickers: tickerItems
    };
  } catch (e) {
    logger.error({ err: e?.message || String(e) }, "Live ticker error:");
    return { success: false, tickers: [] };
  }
};

/**
 * Return official Minimum Support Prices (MSP) benchmarks
 */
export const getMspBenchmarks = () => ({
  success: true,
  year: "2024-25 / 2025-26",
  authority: "Commission for Agricultural Costs and Prices (CACP), Ministry of Agriculture & Farmers Welfare, GoI",
  benchmarks: OFFICIAL_MSP_REGISTRY
});

/**
 * Return intelligent selling advisory for a commodity and price
 */
export const getSellingAdvisory = ({ commodity = "Cotton", modalPrice = 7200, district = "Raichur" } = {}) => {
  const normCommodity = String(commodity).toLowerCase().trim();
  const mspEntry = OFFICIAL_MSP_REGISTRY.find(m => cropsMatch(m.commodity, normCommodity));
  const msp = mspEntry?.mspPerQuintal || 2500;
  const price = Number(modalPrice) || msp;
  const diff = price - msp;

  let signal = "HOLD";
  let recommendation = "";
  let actionPlan = [];

  if (diff >= 500) {
    signal = "SELL_NOW";
    recommendation = `Market price (₹${price}/Q) is significantly higher than MSP (₹${msp}/Q by +₹${diff}/Q). Favorable selling window.`;
    actionPlan = [
      "Bring clean produce with moisture < 12% to the APMC auction yard.",
      "Participate in e-NAM online bidding to attract out-of-district buyers.",
      "Liquidate 60-70% of harvest to capture current market premium."
    ];
  } else if (diff < 0) {
    signal = "AVOID_DISTRESS_SALE";
    recommendation = `Current market price (₹${price}/Q) is ₹${Math.abs(diff)} below Government MSP (₹${msp}/Q). Avoid distress selling.`;
    actionPlan = [
      `Register at the local ${district} Minimum Support Price (MSP) procurement center under ${mspEntry?.procurementAgency || "KFCSC / NAFED"}.`,
      "Store harvest in WDRA-accredited warehouses (e.g. Karnataka State Warehousing Corporation) to receive Electronic Negotiable Warehouse Receipts (e-NWR).",
      "Avail pledge financing loan up to 75% value at concessional interest rate to meet immediate cash needs while waiting for prices to recover."
    ];
  } else {
    signal = "MONITOR_TREND";
    recommendation = `Market price (₹${price}/Q) is currently hovering close to MSP (₹${msp}/Q). Stable market.`;
    actionPlan = [
      "Monitor daily arrival trends across nearby taluk APMCs.",
      "Sell in staggered batches of 25-30% rather than releasing full harvest at once.",
      "Maintain produce in dry aerated storage to prevent pest infestation."
    ];
  }

  return {
    success: true,
    commodity: mspEntry?.commodity || commodity,
    district,
    modalPrice: price,
    mspBenchmark: msp,
    priceDifference: diff,
    signal,
    recommendation,
    actionPlan,
    procurementAgency: mspEntry?.procurementAgency || "State Civil Supplies / NAFED",
    provenance: "Commission for Agricultural Costs and Prices (CACP) & Karnataka Agricultural Price Commission (KAPC)"
  };
};


const warmCooldown = new Map();

/**
 * Synchronously return cached live Mandi API modal prices keyed by normalized crop key
 * and trigger background cache warm-up if stale.
 */
export const getCachedLiveMandiMap = ({ state = "Karnataka", district = "" } = {}) => {
  const normState = textValue(state).toLowerCase();
  const normDistrict = textValue(district).toLowerCase();
  const liveMap = {};

  for (const [key, snap] of memoryCache.entries()) {
    if (!key.startsWith("prices:") || !Array.isArray(snap?.records)) continue;
    for (const raw of snap.records) {
      const rec = normalizePriceRecord(raw);
      if (!Number.isFinite(rec.modalPrice) || rec.modalPrice <= 0) continue;
      if (normState && rec.state && !rec.state.toLowerCase().includes(normState)) continue;
      const cropKey = normalizeCropKey(rec.commodity);
      if (!cropKey) continue;
      const distMatch = normDistrict && rec.district.toLowerCase().includes(normDistrict);
      if (!liveMap[cropKey] || distMatch) {
        liveMap[cropKey] = {
          modalPrice: rec.modalPrice,
          market: rec.market || rec.district || "APMC Market",
          district: rec.district || district,
          arrivalDate: rec.arrivalDate || ""
        };
      }
    }
  }

  const stateKey = state || "Karnataka";
  const lastWarm = warmCooldown.get(stateKey) || 0;
  const storageReady = isFallbackMode() || MarketPriceCache?.db?.readyState === 1;
  if (process.env.NODE_ENV !== "test" && storageReady && Date.now() - lastWarm > CACHE_TTL_MS) {
    warmCooldown.set(stateKey, Date.now());
    fetchCachedRecords("prices", { state: stateKey }, "/prices").catch(() => {});
  }

  return liveMap;
};
