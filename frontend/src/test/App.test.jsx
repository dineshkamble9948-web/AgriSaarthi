import { describe, it, expect, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { axe } from "vitest-axe";
import { http, HttpResponse } from "msw";

import { server } from "./setup";
import enLocale from "../locales/en.json";
import knLocale from "../locales/kn.json";
import hiLocale from "../locales/hi.json";
import { LanguageProvider } from "../utils/LanguageContext";
import AuthPage from "../pages/AuthPage";
import Dashboard from "../pages/Dashboard";
import WhatIfSimulator from "../pages/modules/WhatIfSimulator";
import NextBestAction from "../pages/modules/NextBestAction";
import DiseaseDetection from "../pages/modules/DiseaseDetection";
import AgriculturalOfficers from "../pages/modules/AgriculturalOfficers";
import FarmingCalendar from "../pages/modules/FarmingCalendar";
import FarmHealthReport from "../pages/modules/FarmHealthReport";
import CropRecommendation from "../pages/modules/CropRecommendation";
import Fertilizer from "../pages/modules/Fertilizer";
import Soil from "../pages/modules/Soil";
import { getCurrentKharifRabiSummerSeason, getCurrentMonthName, getSeasonForMonth } from "../utils/agroSeason";
import { clearSessionClientPrefs, hydrateUserPreferences, persistActiveCropSelection } from "../utils/userPreferences";
import { getActiveCropName } from "../utils/activeCrop";
import navigation from "../components/navigation";
import SourceBadge from "../components/SourceBadge";
import Header from "../components/Header";
import ProtectedRoute from "../components/ProtectedRoute";
import api, { getSessionAuthToken, setSessionAuthToken } from "../services/api";
import {
  calculateLandArea,
  createDefaultBoundaryBox,
  hasSelfIntersection,
  untanglePolygonPoints,
  wouldNextSegmentIntersect
} from "../utils/geospatial";

const sampleFarm = {
  _id: "f1",
  farmName: "Raichur Black Soil Farm",
  location: "Raichur, Karnataka",
  state: "Karnataka",
  district: "Raichur",
  area: 5,
  areaUnit: "acres",
  soilType: "Black Soil"
};

const sampleUser = {
  _id: "u1",
  name: "Ramesh Patil",
  email: "ramesh@example.com"
};

function renderWithProviders(ui, { route = "/" } = {}) {
  return render(
    <LanguageProvider>
      <MemoryRouter initialEntries={[route]}>
        {ui}
      </MemoryRouter>
    </LanguageProvider>
  );
}

describe("AgriSaarthi Frontend Tests & Accessibility", () => {
  it("renders SourceBadge variants cleanly and passes axe a11y", async () => {
    const { container } = renderWithProviders(
      <div>
        <SourceBadge source="live_api" />
        <SourceBadge source="official_dataset" />
        <SourceBadge source="synthetic_model" />
        <SourceBadge source="ml_model" />
        <SourceBadge source="fallback" />
      </div>
    );

    expect(screen.getByText(/Live API/i)).toBeInTheDocument();
    expect(screen.getByText(/Official Dataset/i)).toBeInTheDocument();
    expect(screen.getByText(/Synthetic Model/i)).toBeInTheDocument();
    expect(screen.getByText(/ML Model/i)).toBeInTheDocument();
    expect(screen.getByText(/Cached \/ Fallback/i)).toBeInTheDocument();

    const results = await axe(container);
    expect(results.violations).toHaveLength(0);
  });

  it("renders AuthPage sign-in and register tabs and passes axe a11y", async () => {
    const user = userEvent.setup();
    const { container } = renderWithProviders(<AuthPage onAuth={() => {}} />);

    expect(screen.getByRole("heading", { name: /Welcome back/i })).toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: /Create Account/i }));
    expect(screen.getByLabelText(/Full Name/i)).toBeInTheDocument();

    const results = await axe(container);
    expect(results.violations).toHaveLength(0);
  });

  it("redirects unauthenticated access away from protected routes to /login", () => {
    renderWithProviders(
      <Routes>
        <Route
          path="/"
          element={(
            <ProtectedRoute token={null} user={null} farm={null}>
              <div>Secret Farm Dashboard</div>
            </ProtectedRoute>
          )}
        />
        <Route path="/login" element={<div>Login Screen Redirected</div>} />
      </Routes>,
      { route: "/" }
    );

    expect(screen.getByText("Login Screen Redirected")).toBeInTheDocument();
    expect(screen.queryByText("Secret Farm Dashboard")).not.toBeInTheDocument();
  });

  it("switches language between English, Kannada, and Hindi cleanly and persists selection", async () => {
    const user = userEvent.setup();
    const { container } = renderWithProviders(
      <Header setMobileOpen={() => {}} user={sampleUser} onLogout={() => {}} onSwitchAccount={() => {}} />,
      { route: "/" }
    );

    const select = screen.getByLabelText(/Switch Language/i);
    await user.selectOptions(select, "kn");
    expect(localStorage.getItem("agrisaarthi_lang")).toBe("kn");
    expect(screen.getByRole("heading", { name: /ಡ್ಯಾಶ್‌ಬೋರ್ಡ್/i })).toBeInTheDocument();

    await user.selectOptions(select, "hi");
    expect(localStorage.getItem("agrisaarthi_lang")).toBe("hi");
    expect(screen.getByRole("heading", { name: /डैशबोर्ड/i })).toBeInTheDocument();

    const results = await axe(container);
    expect(results.violations).toHaveLength(0);
  });

  it("renders Dashboard Today's Actions card from /api/actions/next MSW mock", async () => {
    renderWithProviders(<Dashboard farm={sampleFarm} user={sampleUser} />);

    await waitFor(() => {
      expect(screen.getByText(/Inspect Cotton bolls for moisture stress/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/No rain forecast in next 48h/i)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /Daily Crop Farming Process & Progress/i })).toBeInTheDocument();
    expect(screen.getByText(/Sowing deeper than 6 cm reduces germination/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Watch Step Video \(YouTube\)/i })).toBeInTheDocument();
  });

  it("renders WhatIfSimulator side-by-side comparison & highlights from /api/simulate", async () => {
    const { container } = renderWithProviders(<WhatIfSimulator farm={sampleFarm} />);

    await waitFor(() => {
      expect(screen.getByText(/Best by Profit/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/Best by Lowest Water/i)).toBeInTheDocument();
    expect(screen.getByText(/Best by Lowest Risk/i)).toBeInTheDocument();

    const results = await axe(container);
    expect(results.violations).toHaveLength(0);
  });

  it("renders WhatIfSimulator 3-crop highlights, synthetic price warning, and unsupported-crop error", async () => {
    const user = userEvent.setup();
    server.use(
      http.post(/\/api\/simulate/, () => HttpResponse.json({
        success: true,
        source: "synthetic_model",
        price_source: "synthetic",
        price_warning: "Synthetic price warning: using synthetic APMC dataset values.",
        provenance: { confidence: "estimated" },
        assumptions: ["Synthetic market fallback used for Tomato."],
        highlights: { bestByProfit: "Tomato", bestByLowestWater: "Chickpea", bestByLowestRisk: "Chickpea" },
        results: [
          {
            crop: "Cotton",
            expectedYield: { totalMeanQtl: 30, totalMinQtl: 25, totalMaxQtl: 35 },
            waterNeed: { cropEtcMm: 725, grossIrrigationMm: 800 },
            diseaseRisk: { score: 40, level: "Medium", drivers: ["Humidity"] },
            expectedPrice: { meanPerQtl: 7521, stdPerQtl: 600 },
            costOfCultivation: { total: 64000, lowTotal: 55000, highTotal: 73000, confidence: "estimated", citation: "team estimate - verify" },
            expectedRevenue: 225630,
            expectedProfit: 161630,
            expectedProfitRange: { low: 110000, mid: 161630, high: 210000 },
            roiPercent: 252.5,
            roiRange: { low: 150.7, mid: 252.5, high: 381.8 }
          },
          {
            crop: "Groundnut",
            expectedYield: { totalMeanQtl: 18, totalMinQtl: 14, totalMaxQtl: 22 },
            waterNeed: { cropEtcMm: 520, grossIrrigationMm: 580 },
            diseaseRisk: { score: 34, level: "Low", drivers: ["Drip lowers wetness"] },
            expectedPrice: { meanPerQtl: 6783, stdPerQtl: 540 },
            costOfCultivation: { total: 56000, lowTotal: 48000, highTotal: 64000, confidence: "estimated", citation: "team estimate - verify" },
            expectedRevenue: 122094,
            expectedProfit: 66094,
            expectedProfitRange: { low: 35000, mid: 66094, high: 98000 },
            roiPercent: 118.0,
            roiRange: { low: 54.7, mid: 118.0, high: 204.2 }
          },
          {
            crop: "Tomato",
            expectedYield: { totalMeanQtl: 90, totalMinQtl: 75, totalMaxQtl: 105 },
            waterNeed: { cropEtcMm: 600, grossIrrigationMm: 667 },
            diseaseRisk: { score: 48, level: "Medium", drivers: ["Monsoon overlap"] },
            expectedPrice: { meanPerQtl: 2800, stdPerQtl: 900, price_source: "synthetic" },
            costOfCultivation: { total: 103000, lowTotal: 87000, highTotal: 123000, confidence: "estimated", citation: "team estimate - verify" },
            expectedRevenue: 252000,
            expectedProfit: 149000,
            expectedProfitRange: { low: 70000, mid: 149000, high: 220000 },
            roiPercent: 144.7,
            roiRange: { low: 56.9, mid: 144.7, high: 252.9 }
          }
        ]
      }))
    );

    renderWithProviders(<WhatIfSimulator farm={sampleFarm} />);
    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(/using synthetic APMC dataset values/i);
    });
    expect(screen.getByText(/Option 3: Tomato/i)).toBeInTheDocument();
    expect(screen.getByText(/150\.7% to 381\.8%/i)).toBeInTheDocument();

    // Now simulate server rejecting unsupported crop with HTTP 400
    server.use(
      http.post(/\/api\/simulate/, () =>
        HttpResponse.json({ success: false, message: 'Unsupported crop: "turnip".' }, { status: 400 })
      )
    );
    await user.click(screen.getByRole("button", { name: /Run Simulation/i }));
    await waitFor(() => {
      expect(screen.getByText(/Unsupported crop: "turnip"/i)).toBeInTheDocument();
    });
  });

  it("renders NextBestAction ranked actions, empty state, and error state", async () => {
    const user = userEvent.setup();
    renderWithProviders(<NextBestAction farm={sampleFarm} />);
    await waitFor(() => {
      expect(screen.getByText(/Inspect Cotton bolls for moisture stress/i)).toBeInTheDocument();
    });
    expect(screen.getByRole("link", { name: /Open Smart Irrigation/i })).toHaveAttribute("href", "/irrigation");
    await user.click(screen.getByRole("button", { name: /Mark Done/i }));
    expect(screen.getByText(/1\/1 completed today/i)).toBeInTheDocument();

    server.use(
      http.get(/\/api\/actions\/next/, () =>
        HttpResponse.json({ success: true, source: "official_dataset", district: "Raichur", actions: [] })
      )
    );
    renderWithProviders(<NextBestAction farm={sampleFarm} />);
    await waitFor(() => {
      expect(screen.getByText(/No urgent actions triggered right now/i)).toBeInTheDocument();
    });

    server.use(
      http.get(/\/api\/actions\/next/, () =>
        HttpResponse.json({ success: false, message: "Database temporarily unreachable" }, { status: 500 })
      )
    );
    renderWithProviders(<NextBestAction farm={sampleFarm} />);
    await waitFor(() => {
      expect(screen.getByText(/Action engine unavailable/i)).toBeInTheDocument();
    });
    expect(screen.getByRole("button", { name: /Retry/i })).toBeInTheDocument();
    expect(screen.getByText(/Database temporarily unreachable/i)).toBeInTheDocument();
  });

  it("renders DiseaseDetection heuristic-warning state and hides diagnosis + confidence", async () => {
    const user = userEvent.setup();
    server.use(
      http.get(/\/api\/disease\/history/, () => HttpResponse.json({ success: true, history: [] })),
      http.post(/\/api\/disease\/analyze/, () =>
        HttpResponse.json({
          success: true,
          mode: "heuristic",
          is_diagnosis: false,
          source: "fallback",
          warning: "Model unavailable: this is a rough colour check, not a diagnosis. Consult the nearest RSK/KVK officer.",
          crop: "Rice",
          prediction: {
            mode: "heuristic",
            is_diagnosis: false,
            prediction: null,
            confidence: null,
            confidence_percent: null,
            warning: "Model unavailable: this is a rough colour check, not a diagnosis. Consult the nearest RSK/KVK officer.",
            prediction_source: "heuristic_fallback"
          },
          results: []
        })
      )
    );

    const { container } = renderWithProviders(<DiseaseDetection farm={sampleFarm} />);
    const fileInput = container.querySelector('input[type="file"]');
    const mockFile = new File(["fake-png-bytes"], "leaf.png", { type: "image/png" });
    await user.upload(fileInput, mockFile);
    await user.click(screen.getByRole("button", { name: /Analyze Disease & Get Treatment/i }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        /Model unavailable: this is a rough colour check, not a diagnosis/i
      );
    });
    expect(screen.queryByText(/% Confidence/i)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Switch to Symptom Diagnostic Matrix/i })).toBeInTheDocument();
  });

  it("en, kn, and hi locale files share identical translation key sets", () => {
    const enKeys = Object.keys(enLocale).sort();
    const knKeys = Object.keys(knLocale).sort();
    const hiKeys = Object.keys(hiLocale).sort();

    expect(enKeys.length).toBeGreaterThan(20);
    expect(knKeys).toEqual(enKeys);
    expect(hiKeys).toEqual(enKeys);
  });

  it("detects and untangles self-intersecting farm boundary polygons and generates quick starter boxes", () => {
    // Bowtie / crossed 4-corner boundary: (top-left -> bottom-right -> top-right -> bottom-left)
    const bowtie = [
      [16.210, 77.340],
      [16.200, 77.350],
      [16.210, 77.350],
      [16.200, 77.340]
    ];
    expect(hasSelfIntersection(bowtie)).toBe(true);

    const untangled = untanglePolygonPoints(bowtie);
    expect(untangled).toHaveLength(4);
    expect(hasSelfIntersection(untangled)).toBe(false);
    expect(calculateLandArea(untangled).acres).toBeGreaterThan(0);

    // Live next-segment preview crossing check
    expect(
      wouldNextSegmentIntersect(
        [
          [16.210, 77.340],
          [16.210, 77.350],
          [16.200, 77.350]
        ],
        [16.215, 77.345]
      )
    ).toBe(true);

    // Quick 4-corner starter box should be non-intersecting and near requested acreage
    const box = createDefaultBoundaryBox([16.2076, 77.3463], 2);
    expect(box).toHaveLength(4);
    expect(hasSelfIntersection(box)).toBe(false);
    expect(calculateLandArea(box).acres).toBeCloseTo(2, 0);
  });

  it("renders AgriculturalOfficers nearby fertilizer, pesticide & insecticide advisory shops", async () => {
    server.use(
      http.get(/\/api\/officers\/shops/, () =>
        HttpResponse.json({
          success: true,
          source: "live_api",
          locationLabel: "Raichur",
          liveNote: "Found 1 mapped agro-input location within 80 km via OpenStreetMap.",
          quickNearbySearches: [
            {
              id: "search-fertilizer-shops",
              title: "Nearby Fertilizer Shops & Agro Kendras",
              description: "Find licensed NPK, Urea, DAP, MOP, and micronutrient dealers near Raichur.",
              category: "Fertilizers",
              mapUrl: "https://www.google.com/maps/search/?api=1&query=fertilizer+shop"
            }
          ],
          liveShops: [
            {
              id: "osm-1",
              name: "Raichur Kisan Agro Fertilizers",
              address: "APMC Road, Raichur, Karnataka",
              category: "agrarian",
              distanceKm: 1.4,
              directionsUrl: "https://www.google.com/maps/dir/?api=1&destination=16.21,77.35"
            }
          ],
          rskInputCounters: [
            {
              id: "rsk-1",
              name: "RSK Raichur — Agri-Input & Advisory Desk",
              type: "Govt Subsidized Inputs & Advice",
              advisoryTopics: ["Fertilizers & Micronutrients", "Pesticides & Bio-Control", "Insecticides & Dosage Safety"],
              address: "Near APMC Yard, Raichur",
              phone: "9480691234",
              directionsUrl: "https://www.google.com/maps/search/?api=1&query=RSK+Raichur"
            }
          ],
          buyerSafetyChecklist: [
            "Always ask the dealer for a printed GST cash memo mentioning batch number, expiry date, and MRP."
          ]
        })
      ),
      http.get(/\/api\/officers/, () =>
        HttpResponse.json({
          success: true,
          source: "official_dataset",
          officers: [
            {
              id: "rsk-raichur-kasaba",
              name: "Raitha Samparka Kendra (RSK) Raichur Kasaba",
              officerName: "Shri Mallikarjun",
              designation: "Assistant Agricultural Officer",
              department: "Department of Agriculture, Karnataka",
              district: "Raichur",
              taluk: "Raichur",
              category: "Raitha Samparka Kendra",
              officeAddress: "Near APMC Yard, Raichur",
              officeTimings: "10:00 AM - 5:30 PM",
              mobile: "9480691234"
            }
          ]
        })
      )
    );

    renderWithProviders(<AgriculturalOfficers farm={sampleFarm} />);
    await waitFor(() => {
      expect(screen.getByText(/Raichur Kisan Agro Fertilizers/i)).toBeInTheDocument();
    });
    expect(screen.getByRole("heading", { name: /Nearby Fertilizer, Pesticide & Insecticide Advisory Shops/i })).toBeInTheDocument();
    expect(screen.getByText(/RSK Raichur — Agri-Input & Advisory Desk/i)).toBeInTheDocument();
    expect(screen.getByText(/Safe Buying Checklist Before Purchasing Fertilizers or Insecticides/i)).toBeInTheDocument();
  });

  it("places Crop Farming Process near top of main menu and renders steps, mistakes, videos, and progress tracking", async () => {
    const user = userEvent.setup();
    // Main Menu index 1 (right below Dashboard) must be Crop Farming Process (/calendar)
    expect(navigation[0].items[0].path).toBe("/");
    expect(navigation[0].items[1].path).toBe("/calendar");

    renderWithProviders(<FarmingCalendar farm={sampleFarm} />);
    await waitFor(() => {
      expect(screen.getByText(/Land Preparation & Sowing/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/How to Do This Step Correctly/i)).toBeInTheDocument();
    expect(screen.getByText(/Common Mistakes Farmers Make/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Watch Step Video \(YouTube\)/i })).toBeInTheDocument();
    expect(screen.getByText(/0\/1 \(0%\)/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Mark Land Preparation & Sowing completed/i }));
    await waitFor(() => {
      expect(screen.getByText(/1\/1 \(100%\)/)).toBeInTheDocument();
    });
  });

  it("forwards cross-origin session token without localStorage and clears cleanly on logout/401", async () => {
    const user = userEvent.setup();
    let seenAuthHeader = "";

    server.use(
      http.post(/\/api\/auth\/login/, () =>
        HttpResponse.json({
          success: true,
          token: "session-jwt-123",
          user: sampleUser
        })
      ),
      http.get(/\/api\/farms\/me/, ({ request }) => {
        seenAuthHeader = request.headers.get("authorization") || "";
        return HttpResponse.json({ success: true, farm: sampleFarm });
      })
    );

    const authCalls = [];
    renderWithProviders(
      <AuthPage
        onAuth={async (loggedUser, token) => {
          authCalls.push({ loggedUser, token });
          setSessionAuthToken(token);
          await api.get("/farms/me", { skipUnauthorizedEvent: true });
        }}
      />
    );

    await user.type(screen.getByLabelText(/Email Address/i), "ramesh@example.com");
    await user.type(screen.getByPlaceholderText(/Enter your password/i), "StrongPassword#2026");
    await user.click(screen.getByRole("button", { name: /Login to Dashboard/i }));

    await waitFor(() => {
      expect(authCalls).toHaveLength(1);
    });
    expect(authCalls[0].token).toBe("session-jwt-123");
    expect(getSessionAuthToken()).toBe("session-jwt-123");
    expect(localStorage.getItem("agrisaarthi_token")).toBeNull();
    expect(seenAuthHeader).toBe("Bearer session-jwt-123");

    setSessionAuthToken(null);
    expect(getSessionAuthToken()).toBeNull();
  });

  it("renders YouTube step videos and mistake guidance even when /api/calendar returns legacy task shape", async () => {
    server.use(
      http.get(/\/api\/calendar/, () =>
        HttpResponse.json({
          success: true,
          crop: "Cotton",
          tasks: [
            {
              taskId: "legacy_1",
              stage: "Land Preparation & Sowing",
              activity: "Deep summer ploughing and 90x60 cm sowing.",
              category: "Sowing",
              dayOffset: 0,
              scheduledDate: "2026-06-15",
              isCompleted: false
            }
          ]
        })
      )
    );

    renderWithProviders(<FarmingCalendar farm={sampleFarm} />);
    await waitFor(() => {
      expect(screen.getByText(/How to Do This Step Correctly/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/Common Mistakes Farmers Make/i)).toBeInTheDocument();
    const ytLink = screen.getByRole("link", { name: /Watch Step Video \(YouTube\)/i });
    expect(ytLink).toHaveAttribute("href", expect.stringContaining("https://www.youtube.com/results?search_query="));
    expect(screen.getByRole("link", { name: /ಕನ್ನಡ ವೀಡಿಯೊ ನೋಡಿ/i })).toBeInTheDocument();
  });

  it("translates module headers, SourceBadges, and inner controls cleanly when switching to Kannada and Hindi", async () => {
    const user = userEvent.setup();
    localStorage.setItem("agrisaarthi_lang", "en");

    renderWithProviders(
      <div>
        <Header setMobileOpen={() => {}} user={sampleUser} onLogout={() => {}} onSwitchAccount={() => {}} />
        <SourceBadge source="synthetic_model" />
        <FarmingCalendar farm={sampleFarm} />
        <NextBestAction farm={sampleFarm} />
        <WhatIfSimulator farm={sampleFarm} />
      </div>
    );

    await waitFor(() => {
      expect(screen.getByText(/How to Do This Step Correctly/i)).toBeInTheDocument();
      expect(screen.getByText(/Configure Scenario Assumptions/i)).toBeInTheDocument();
    });

    const select = screen.getByLabelText(/Switch Language/i);
    await user.selectOptions(select, "kn");

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /ಬೆಳೆ ಕೃಷಿ ಪ್ರಕ್ರಿಯೆ/i })).toBeInTheDocument();
    });
    expect(screen.getByText(/ಈ ಹಂತವನ್ನು ಸರಿಯಾಗಿ ಮಾಡುವ ವಿಧಾನ/i)).toBeInTheDocument();
    expect(screen.getByText(/ರೈತರು ಮಾಡುವ ಸಾಮಾನ್ಯ ತಪ್ಪುಗಳು/i)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /ಮುಂದಿನ ಅತ್ಯುತ್ತಮ ಕ್ರಮ ನಿರ್ಧಾರ ವ್ಯವಸ್ಥೆ/i })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /ಸನ್ನಿವೇಶದ ವಿವರಗಳನ್ನು ನಮೂದಿಸಿ/i })).toBeInTheDocument();
    expect(screen.getAllByText(/ಮಾದರಿ ಅಂದಾಜು/i).length).toBeGreaterThan(0);

    await user.selectOptions(select, "hi");

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /फसल खेती प्रक्रिया/i })).toBeInTheDocument();
    });
    expect(screen.getByText(/इस चरण को सही तरीके से कैसे करें/i)).toBeInTheDocument();
    expect(screen.getByText(/किसान द्वारा की जाने वाली आम गलतियाँ/i)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /अगला सर्वोत्तम कदम निर्णय इंजन/i })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /परिदृश्य अनुमान सेट करें/i })).toBeInTheDocument();
    expect(screen.getAllByText(/मॉडल अनुमान/i).length).toBeGreaterThan(0);

    await user.selectOptions(select, "en");
  });

  it("generates printable FarmHealthReport at farm level when no sub-plots exist", async () => {
    server.use(
      http.get(/\/api\/farms\/f1\/plots/, () => HttpResponse.json({ success: true, plots: [] })),
      http.get(/\/api\/reports\/farms\/f1\/health-report/, () =>
        HttpResponse.json({
          success: true,
          report: {
            reportId: "REP-FARM-1",
            healthScore: 84,
            generatedAt: "2026-12-08T00:00:00.000Z",
            farmer: { name: "Ramesh Patil", phone: "9876543210", village: "Sirwar", taluk: "Raichur", district: "Raichur", state: "Karnataka" },
            plot: { plotName: "Raichur Black Soil Farm", area: 5, areaUnit: "acres", soilType: "Black Soil", irrigationType: "Drip", currentCrop: "Cotton" },
            soilCondition: { nitrogenValue: "210 kg/ha", nitrogenStatus: "Low", phosphorusValue: "18.5 kg/ha", phosphorusStatus: "Medium", potassiumValue: "310 kg/ha", potassiumStatus: "High", ph: 8.2, phStatus: "Alkaline" },
            fertilizerPrescription: {
              commercialProducts: [{ product: "Urea", totalQuantityKg: 420, bags50Kg: 8.4 }],
              splitSchedule: [{ stage: "Basal (Sowing Day 0)", ureaShare: "50%", dapShare: "100%", mopShare: "100%", advisory: "Drill at sowing" }]
            },
            irrigationStatus: { guidance: "Inspect field today." },
            weatherSummary: { rainfallOutlookMm: 0, condition: "Clear sky" },
            disclaimer: "Advisory report."
          }
        })
      )
    );

    renderWithProviders(<FarmHealthReport farm={sampleFarm} />);
    await waitFor(() => {
      expect(screen.getByText(/REP-FARM-1/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/What to complete for a personalized Plot Health Report/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Farm Digital Twin/i })).toHaveAttribute("href", "/digital-twin");
    expect(screen.getByText(/Urea: 420 kg \(8.4 bags\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Basal \(Sowing Day 0\):/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Print \/ Save PDF Report/i })).not.toBeDisabled();
  });

  it("formats decimal plot area cleanly and falls back to farm report if plot report endpoint fails", async () => {
    server.use(
      http.get(/\/api\/farms\/f1\/plots/, () =>
        HttpResponse.json({
          success: true,
          plots: [{ _id: "p1", plotName: "plot1", area: 2.272293732358682, areaUnit: "acres" }]
        })
      ),
      http.get(/\/api\/reports\/plots\/p1\/health-report/, () =>
        HttpResponse.json({ success: false, message: "Plot not found" }, { status: 404 })
      ),
      http.get(/\/api\/reports\/farms\/f1\/health-report/, () =>
        HttpResponse.json({
          success: true,
          report: {
            reportId: "REP-RECOVER-1",
            healthScore: 84,
            generatedAt: "2026-12-08T00:00:00.000Z",
            farmer: { name: "Dinesh", phone: "9876543210", village: "Sirwar", taluk: "Raichur", district: "Raichur", state: "Karnataka" },
            plot: { plotName: "plot1", area: 2.272293732358682, areaUnit: "acres", soilType: "Medium Black", irrigationType: "Drip", currentCrop: "Cotton" },
            soilCondition: { nitrogenValue: "210 kg/ha", nitrogenStatus: "Low", phosphorusValue: "18.5 kg/ha", phosphorusStatus: "Medium", potassiumValue: "310 kg/ha", potassiumStatus: "High", ph: 8.2, phStatus: "Alkaline" },
            fertilizerPrescription: { commercialProducts: [], splitSchedule: [] },
            irrigationStatus: { guidance: "Inspect field today." },
            weatherSummary: { rainfallOutlookMm: 0, condition: "Clear sky" },
            disclaimer: "Advisory report."
          }
        })
      )
    );

    const printSpy = vi.spyOn(window, "print").mockImplementation(() => {});
    const user = userEvent.setup();
    renderWithProviders(<FarmHealthReport farm={sampleFarm} />);
    expect(await screen.findByText(/plot1 \(2\.27 acres\)/i)).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText(/REP-RECOVER-1/i)).toBeInTheDocument();
    });
    const printBtn = screen.getByRole("button", { name: /Print \/ Save PDF Report/i });
    expect(printBtn).not.toBeDisabled();
    expect(screen.getByRole("button", { name: /Download Report/i })).not.toBeDisabled();
    await user.click(printBtn);
    expect(printSpy).toHaveBeenCalledTimes(1);
    printSpy.mockRestore();
  });

  it("builds printable FarmHealthReport locally when both server report endpoints return 404", async () => {
    localStorage.removeItem("agrisaarthi_active_crop");
    server.use(
      http.get(/\/api\/farms\/f1\/plots/, () =>
        HttpResponse.json({
          success: true,
          plots: [{ _id: "p1", plotName: "plot1", area: 2.272293732358682, areaUnit: "acres" }]
        })
      ),
      http.get(/\/api\/reports\/plots\/p1\/health-report/, () =>
        HttpResponse.json({ success: false }, { status: 404 })
      ),
      http.get(/\/api\/reports\/farms\/f1\/health-report/, () =>
        HttpResponse.json({ success: false }, { status: 404 })
      )
    );

    renderWithProviders(<FarmHealthReport farm={sampleFarm} user={sampleUser} />);
    await waitFor(() => {
      expect(screen.getByText(/REP-LOCAL-/i)).toBeInTheDocument();
    });
    expect(screen.getByRole("button", { name: /Print \/ Save PDF Report/i })).not.toBeDisabled();
    expect(screen.getByRole("button", { name: /Download Report/i })).not.toBeDisabled();
    expect(screen.getByText(/Di-Ammonium Phosphate \(DAP\):/i)).toBeInTheDocument();
  });

  it("sets selected recommended crop (e.g. Paddy/Rice) as default across Dashboard, Farming Process, Fertilizer, Soil, Disease, and Simulator", async () => {
    const user = userEvent.setup();
    localStorage.removeItem("agrisaarthi_active_crop");

    server.use(
      http.post(/\/api\/crops\/recommend/, () =>
        HttpResponse.json({
          success: true,
          source: "ml_model",
          recommendations: [{ crop: "rice", score: 0.94, score_percent: 94 }],
          top_three_recommendations: [
            { crop: "rice", canonical_name: "Paddy (Rice)", suitability_score: 94, suitable_seasons: ["Kharif"], active_season_match: true }
          ]
        })
      )
    );

    renderWithProviders(<CropRecommendation farm={sampleFarm} />);
    await user.click(screen.getByRole("button", { name: /Get Location-Aware Crop Recommendations/i }));

    const selectBtn = await screen.findByRole("button", { name: /Select Paddy \(Rice\)/i });
    await user.click(selectBtn);

    expect(screen.getByText(/is now your default active crop across Dashboard/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Selected Active Crop/i })).toBeInTheDocument();

    // FarmingCalendar, Fertilizer, Soil, DiseaseDetection, WhatIfSimulator, and Dashboard should all default to Paddy/Rice
    const calView = renderWithProviders(<FarmingCalendar farm={sampleFarm} />);
    expect(calView.container.querySelector("select")).toHaveValue("rice");
    calView.unmount();

    const fertView = renderWithProviders(<Fertilizer farm={sampleFarm} />);
    expect(fertView.container.querySelector("select")).toHaveValue("Rice");
    fertView.unmount();

    const soilView = renderWithProviders(<Soil farm={sampleFarm} />);
    await waitFor(() => expect(soilView.container.querySelector("form.soil-lab-form select")).toHaveValue("Rice"));
    soilView.unmount();

    const diseaseView = renderWithProviders(<DiseaseDetection farm={sampleFarm} />);
    expect(diseaseView.container.querySelector("select")).toHaveValue("Rice");
    diseaseView.unmount();

    const simView = renderWithProviders(<WhatIfSimulator farm={sampleFarm} />);
    const simCropSelects = simView.container.querySelectorAll(".what-if-scenario select");
    expect(simCropSelects[0]).toHaveValue("Rice");
    simView.unmount();

    const dashView = renderWithProviders(<Dashboard farm={sampleFarm} user={sampleUser} />);
    await waitFor(() => {
      expect(dashView.container.querySelector("select")).toHaveValue("rice");
    });
    dashView.unmount();

    localStorage.removeItem("agrisaarthi_active_crop");
  });

  it("allows arbitrary price overrides, stress-test shocks, and renders What-If break-even analytics cleanly", async () => {
    const user = userEvent.setup();
    const capturedBodies = [];
    server.use(
      http.post(/\/api\/simulate/, async ({ request }) => {
        const body = await request.json();
        capturedBodies.push(body);
        const shockFactor = 1 + (Number(body.priceShockPercent) || 0) / 100;
        const firstOpt = body.options?.[0] || {};
        const price = Math.round((Number(firstOpt.priceOverride) || 7450) * shockFactor);
        return HttpResponse.json({
          success: true,
          source: "official_dataset",
          inputs: { areaAcres: body.area || 5, irrigationMethod: body.irrigationMethod || "Drip", sowingMonth: body.sowingMonth || "June", district: body.district || "Raichur" },
          assumptions: ["Custom farmer rate applied cleanly."],
          highlights: { bestByProfit: firstOpt.crop || "Cotton", bestByLowestWater: "Chickpea", bestByLowestRisk: "Chickpea", bestByWaterProductivity: firstOpt.crop || "Cotton", bestByRiskAdjusted: firstOpt.crop || "Cotton" },
          results: [
            {
              crop: firstOpt.crop || "Cotton",
              expectedYield: { totalMeanQtl: 40, totalMinQtl: 34, totalMaxQtl: 46 },
              waterNeed: { cropEtcMm: 690, grossIrrigationMm: 767 },
              diseaseRisk: { score: 35, level: "Low", drivers: ["Drip lowers humidity"] },
              expectedPrice: { meanPerQtl: price, stdPerQtl: 0, baseMeanPerQtl: Number(firstOpt.priceOverride) || 7450, price_source: firstOpt.priceOverride ? "user_override" : "official_msp", provenanceNote: firstOpt.priceOverride ? `Farmer price override` : "Official MSP" },
              costOfCultivation: { total: 100000, confidence: "cited" },
              expectedRevenue: 40 * price,
              expectedProfit: 40 * price - 100000,
              roiPercent: +(((40 * price - 100000) / 100000) * 100).toFixed(1)
            }
          ]
        });
      })
    );

    const { container } = renderWithProviders(<WhatIfSimulator farm={sampleFarm} />);
    await waitFor(() => {
      expect(screen.getByText(/Why & How to Use What-If Farm Simulator/i)).toBeInTheDocument();
    });

    const priceInputs = screen.getAllByLabelText(/Market price override/i);
    await user.clear(priceInputs[0]);
    await user.type(priceInputs[0], "2845");
    await user.click(screen.getByRole("button", { name: /Run Simulation/i }));

    await waitFor(() => {
      expect(capturedBodies.some((b) => b.options?.[0]?.priceOverride === 2845)).toBe(true);
    });
    expect(screen.getByRole("rowheader", { name: /Break-even threshold/i })).toBeInTheDocument();
    expect(screen.getByText(/Decision Summary:/i)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /-20% Price Crash/i }));
    await waitFor(() => {
      expect(capturedBodies.some((b) => b.priceShockPercent === -20)).toBe(true);
    });

    const results = await axe(container);
    expect(results.violations).toHaveLength(0);
  });

  it("keeps Nearby Fertilizer Shops and cooperative centers visible in AgriculturalOfficers even if /api/officers/shops returns 404", async () => {
    server.use(
      http.get(/\/api\/officers\/shops/, () => HttpResponse.json({ success: false, message: "Not Found" }, { status: 404 })),
      http.get(/\/api\/officers/, () => HttpResponse.json({ success: true, source: "official_dataset", officers: [] }))
    );

    const { container } = renderWithProviders(<AgriculturalOfficers farm={{ ...sampleFarm, district: "Mysuru" }} />);
    await waitFor(() => {
      expect(screen.getByText(/Nearby Fertilizer Shops & Agro Kendras/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/TAPCMS & PACS Cooperative Fertilizer Society/i)).toBeInTheDocument();
    expect(screen.getByText(/IFFCO Bazar \/ Authorized Agro-Input Dealers/i)).toBeInTheDocument();
    expect(screen.getByText(/Safe Buying Checklist Before Purchasing Fertilizers or Insecticides/i)).toBeInTheDocument();

    const results = await axe(container);
    expect(results.violations).toHaveLength(0);
  });

  it("runs WhatIfSimulator locally when /api/simulate fails (500) and accepts any decimal area, price, cost, or shock value", async () => {
    const user = userEvent.setup();
    server.use(
      http.post(/\/api\/simulate/, () =>
        HttpResponse.json({ success: false, message: "Backend cold starting" }, { status: 500 })
      )
    );

    const { container } = renderWithProviders(<WhatIfSimulator farm={sampleFarm} />);
    await waitFor(() => {
      expect(screen.getByText(/Local DES & MSP Engine/i)).toBeInTheDocument();
    });

    const areaInput = screen.getByLabelText(/Area \(acres\)/i);
    await user.clear(areaInput);
    await user.type(areaInput, "2.275");

    const priceInputs = screen.getAllByLabelText(/Market price override/i);
    await user.clear(priceInputs[0]);
    await user.type(priceInputs[0], "3412.5");

    const costInputs = screen.getAllByLabelText(/Cost override/i);
    await user.clear(costInputs[0]);
    await user.type(costInputs[0], "18425");

    const shockInput = screen.getByLabelText(/Market Price Shock \(%\)/i);
    await user.clear(shockInput);
    await user.type(shockInput, "12.5");

    await user.click(screen.getByRole("button", { name: /Run Simulation/i }));
    await waitFor(() => {
      expect(screen.getByText(/For 2\.275 acres in Raichur/i)).toBeInTheDocument();
    });

    const results = await axe(container);
    expect(results.violations).toHaveLength(0);
  });

  it("auto-detects current season, sowing month, and syncs live mandi rates into WhatIfSimulator", async () => {
    expect(getCurrentKharifRabiSummerSeason(new Date(2026, 6, 15))).toBe("Kharif");
    expect(getCurrentKharifRabiSummerSeason(new Date(2026, 11, 8))).toBe("Rabi");
    expect(getCurrentKharifRabiSummerSeason(new Date(2026, 3, 10))).toBe("Summer");
    expect(getSeasonForMonth("December")).toBe("Rabi");

    const capturedPayloads = [];
    server.use(
      http.post(/\/api\/simulate/, async ({ request }) => {
        const body = await request.json();
        capturedPayloads.push(body);
        return HttpResponse.json({
          success: true,
          source: "live_api",
          inputs: { areaAcres: body.area || 5, irrigationMethod: "Drip", sowingMonth: body.sowingMonth, district: "Raichur" },
          highlights: { bestByProfit: "Cotton", bestByLowestWater: "Chickpea", bestByLowestRisk: "Chickpea" },
          results: [
            {
              crop: "Cotton",
              expectedYield: { totalMeanQtl: 40, totalMinQtl: 34, totalMaxQtl: 46 },
              waterNeed: { cropEtcMm: 690, grossIrrigationMm: 767 },
              diseaseRisk: { score: 35, level: "Low", drivers: ["Drip"] },
              expectedPrice: { meanPerQtl: body.liveMarketPrices?.cotton?.modalPrice || 7450, stdPerQtl: 200 },
              costOfCultivation: { total: 100000, confidence: "cited" },
              expectedRevenue: 298000,
              expectedProfit: 198000,
              roiPercent: 198
            }
          ]
        });
      })
    );

    renderWithProviders(<WhatIfSimulator farm={sampleFarm} />);
    await waitFor(() => {
      expect(screen.getByText(/Auto-synced 1 live Raichur mandi rate\(s\)/i)).toBeInTheDocument();
    });
    expect(screen.getByLabelText(/Sowing month/i)).toHaveValue(getCurrentMonthName());

    await waitFor(() => {
      expect(capturedPayloads.some((p) => p.liveMarketPrices?.cotton?.modalPrice === 7450)).toBe(true);
    });

    renderWithProviders(<CropRecommendation farm={sampleFarm} />);
    expect(screen.getByLabelText(/Season \(Auto-Detected\)/i)).toHaveValue(getCurrentKharifRabiSummerSeason());
  });

  it("persists selected active crop and module settings to the account and restores them after re-login", async () => {
    const preferenceUpdates = [];
    server.use(
      http.patch(/\/api\/auth\/preferences/, async ({ request }) => {
        const body = await request.json();
        preferenceUpdates.push(body);
        return HttpResponse.json({
          success: true,
          activeCrop: body.activeCrop || "Paddy (Rice)",
          modulePreferences: body.module ? { [body.module]: body.data } : {}
        });
      })
    );

    await persistActiveCropSelection("Paddy (Rice)", "f1");
    expect(preferenceUpdates.some((u) => u.activeCrop === "Paddy (Rice)" && u.farmId === "f1")).toBe(true);
    expect(getActiveCropName(sampleFarm)).toBe("Paddy (Rice)");

    // Sign-out clears client storage so another user cannot see stale state
    clearSessionClientPrefs();
    expect(window.localStorage.getItem("agrisaarthi_active_crop")).toBeNull();
    expect(window.localStorage.getItem("agrisaarthi_module_prefs_v1")).toBeNull();

    // Sign-in hydrates activeCrop & saved module preferences from backend user/farm payload
    hydrateUserPreferences(
      {
        id: "user_99",
        activeCrop: "Paddy (Rice)",
        modulePreferences: {
          whatIfSimulator: { area: "4.5" }
        }
      },
      sampleFarm
    );

    expect(getActiveCropName(sampleFarm)).toBe("Paddy (Rice)");
    renderWithProviders(<WhatIfSimulator farm={sampleFarm} />);
    expect(screen.getByLabelText(/Area \(acres\)/i)).toHaveValue(4.5);
  });

  it("falls back to ICAR government screening when /api/disease/analyze returns 503 and runs Symptom Diagnostic Matrix", async () => {
    const user = userEvent.setup();
    server.use(
      http.get(/\/api\/disease\/history/, () => HttpResponse.json({ success: true, history: [] })),
      http.post(/\/api\/disease\/analyze/, () =>
        HttpResponse.json(
          { success: false, message: "Disease detection is not configured." },
          { status: 503 }
        )
      ),
      http.post(/\/api\/disease\/diagnose-government/, () =>
        HttpResponse.json({
          success: true,
          mode: "heuristic",
          is_diagnosis: false,
          source: "fallback",
          warning: "Model unavailable: this is a rough colour check, not a diagnosis. Consult the nearest RSK/KVK officer.",
          crop: "Rice",
          prediction: {
            mode: "heuristic",
            is_diagnosis: false,
            prediction: null,
            confidence: null,
            confidence_percent: null,
            warning: "Model unavailable: this is a rough colour check, not a diagnosis. Consult the nearest RSK/KVK officer."
          },
          cropPathologyReference: [
            { name: "Rice Blast (Pyricularia oryzae)", type: "Fungal", symptoms: ["Spindle-shaped lesions with grey center"] }
          ],
          results: []
        })
      ),
      http.post(/\/api\/disease\/diagnose-symptoms/, () =>
        HttpResponse.json({
          success: true,
          source: "ICAR National Integrated Pest & Disease Management Protocols / CIBRC Standards",
          matches: [
            {
              name: "Rice Blast (Pyricularia oryzae)",
              scientific_name: "Magnaporthe oryzae",
              type: "Fungal",
              confidence_percent: 82,
              matched_keywords: ["spindle", "diamond"],
              symptoms: ["Spindle-shaped / diamond-shaped lesions with grey center"],
              cultural_management: "Avoid excess nitrogen fertilizer.",
              biological_control: "Pseudomonas fluorescens @ 10 g/L.",
              chemical_control: "Tricyclazole 75% WP @ 0.6 g/L.",
              official_source: "ICAR-NRRI"
            }
          ]
        })
      )
    );

    const { container } = renderWithProviders(<DiseaseDetection farm={{ ...sampleFarm, currentCrop: "Rice" }} />);
    const fileInput = container.querySelector('input[type="file"]');
    const mockFile = new File(["fake-png-bytes"], "paddy-leaf.png", { type: "image/png" });
    await user.upload(fileInput, mockFile);
    await user.click(screen.getByRole("button", { name: /Analyze Disease & Get Treatment/i }));

    await waitFor(() => {
      expect(screen.getByText(/Common ICAR Pathologies to Visually Check for Rice/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/Rice Blast \(Pyricularia oryzae\)/i)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Switch to Symptom Diagnostic Matrix/i }));
    await user.click(screen.getByRole("button", { name: /Spindle \/ diamond-shaped spots with grey center/i }));
    await user.click(screen.getByRole("button", { name: /Run Multi-Factor Symptom Diagnosis/i }));

    await waitFor(() => {
      expect(screen.getByText(/#1: Rice Blast \(Pyricularia oryzae\)/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/Tricyclazole 75% WP/i)).toBeInTheDocument();
  });
});
