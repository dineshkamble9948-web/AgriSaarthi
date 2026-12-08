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
  Circle,
  CalendarDays,
  PlayCircle,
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
import {
  enrichProcessTasks,
  getFallbackStepsForCrop,
  MAJOR_PROCESS_CROPS
} from "../utils/cropProcessFallback";
import {
  ACTIVE_CROP_EVENT,
  getActiveCropName,
  hasExplicitActiveCrop,
  matchCropProcessId
} from "../utils/activeCrop";

export default function Dashboard({ setActivePage, farm, user }) {
  const { t, tx } = useLanguage();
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

  const [selectedCrop, setSelectedCrop] = useState(() => (
    matchCropProcessId(getActiveCropName(farm), "cotton")
  ));

  useEffect(() => {
    const syncCrop = () => {
      const activeName = getActiveCropName(farm);
      if (activeName) {
        setSelectedCrop(matchCropProcessId(activeName, "cotton"));
      }
    };
    window.addEventListener(ACTIVE_CROP_EVENT, syncCrop);
    return () => window.removeEventListener(ACTIVE_CROP_EVENT, syncCrop);
  }, [farm]);
  const [showMoistureModal, setShowMoistureModal] = useState(false);
  const [actionsData, setActionsData] = useState({ loading: true, actions: [], source: "official_dataset" });
  const [cropCycles, setCropCycles] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [marketTickers, setMarketTickers] = useState([]);
  const [processData, setProcessData] = useState({ loading: true, tasks: [], majorCrops: [] });
  const [spotlightIdx, setSpotlightIdx] = useState(0);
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

  useEffect(() => {
    let active = true;
    const explicitCrop = hasExplicitActiveCrop(farm);
    const targetCrop = explicitCrop ? (selectedCrop || "rice") : (activeCycle?.cropName || selectedCrop || "cotton");
    const sowingDate = activeCycle?.sowingDate ? String(activeCycle.sowingDate).split("T")[0] : "";

    api.get("/calendar", { params: { crop: targetCrop, ...(sowingDate ? { sowingDate } : {}) } })
      .then((res) => {
        if (!active) return;
        const rawTasks = Array.isArray(res.data?.tasks) ? res.data.tasks : [];
        const tasks = enrichProcessTasks(rawTasks, targetCrop, sowingDate);
        const majorCrops = Array.isArray(res.data?.majorCrops) && res.data.majorCrops.length > 0
          ? res.data.majorCrops
          : MAJOR_PROCESS_CROPS;
        const firstPending = tasks.findIndex((t) => t.isCurrentStage && !t.isCompleted);
        const anyPending = tasks.findIndex((t) => !t.isCompleted);
        setProcessData({ loading: false, tasks, majorCrops });
        setSpotlightIdx(firstPending >= 0 ? firstPending : anyPending >= 0 ? anyPending : 0);
      })
      .catch(() => {
        if (active) {
          const fallbackTasks = getFallbackStepsForCrop(targetCrop, sowingDate);
          setProcessData({ loading: false, tasks: fallbackTasks, majorCrops: MAJOR_PROCESS_CROPS });
          setSpotlightIdx(0);
        }
      });

    return () => { active = false; };
  }, [activeCycle?.cropName, activeCycle?.sowingDate, selectedCrop]);

  const handleToggleDashboardStep = async (taskId, currentStatus) => {
    const nextStatus = !currentStatus;
    setProcessData((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => (t.taskId === taskId ? { ...t, isCompleted: nextStatus } : t))
    }));
    try {
      await api.post("/calendar/toggle", { taskId, isCompleted: nextStatus });
    } catch {
      setProcessData((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) => (t.taskId === taskId ? { ...t, isCompleted: currentStatus } : t))
      }));
    }
  };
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

      {/* 2. DAILY CROP FARMING PROCESS & STAGE TRACKER */}
      {(() => {
        const tasks = processData.tasks;
        const completedSteps = tasks.filter((t) => t.isCompleted).length;
        const progressPct = tasks.length > 0 ? Math.round((completedSteps / tasks.length) * 100) : 0;
        const safeIdx = tasks.length > 0 ? Math.min(Math.max(spotlightIdx, 0), tasks.length - 1) : 0;
        const currentStep = tasks[safeIdx] || null;
        return (
          <section className="panel" aria-label="Daily Crop Farming Process" style={{ borderLeft: "4px solid #047857" }}>
            <div className="panel-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px", marginBottom: "12px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                <CalendarDays size={20} color="#047857" aria-hidden="true" />
                <h2 style={{ margin: 0, fontSize: "18px", color: "#064e3b" }}>{tx("Daily Crop Farming Process & Progress", "ದೈನಂದಿನ ಬೆಳೆ ಕೃಷಿ ಪ್ರಕ್ರಿಯೆ ಮತ್ತು ಪ್ರಗತಿ", "दैनिक फसल खेती प्रक्रिया और प्रगति")}</h2>
                <SourceBadge source="official_dataset" label="UAS / ICAR" />
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                <select
                  aria-label="Select major crop for farming process"
                  value={selectedCrop || currentStep?.cropKey || "cotton"}
                  onChange={(e) => setSelectedCrop(e.target.value)}
                  style={{ padding: "5px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", background: "#ffffff", fontSize: "13px", fontWeight: 600 }}
                >
                  {(processData.majorCrops.length > 0
                    ? processData.majorCrops
                    : [
                        { id: "cotton", name: "Cotton" },
                        { id: "rice", name: "Paddy (Rice)" },
                        { id: "maize", name: "Maize (Corn)" },
                        { id: "chickpea", name: "Chickpea" },
                        { id: "groundnut", name: "Groundnut" },
                        { id: "pigeonpea", name: "Tur (Pigeonpea)" },
                        { id: "ragi", name: "Ragi" },
                        { id: "sugarcane", name: "Sugarcane" }
                      ]
                  ).map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
                <button type="button" className="secondary-button" onClick={() => goToPage("Farming Calendar")}>
                  {tx("Open Full Process Guide →", "ಸಂಪೂರ್ಣ ಕೃಷಿ ಮಾರ್ಗದರ್ಶಿ →", "पूर्ण खेती गाइड खोलें →")}
                </button>
              </div>
            </div>

            {processData.loading ? (
              <div className="status-pill">Loading farming steps...</div>
            ) : currentStep ? (
              <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                {/* Overall Progress Strip */}
                <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                  <div style={{ flex: "1 1 220px", height: "10px", background: "#e2e8f0", borderRadius: "999px", overflow: "hidden" }}>
                    <div style={{ width: `${progressPct}%`, height: "100%", background: "#16a34a", transition: "width 0.3s ease" }} />
                  </div>
                  <span style={{ fontSize: "13px", fontWeight: 700, color: "#15803d" }}>
                    {completedSteps} {tx("of", "ರಲ್ಲಿ", "में से")} {tasks.length} {tx("steps done", "ಹಂತಗಳು ಪೂರ್ಣ", "चरण पूर्ण")} ({progressPct}%)
                  </span>
                </div>

                {/* Current Active Step Card */}
                <div style={{ background: currentStep.isCompleted ? "#f0fdf4" : "#f8fafc", border: "1px solid #cbd5e1", borderRadius: "10px", padding: "12px 14px" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "10px", flexWrap: "wrap" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                      <button
                        type="button"
                        onClick={() => handleToggleDashboardStep(currentStep.taskId, currentStep.isCompleted)}
                        style={{ background: "none", border: "none", padding: 0, cursor: "pointer", display: "inline-flex" }}
                        aria-label={currentStep.isCompleted ? `Mark ${currentStep.stage} pending` : `Mark ${currentStep.stage} completed`}
                      >
                        {currentStep.isCompleted
                          ? <CheckCircle2 size={22} color="#16a34a" />
                          : <Circle size={22} color="#64748b" />}
                      </button>
                      <div>
                        <span style={{ fontSize: "11px", fontWeight: 700, color: "#047857", textTransform: "uppercase" }}>
                          {tx("Step", "ಹಂತ", "चरण")} {safeIdx + 1} {tx("of", "ರಲ್ಲಿ", "में से")} {tasks.length} · {currentStep.dayRange || `Day ${currentStep.dayOffset}`}
                        </span>
                        <h3 style={{ margin: "2px 0 0", fontSize: "15px", color: "#0f172a" }}>{currentStep.stage}</h3>
                      </div>
                    </div>
                    <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                      <button
                        type="button"
                        className="secondary-button"
                        disabled={safeIdx <= 0}
                        onClick={() => setSpotlightIdx((idx) => Math.max(0, idx - 1))}
                        style={{ padding: "4px 10px", fontSize: "12px" }}
                      >
                        ← {tx("Prev", "ಹಿಂದೆ", "पिछला")}
                      </button>
                      <button
                        type="button"
                        className="secondary-button"
                        disabled={safeIdx >= tasks.length - 1}
                        onClick={() => setSpotlightIdx((idx) => Math.min(tasks.length - 1, idx + 1))}
                        style={{ padding: "4px 10px", fontSize: "12px" }}
                      >
                        {tx("Next", "ಮುಂದೆ", "अगला")} →
                      </button>
                    </div>
                  </div>

                  <p style={{ margin: "8px 0", fontSize: "13px", color: "#334155" }}>{currentStep.activity}</p>

                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))", gap: "8px", marginBottom: "10px" }}>
                    {currentStep.howToDoIt?.[0] && (
                      <div style={{ background: "#ffffff", border: "1px solid #cbd5e1", borderRadius: "8px", padding: "8px 10px", fontSize: "12px", color: "#1e293b" }}>
                        <strong style={{ color: "#166534" }}>{tx("How to do it:", "ಮಾಡುವ ವಿಧಾನ:", "कैसे करें:")} </strong>
                        {currentStep.howToDoIt[0]}
                      </div>
                    )}
                    {currentStep.commonMistakes?.[0] && (
                      <div style={{ background: "#fffbeb", border: "1px solid #fde68a", borderRadius: "8px", padding: "8px 10px", fontSize: "12px", color: "#78350f" }}>
                        <strong style={{ color: "#b45309" }}>{tx("Avoid this mistake:", "ಈ ತಪ್ಪು ಮಾಡಬೇಡಿ:", "इस गलती से बचें:")} </strong>
                        {currentStep.commonMistakes[0]}
                      </div>
                    )}
                  </div>

                  {currentStep.youtubeVideo?.url && (
                    <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                      <a
                        href={currentStep.youtubeVideo.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "5px",
                          padding: "5px 10px",
                          borderRadius: "6px",
                          background: "#dc2626",
                          color: "#ffffff",
                          fontSize: "12px",
                          fontWeight: 600,
                          textDecoration: "none"
                        }}
                      >
                        <PlayCircle size={14} /> {tx("Watch Step Video (YouTube)", "ಹಂತದ ವೀಡಿಯೊ ನೋಡಿ (YouTube)", "चरण वीडियो देखें (YouTube)")}
                      </a>
                      {currentStep.youtubeVideo.kannadaUrl && (
                        <a
                          href={currentStep.youtubeVideo.kannadaUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "5px",
                            padding: "5px 10px",
                            borderRadius: "6px",
                            background: "#ffffff",
                            border: "1px solid #fca5a5",
                            color: "#b91c1c",
                            fontSize: "12px",
                            fontWeight: 600,
                            textDecoration: "none"
                          }}
                        >
                          <PlayCircle size={14} /> ಕನ್ನಡ ವೀಡಿಯೊ ನೋಡಿ
                        </a>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <p style={{ fontSize: "13px", color: "#64748b", margin: 0 }}>
                Open the Crop Farming Process module to follow step-by-step crop tasks and videos.
              </p>
            )}
          </section>
        );
      })()}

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
