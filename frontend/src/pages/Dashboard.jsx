import { useState, useMemo, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  Sprout,
  MapPin,
  TrendingUp,
  Droplets,
  Activity,
  AlertTriangle,
  CloudSun,
  CheckCircle2,
  Lightbulb,
  X
} from "lucide-react";

import {
  AreaChart,
  Area,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer
} from "recharts";

import api from "../services/api";
import StatCard from "../components/StatCard";
import SourceBadge from "../components/SourceBadge";
import { getPathForPage } from "../components/navigation";
import useWeather from "../hooks/useWeather";
import formatWeatherTime from "../utils/formatWeatherTime";
import { useLanguage } from "../utils/LanguageContext";
import districtCropYieldBenchmarks from "../data/districtCropYieldBenchmarks.json";

export default function Dashboard({ setActivePage, farm, user }) {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const goToPage = useCallback((pageName) => {
    if (typeof setActivePage === "function") {
      setActivePage(pageName);
      return;
    }
    navigate(getPathForPage(pageName));
  }, [navigate, setActivePage]);
  const farmName = farm?.farmName || "My Farm";
  const farmLocation = farm?.location || "Farm location";
  const stateName = farm?.state || "Karnataka";
  const districtName = farm?.district || "Raichur";
  const areaText = farm?.area ? `${farm.area} ${farm.areaUnit || "acres"}` : "1 acre";
  const farmAreaAcres = Math.max(0.01, Number(farm?.area) || 1);
  const soilText = farm?.soilType || "Medium Black";

  const [selectedCrop, setSelectedCrop] = useState(farm?.currentCrop || "cotton");
  const [showMoistureModal, setShowMoistureModal] = useState(false);
  const [actionsData, setActionsData] = useState({ loading: true, actions: [], source: "official_dataset" });
  const [cropCycles, setCropCycles] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [marketTickers, setMarketTickers] = useState([]);
  const [fieldMoistureRecord, setFieldMoistureRecord] = useState(() => {
    if (!farm?._id) return null;
    try {
      const stored = localStorage.getItem(`agrisaarthi_field_moisture_${farm._id}`);
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  });

  const { weather, loading: weatherLoading, error: weatherError, retry: retryWeather } = useWeather(
    farm?.location,
    farm?.state,
    farm?.latitude,
    farm?.longitude,
    farm?._id
  );
  const currentWeather = weather?.current;

  // Fetch Today's Actions, Crop Cycle Progress, Alerts, and District Market Ticker
  useEffect(() => {
    let active = true;

    api.get("/actions/next", { params: farm?._id ? { farmId: farm._id } : {} })
      .then((res) => {
        if (!active) return;
        setActionsData({
          loading: false,
          actions: Array.isArray(res.data?.actions) ? res.data.actions : [],
          source: res.data?.source || "official_dataset"
        });
      })
      .catch(() => {
        if (active) setActionsData((prev) => ({ ...prev, loading: false }));
      });

    if (farm?._id) {
      api.get(`/farms/${farm._id}/crops`)
        .then((res) => {
          if (active && Array.isArray(res.data?.cycles)) setCropCycles(res.data.cycles);
        })
        .catch(() => {});

      api.get(`/farms/${farm._id}/alerts`)
        .then((res) => {
          if (active && Array.isArray(res.data?.alerts)) setAlerts(res.data.alerts);
        })
        .catch(() => {});
    }

    api.get("/market/ticker", { params: { district: districtName } })
      .then((res) => {
        if (active && Array.isArray(res.data?.tickers)) setMarketTickers(res.data.tickers.slice(0, 4));
      })
      .catch(() => {});

    return () => { active = false; };
  }, [farm?._id, districtName]);

  const activeCycle = cropCycles.find((c) => !c.actualHarvestDate) || cropCycles[0] || null;
  const cycleProgress = useMemo(() => {
    if (!activeCycle?.sowingDate || !activeCycle?.expectedHarvestDate) return null;
    const start = new Date(activeCycle.sowingDate).getTime();
    const end = new Date(activeCycle.expectedHarvestDate).getTime();
    const now = Date.now();
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return null;
    const pct = Math.max(0, Math.min(100, Math.round(((now - start) / (end - start)) * 100)));
    const daysElapsed = Math.max(0, Math.round((now - start) / 86400000));
    const totalDays = Math.max(1, Math.round((end - start) / 86400000));
    return { pct, daysElapsed, totalDays };
  }, [activeCycle]);

  // Agro-climatic soil moisture calculation
  const soilMoisture = useMemo(() => {
    if (fieldMoistureRecord) {
      return {
        percent: fieldMoistureRecord.percent,
        status: fieldMoistureRecord.status,
        color: fieldMoistureRecord.color,
        subtitle: "Field-Verified In-Situ Observation",
        trend: "Field-Verified",
        isFieldLogged: true,
        awcMm: fieldMoistureRecord.awcMm || 180,
        recommendation: fieldMoistureRecord.recommendation
      };
    }

    const normSoil = String(soilText).toLowerCase();
    let awcMm = 180;
    if (normSoil.includes("black") || normSoil.includes("clay") || normSoil.includes("vertisol")) awcMm = 200;
    else if (normSoil.includes("red") || normSoil.includes("loam") || normSoil.includes("alluvial")) awcMm = 140;
    else if (normSoil.includes("sandy") || normSoil.includes("laterite")) awcMm = 90;

    const tempC = currentWeather?.temperatureC ?? 28;
    const humidity = currentWeather?.humidityPercent ?? 65;
    const recentRainMm = currentWeather?.rainfallMm ?? 0;
    const precipProb = weather?.daily?.[0]?.precipitationProbabilityPercent ?? 10;

    let base = 58;
    if (humidity > 75) base += 12;
    else if (humidity < 40) base -= 14;
    if (tempC > 34) base -= 10;
    else if (tempC < 24) base += 5;
    if (recentRainMm > 15) base = Math.min(92, base + 25);
    else if (recentRainMm > 5) base = Math.min(82, base + 12);
    else if (precipProb > 50) base = Math.min(75, base + 6);

    const calculatedMoisture = Math.max(22, Math.min(92, Math.round(base)));
    let status = "Optimal";
    let color = "blue";
    if (calculatedMoisture < 35) { status = "Critical Deficit"; color = "orange"; }
    else if (calculatedMoisture < 50) { status = "Depleting"; color = "orange"; }
    else if (calculatedMoisture > 80) { status = "High Moisture"; color = "green"; }

    return {
      percent: calculatedMoisture,
      status,
      color,
      subtitle: t("agroClimaticWaterBalance"),
      trend: t("waterBalanceModel"),
      isFieldLogged: false,
      awcMm
    };
  }, [soilText, currentWeather, weather, fieldMoistureRecord, t]);

  // Expected Yield Benchmark (DES Karnataka)
  const yieldBenchmark = useMemo(() => {
    const districtsData = districtCropYieldBenchmarks.districts || {};
    const matchedDistKey = Object.keys(districtsData).find(
      (d) => d.toLowerCase() === districtName.toLowerCase()
    ) || "Raichur";
    const distCrops = districtsData[matchedDistKey] || districtsData["Raichur"] || {};
    const availableCrops = Object.keys(distCrops).map((key) => ({
      key,
      name: distCrops[key].name || key.charAt(0).toUpperCase() + key.slice(1)
    }));

    const cleanCrop = String(selectedCrop || "cotton").toLowerCase();
    const matchedCropKey = Object.keys(distCrops).find(
      (c) => c.toLowerCase() === cleanCrop || cleanCrop.includes(c) || c.includes(cleanCrop)
    ) || availableCrops[0]?.key || "cotton";

    const cropRecord = distCrops[matchedCropKey] || {
      name: "Cotton",
      avg_yield_quintals_acre: 7.89,
      avg_yield_tonnes_acre: 0.789,
      pop_potential_quintals_acre: 15.0,
      pop_potential_tonnes_acre: 1.5,
      trend_series: []
    };

    return {
      district: matchedDistKey,
      cropKey: matchedCropKey,
      name: cropRecord.name,
      avgYieldQtlAcre: cropRecord.avg_yield_quintals_acre,
      popPotentialQtlAcre: cropRecord.pop_potential_quintals_acre,
      totalExpectedQtl: +(cropRecord.avg_yield_quintals_acre * farmAreaAcres).toFixed(1),
      totalExpectedTonnes: +(cropRecord.avg_yield_tonnes_acre * farmAreaAcres).toFixed(2),
      trendSeries: cropRecord.trend_series || [],
      availableCrops
    };
  }, [districtName, selectedCrop, farmAreaAcres]);

  const handleSaveFieldMoisture = (percent, statusLabel, recText) => {
    const record = {
      percent,
      status: statusLabel,
      color: percent < 35 ? "orange" : percent > 80 ? "green" : "blue",
      awcMm: soilMoisture.awcMm,
      recommendation: recText,
      timestamp: new Date().toLocaleDateString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })
    };
    if (farm?._id) {
      localStorage.setItem(`agrisaarthi_field_moisture_${farm._id}`, JSON.stringify(record));
    }
    setFieldMoistureRecord(record);
    setShowMoistureModal(false);
  };

  const handleResetToModel = () => {
    if (farm?._id) localStorage.removeItem(`agrisaarthi_field_moisture_${farm._id}`);
    setFieldMoistureRecord(null);
    setShowMoistureModal(false);
  };

  return (
    <div className="dashboard" style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
      <section className="welcome-section">
        <div>
          <span className="welcome-label">{t("farmOverview")}</span>
          <h1>{t("goodDay")}, {user?.name?.split(" ")[0] || "Farmer"}!</h1>
          <p>{t("happeningToday")} {farmName} {t("today")}</p>
        </div>

        <div className="location-pill">
          <MapPin size={16} />
          {farmLocation}, {stateName}
        </div>
      </section>

      {/* 1. TODAY'S ACTIONS (Decision Centre Priority #1) */}
      <section className="panel" aria-label="Today's Actions" style={{ borderLeft: "4px solid #16a34a" }}>
        <div className="panel-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px", marginBottom: "12px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
            <Lightbulb size={20} color="#16a34a" aria-hidden="true" />
            <h2 style={{ margin: 0, fontSize: "18px", color: "#14532d" }}>{t("todaysActions")}</h2>
            <SourceBadge source={actionsData.source} />
          </div>
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            <button type="button" className="secondary-button" onClick={() => goToPage("What-If Simulation")}>
              {t("runSimulator")}
            </button>
            <button type="button" className="text-button" onClick={() => goToPage("Next Best Action")}>
              {t("viewRecommendations")}
            </button>
          </div>
        </div>

        {actionsData.loading ? (
          <div className="status-pill" role="status" aria-live="polite">{t("computingActions")}</div>
        ) : actionsData.actions.length > 0 ? (
          <div style={{ display: "grid", gap: "10px" }}>
            {actionsData.actions.slice(0, 5).map((action) => (
              <article
                key={action.id}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "flex-start",
                  gap: "12px",
                  padding: "10px 14px",
                  borderRadius: "10px",
                  background: "#f8fafc",
                  border: "1px solid #e2e8f0",
                  flexWrap: "wrap"
                }}
              >
                <div style={{ flex: "1 1 280px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                    <span
                      style={{
                        fontSize: "11px",
                        fontWeight: 700,
                        textTransform: "uppercase",
                        padding: "2px 8px",
                        borderRadius: "999px",
                        background: action.priority === "high" ? "#fee2e2" : action.priority === "medium" ? "#fef3c7" : "#e0f2fe",
                        color: action.priority === "high" ? "#991b1b" : action.priority === "medium" ? "#92400e" : "#075985"
                      }}
                    >
                      {action.priority}
                    </span>
                    <strong style={{ color: "#0f172a", fontSize: "14px" }}>{action.title}</strong>
                  </div>
                  <p style={{ margin: "4px 0 0", fontSize: "13px", color: "#475569" }}>
                    <strong>Why:</strong> {action.reason}
                  </p>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  <span style={{ fontSize: "11px", color: "#64748b", fontWeight: 600 }}>{action.dueBy}</span>
                  <SourceBadge source={action.source || "official_dataset"} />
                </div>
              </article>
            ))}
          </div>
        ) : (
          <p style={{ fontSize: "13px", color: "#64748b", margin: 0 }}>
            No urgent actions right now. Update your farm location and crop cycle for tailored daily actions.
          </p>
        )}
      </section>

      {/* 2. WEATHER & FARM METRICS STRIP */}
      <section className="stats-grid" aria-label="Weather and soil overview strip">
        <StatCard
          title={t("weatherOverview")}
          value={
            weatherLoading && !currentWeather
              ? "Loading..."
              : currentWeather
                ? `${Math.round(currentWeather.temperatureC)}°C · ${currentWeather.humidityPercent ?? "—"}% RH`
                : "Unavailable"
          }
          subtitle={currentWeather ? `${currentWeather.condition?.description || "Clear"} · ${weather?.daily?.[0]?.precipitationProbabilityPercent ?? 0}% rain chance` : (weatherError || "Check farm location")}
          icon={CloudSun}
          color="green"
          trend={weather?.cacheHit ? "Cached" : "Live API"}
          onClick={() => (weatherError ? retryWeather() : goToPage("Weather Intelligence"))}
        />
        <StatCard
          title={t("soilMoisture")}
          value={`${soilMoisture.status} (${soilMoisture.percent}%)`}
          subtitle={soilMoisture.subtitle}
          icon={Droplets}
          color={soilMoisture.color}
          trend={soilMoisture.trend}
          onClick={() => setShowMoistureModal(true)}
        />
        <StatCard
          title={t("totalFarmArea")}
          value={areaText}
          subtitle={`${soilText} · ${districtName}`}
          icon={MapPin}
          color="blue"
          trend="Sujala-3 LRI"
        />
        <StatCard
          title={t("expectedYield")}
          value={`${yieldBenchmark.totalExpectedQtl} Qtl`}
          subtitle={`${yieldBenchmark.name} benchmark (${areaText})`}
          icon={TrendingUp}
          color="orange"
          trend="DES Data"
        />
      </section>

      {/* 3. CROP-CYCLE PROGRESS & YIELD BENCHMARK */}
      <section className="dashboard-main-grid">
        <div className="panel yield-panel">
          <div className="panel-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "10px" }}>
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                <h3 style={{ margin: 0 }}>{t("farmPerformance")}</h3>
                <SourceBadge source="official_dataset" label="DES Karnataka" />
              </div>
              <p style={{ margin: "4px 0 0", color: "#607264", fontSize: "13px" }}>
                {t("seasonalYieldTrend")} ({yieldBenchmark.name} in {districtName})
              </p>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <label htmlFor="dashboard-crop-select" style={{ fontSize: "12px", color: "#607264", fontWeight: 500 }}>Crop:</label>
              <select
                id="dashboard-crop-select"
                value={yieldBenchmark.cropKey}
                onChange={(e) => setSelectedCrop(e.target.value)}
                style={{ padding: "6px 12px", borderRadius: "8px", border: "1px solid #c8d7cb", background: "#ffffff", fontSize: "13px", fontWeight: 600 }}
              >
                {yieldBenchmark.availableCrops.map((c) => (
                  <option key={c.key} value={c.key}>{c.name}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="chart-container" style={{ marginTop: "14px" }}>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={yieldBenchmark.trendSeries} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="districtYieldGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#26945d" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="#26945d" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e9eee9" />
                <XAxis dataKey="year" axisLine={false} tickLine={false} tick={{ fill: "#6a7d6e", fontSize: 12 }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: "#6a7d6e", fontSize: 12 }} unit=" Qtl" />
                <Tooltip />
                <Area type="monotone" dataKey="districtYieldQtlAcre" stroke="#26945d" strokeWidth={3} fill="url(#districtYieldGrad)" />
                <Line type="monotone" dataKey="popPotentialQtlAcre" stroke="#d97706" strokeWidth={2} strokeDasharray="5 5" dot={{ r: 3 }} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Crop-Cycle Progress Card */}
        <div className="panel" style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", gap: "12px" }}>
          <div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px" }}>
              <h3 style={{ margin: 0, display: "flex", alignItems: "center", gap: "8px" }}>
                <Sprout size={18} color="#16a34a" /> Crop-Cycle Progress
              </h3>
              <SourceBadge source="official_dataset" label="Farm Cycle" />
            </div>

            {activeCycle && cycleProgress ? (
              <div style={{ marginTop: "14px" }}>
                <strong style={{ fontSize: "17px", color: "#0f172a" }}>{activeCycle.cropName}</strong>
                <p style={{ margin: "4px 0 10px", fontSize: "13px", color: "#475569" }}>
                  Stage: <strong>{activeCycle.currentStage || activeCycle.growthStage || "Active"}</strong> · Day {cycleProgress.daysElapsed} of {cycleProgress.totalDays}
                </p>
                <div style={{ height: "12px", borderRadius: "999px", background: "#e2e8f0", overflow: "hidden" }}>
                  <div style={{ width: `${cycleProgress.pct}%`, height: "100%", background: "#16a34a" }} />
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "12px", color: "#64748b", marginTop: "6px" }}>
                  <span>Sown: {new Date(activeCycle.sowingDate).toLocaleDateString()}</span>
                  <span>{cycleProgress.pct}% elapsed</span>
                  <span>Harvest: {new Date(activeCycle.expectedHarvestDate).toLocaleDateString()}</span>
                </div>
              </div>
            ) : (
              <div style={{ marginTop: "16px", padding: "14px", background: "#f8fafc", borderRadius: "10px", border: "1px dashed #cbd5e1" }}>
                <p style={{ margin: 0, fontSize: "13px", color: "#475569" }}>
                  No active crop cycle registered yet. Add your crop sowing &amp; expected harvest dates in Digital Twin to track phenological stages.
                </p>
                <button type="button" className="secondary-button" style={{ marginTop: "10px" }} onClick={() => goToPage("Farm Digital Twin")}>
                  Open Farm Digital Twin
                </button>
              </div>
            )}
          </div>

          <div className="weather-note">
            <Activity size={16} />
            <span>{weather?.fetchedAt ? `Weather updated ${formatWeatherTime(weather.fetchedAt, weather.location?.timezoneOffsetSeconds, { hour: "2-digit", minute: "2-digit" })}` : "Weather feed synced on load"}</span>
          </div>
        </div>
      </section>

      {/* 4. ALERTS SECTION */}
      <section className="panel" aria-label="Farm Alerts">
        <div className="panel-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <AlertTriangle size={18} color="#d97706" aria-hidden="true" />
            <h3 style={{ margin: 0 }}>{t("activeFarmAlerts")}</h3>
          </div>
          <SourceBadge source="live_api" label="Weather & Crop Watch" />
        </div>
        {alerts.length > 0 ? (
          <div style={{ display: "grid", gap: "8px" }} aria-live="polite">
            {alerts.slice(0, 3).map((al, i) => (
              <div key={al._id || i} style={{ padding: "10px 12px", borderRadius: "8px", background: "#fffbeb", border: "1px solid #fde68a", fontSize: "13px" }}>
                <strong>{al.title}</strong> — {al.message}
              </div>
            ))}
          </div>
        ) : (
          <p style={{ margin: 0, fontSize: "13px", color: "#475569" }}>
            No urgent alerts reported for {farmName}. Monitoring live weather and soil water balance.
          </p>
        )}
      </section>

      {/* 5. MARKET TICKER STRIP */}
      <section className="panel" aria-label="Market Ticker">
        <div className="panel-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px", marginBottom: "12px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
            <TrendingUp size={18} color="#16a34a" aria-hidden="true" />
            <h3 style={{ margin: 0 }}>{t("liveApmcMarket")} ({districtName})</h3>
            <SourceBadge source="synthetic_model" label="Modelled APMC Ticker" />
          </div>
          <button type="button" className="text-button" onClick={() => goToPage("Market Intelligence")}>
            {t("openMarketIntelligence")}
          </button>
        </div>

        {marketTickers.length > 0 ? (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: "10px" }}>
            {marketTickers.map((item) => (
              <div key={item.id} style={{ padding: "10px 12px", borderRadius: "8px", border: "1px solid #e2e8f0", background: "#ffffff" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <strong style={{ fontSize: "13px", color: "#0f172a" }}>{item.commodity}</strong>
                  <span style={{ fontSize: "11px", fontWeight: 700, color: item.isAboveMsp ? "#166534" : "#991b1b" }}>
                    {item.isAboveMsp ? `+₹${item.priceVsMspDiff}` : `-₹${Math.abs(item.priceVsMspDiff)}`} MSP
                  </span>
                </div>
                <div style={{ fontSize: "16px", fontWeight: 800, color: "#0f172a", marginTop: "4px" }}>
                  ₹{Number(item.modalPrice).toLocaleString("en-IN")} <span style={{ fontSize: "11px", fontWeight: 500, color: "#64748b" }}>/ Q</span>
                </div>
                <div style={{ fontSize: "11px", color: "#64748b", marginTop: "2px" }}>
                  {item.market} · {item.arrivalDate}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p style={{ margin: 0, fontSize: "13px", color: "#64748b" }}>Loading market ticker...</p>
        )}
      </section>

      {/* In-Field Soil Moisture Assessment & Logger Modal */}
      {showMoistureModal && (
        <div
          style={{ position: "fixed", inset: 0, backgroundColor: "rgba(0, 0, 0, 0.5)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000, padding: "16px" }}
          onClick={() => setShowMoistureModal(false)}
        >
          <div
            style={{ backgroundColor: "#ffffff", borderRadius: "16px", padding: "24px", maxWidth: "520px", width: "100%" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "16px" }}>
              <div>
                <h3 style={{ margin: 0, fontSize: "20px", color: "#19281e", display: "flex", alignItems: "center", gap: "8px" }}>
                  <Droplets size={22} color="#26945d" />
                  In-Field Soil Moisture Assessment
                </h3>
                <p style={{ margin: "4px 0 0", color: "#6a7d6e", fontSize: "13px" }}>
                  ICAR &amp; USDA Feel and Appearance Soil Moisture Guide
                </p>
              </div>
              <button type="button" onClick={() => setShowMoistureModal(false)} aria-label="Close moisture modal" style={{ background: "none", border: "none", cursor: "pointer", color: "#8a9e8e", padding: "4px" }}>
                <X size={20} />
              </button>
            </div>

            <div style={{ backgroundColor: "#f4f8f4", padding: "14px", borderRadius: "10px", fontSize: "13px", color: "#284430", marginBottom: "16px", lineHeight: "1.5" }}>
              <strong>Scientific Water Balance:</strong> Current estimate of <strong>{soilMoisture.percent}%</strong> uses Sujala-3 LRI available water capacity ({soilMoisture.awcMm} mm/m) and live weather. No IoT sensor probe is assumed.
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "10px", marginBottom: "16px" }}>
              <button type="button" onClick={() => handleSaveFieldMoisture(30, "Dry / Deficit", "Observed dry crumbly soil. Irrigation advised.")} className="secondary-button">
                Dry (&lt;35%)
              </button>
              <button type="button" onClick={() => handleSaveFieldMoisture(65, "Optimal", "Observed pliable moist ball. No irrigation needed.")} className="secondary-button">
                Optimal (65%)
              </button>
              <button type="button" onClick={() => handleSaveFieldMoisture(85, "Wet / Saturated", "Observed wet sticky ribbon. Delay irrigation.")} className="secondary-button">
                Wet (&gt;80%)
              </button>
            </div>

            {soilMoisture.isFieldLogged && (
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderTop: "1px solid #e2ebe3", paddingTop: "12px" }}>
                <span style={{ fontSize: "12px", color: "#2e7d32", display: "flex", alignItems: "center", gap: "6px" }}>
                  <CheckCircle2 size={16} /> Displaying verified field observation
                </span>
                <button type="button" onClick={handleResetToModel} className="text-button">Reset to Model</button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
