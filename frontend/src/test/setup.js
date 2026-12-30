import "@testing-library/jest-dom/vitest";
import { afterAll, afterEach, beforeAll } from "vitest";
import { cleanup } from "@testing-library/react";
import { setupServer } from "msw/node";
import { http, HttpResponse } from "msw";

if (typeof window !== "undefined" && !window.ResizeObserver) {
  window.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}

export const handlers = [
  http.get(/\/api\/health/, () => HttpResponse.json({ success: true, database: "fallback" })),
  http.get(/\/api\/auth\/me/, () => HttpResponse.json({
    success: true,
    user: { _id: "u1", name: "Ramesh Patil", email: "ramesh@example.com", activeCrop: "", modulePreferences: {} }
  })),
  http.patch(/\/api\/auth\/preferences/, async ({ request }) => {
    const body = await request.json().catch(() => ({}));
    return HttpResponse.json({
      success: true,
      activeCrop: body.activeCrop || "",
      modulePreferences: body.module && body.data ? { [body.module]: body.data } : {}
    });
  }),
  http.get(/\/api\/farms\/me/, () => HttpResponse.json({
    success: true,
    farm: {
      _id: "f1",
      farmName: "Raichur Black Soil Farm",
      location: "Raichur, Karnataka",
      state: "Karnataka",
      district: "Raichur",
      area: 5,
      areaUnit: "acres",
      soilType: "Black Soil"
    }
  })),
  http.get(/\/api\/actions\/next/, () => HttpResponse.json({
    success: true,
    source: "official_dataset",
    district: "Raichur",
    activeCrop: "Cotton",
    actions: [
      {
        id: "act-1",
        title: "Inspect Cotton bolls for moisture stress",
        reason: "No rain forecast in next 48h while crop coefficient Kc = 1.15.",
        priority: "high",
        category: "irrigation",
        dueBy: "Today",
        evidence: ["FAO-56 Kc 1.15", "OpenWeather 0mm rain"],
        source: "live_api"
      }
    ]
  })),
  http.get(/\/api\/weather/, () => HttpResponse.json({
    success: true,
    cacheHit: false,
    location: { resolvedName: "Raichur", timezoneOffsetSeconds: 19800 },
    current: { temperatureC: 31, humidityPercent: 52, condition: { description: "clear sky" }, windSpeedKph: 11 },
    daily: [{ date: "2026-07-01", temperatureMinC: 24, temperatureMaxC: 33, rainfallMm: 0, precipitationProbabilityPercent: 10 }]
  })),
  http.get(/\/api\/farms\/[^/]+\/crops/, () => HttpResponse.json({ success: true, cropCycles: [] })),
  http.get(/\/api\/farms\/[^/]+\/alerts/, () => HttpResponse.json({ success: true, alerts: [] })),
  http.get(/\/api\/calendar/, () => HttpResponse.json({
    success: true,
    crop: "Cotton",
    cropKey: "cotton",
    totalTasks: 2,
    completedCount: 0,
    majorCrops: [
      { id: "cotton", name: "Cotton" },
      { id: "rice", name: "Paddy (Rice)" },
      { id: "maize", name: "Maize (Corn)" }
    ],
    tasks: [
      {
        taskId: "task_cotton_1",
        cropKey: "cotton",
        cropName: "Cotton",
        stage: "Land Preparation & Sowing",
        dayRange: "Day 0–7",
        dayOffset: 0,
        scheduledDate: "2026-06-15",
        activity: "Deep summer ploughing, basal DAP & MOP, and 90x60 cm sowing.",
        howToDoIt: ["Sow treated seeds at 4–5 cm depth with 90x60 cm spacing."],
        commonMistakes: ["Sowing deeper than 6 cm reduces germination."],
        youtubeVideo: {
          title: "Cotton: Land Preparation & Sowing — Video Guide",
          url: "https://www.youtube.com/results?search_query=Cotton+sowing+ICAR",
          kannadaUrl: "https://www.youtube.com/results?search_query=Cotton+kannada"
        },
        category: "Sowing",
        isCompleted: false,
        isCurrentStage: true
      }
    ]
  })),
  http.post(/\/api\/calendar\/toggle/, () => HttpResponse.json({ success: true, completed: true, isCompleted: true })),
  http.get(/\/api\/market\/ticker/, () => HttpResponse.json({
    success: true,
    source: "synthetic_model",
    tickers: []
  })),
  http.get(/\/api\/market\/prices/, () => HttpResponse.json({
    success: true,
    source: "official_dataset",
    records: [
      { commodity: "Cotton", market: "Raichur APMC", district: "Raichur", state: "Karnataka", modalPrice: 7450, minPrice: 7000, maxPrice: 7800, arrivalDate: "2026-07-01" }
    ]
  })),
  http.post(/\/api\/simulate/, () => HttpResponse.json({
    success: true,
    source: "official_dataset",
    inputs: { areaAcres: 5, irrigationMethod: "Drip", sowingMonth: "June", season: "Kharif", district: "Raichur" },
    assumptions: ["Yield benchmarks come from DES Karnataka historical averages."],
    highlights: {
      bestByProfit: "Cotton",
      bestByLowestWater: "Chickpea",
      bestByLowestRisk: "Chickpea"
    },
    results: [
      {
        crop: "Cotton",
        expectedYield: { totalMeanQtl: 42, totalMinQtl: 35, totalMaxQtl: 48 },
        waterNeed: { cropEtcMm: 690, grossIrrigationMm: 767, efficiencyPercent: 90 },
        diseaseRisk: { score: 42, level: "Moderate", drivers: ["Moderate humidity"] },
        expectedPrice: { meanPerQtl: 7450, stdPerQtl: 320 },
        costOfCultivation: { total: 167900 },
        expectedRevenue: 312900,
        expectedProfit: 145000,
        roiPercent: 86.4
      },
      {
        crop: "Chickpea",
        expectedYield: { totalMeanQtl: 28, totalMinQtl: 24, totalMaxQtl: 32 },
        waterNeed: { cropEtcMm: 310, grossIrrigationMm: 344, efficiencyPercent: 90 },
        diseaseRisk: { score: 22, level: "Low", drivers: ["Dry canopy microclimate"] },
        expectedPrice: { meanPerQtl: 5600, stdPerQtl: 210 },
        costOfCultivation: { total: 72000 },
        expectedRevenue: 156800,
        expectedProfit: 84800,
        roiPercent: 117.8
      }
    ]
  }))
];

export const server = setupServer(...handlers);

beforeAll(() => server.listen({ onUnhandledRequest: "warn" }));
afterEach(() => {
  server.resetHandlers();
  cleanup();
  localStorage.clear();
});
afterAll(() => server.close());
