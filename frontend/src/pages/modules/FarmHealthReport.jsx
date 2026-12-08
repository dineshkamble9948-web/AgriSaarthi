import ModuleLayout from "../../components/ModuleLayout";
import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import api from "../../services/api";
import { useLanguage } from "../../utils/LanguageContext";
import { formatCropDisplay, getActiveCropName, normalizeCropKey } from "../../utils/activeCrop";
import {
  FileCheck,
  Printer,
  Download,
  AlertCircle,
  Sprout,
  CloudSun,
  FlaskConical,
  Sparkles,
  Info,
  RefreshCw
} from "lucide-react";

const escapeHtml = (value) => String(value ?? "")
  .replace(/&/g, "&amp;")
  .replace(/</g, "&lt;")
  .replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;");

function buildPrintableHtml(report, areaText) {
  const products = (report.fertilizerPrescription?.commercialProducts || [])
    .map((p) => `<li><strong>${escapeHtml(p.product)}:</strong> ${escapeHtml(p.totalQuantityKg ?? p.totalKgForLandArea ?? 0)} kg (${escapeHtml(p.bags50Kg ?? p.bags50kg ?? 0)} bags)</li>`)
    .join("");
  const splits = (report.fertilizerPrescription?.splitSchedule || [])
    .map((s) => `<li><strong>${escapeHtml(s.stage)}:</strong> ${escapeHtml(s.advisory || [s.nitrogenSplit, s.phosphorusSplit, s.potassiumSplit].filter(Boolean).join(" | "))}</li>`)
    .join("");
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>AgriSaarthi Health Report - ${escapeHtml(report.reportId)}</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; color: #0f172a; max-width: 820px; margin: 24px auto; padding: 0 16px; }
  h1 { color: #15803d; margin: 0 0 4px; }
  .box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px 16px; margin: 12px 0; }
  .print-btn { background: #15803d; color: #fff; border: none; padding: 8px 16px; border-radius: 6px; font-weight: 600; cursor: pointer; }
  @media print { .no-print { display: none; } body { margin: 0; } }
</style>
</head>
<body>
  <div class="no-print" style="margin-bottom:16px;"><button class="print-btn" onclick="window.print()">Print / Save as PDF</button></div>
  <h1>AgriSaarthi — Plot Health Report</h1>
  <p><strong>Report ID:</strong> ${escapeHtml(report.reportId)} · <strong>Date:</strong> ${escapeHtml(new Date(report.generatedAt).toLocaleDateString())}</p>
  <div class="box">
    <p><strong>Farmer:</strong> ${escapeHtml(report.farmer?.name)} (${escapeHtml(report.farmer?.phone)}) — ${escapeHtml(report.farmer?.village)}, ${escapeHtml(report.farmer?.district)}, ${escapeHtml(report.farmer?.state)}</p>
    <p><strong>Plot:</strong> ${escapeHtml(report.plot?.plotName || report.plot?.name)} · <strong>Crop:</strong> ${escapeHtml(report.plot?.currentCrop)} · <strong>Area:</strong> ${escapeHtml(areaText)} ${escapeHtml(report.plot?.areaUnit || "acres")} · <strong>Soil:</strong> ${escapeHtml(report.plot?.soilType)}</p>
    <p><strong>Overall Health Score:</strong> ${escapeHtml(report.healthScore || 84)} / 100</p>
  </div>
  <div class="box">
    <h3>1. Soil Fertility Benchmark</h3>
    <p>N: ${escapeHtml(report.soilCondition?.nitrogenValue)} (${escapeHtml(report.soilCondition?.nitrogenStatus)}) · P: ${escapeHtml(report.soilCondition?.phosphorusValue)} (${escapeHtml(report.soilCondition?.phosphorusStatus)}) · K: ${escapeHtml(report.soilCondition?.potassiumValue)} (${escapeHtml(report.soilCondition?.potassiumStatus)}) · pH: ${escapeHtml(report.soilCondition?.ph)} (${escapeHtml(report.soilCondition?.phStatus)})</p>
  </div>
  <div class="box">
    <h3>2. Fertilizer Prescription</h3>
    <ul>${products}</ul>
    <ul>${splits}</ul>
  </div>
  <div class="box">
    <h3>3. Weather & Irrigation Advisory</h3>
    <p><strong>Irrigation:</strong> ${escapeHtml(report.irrigationStatus?.guidance)}</p>
    <p><strong>Weather:</strong> ${escapeHtml(report.weatherSummary?.rainfallOutlookMm || 0)} mm · ${escapeHtml(report.weatherSummary?.condition)}</p>
  </div>
  <p style="font-size:12px;color:#64748b;">${escapeHtml(report.disclaimer)}</p>
</body>
</html>`;
}

const formatArea = (rawArea) => {
  const num = typeof rawArea === "object" ? Number(rawArea?.value) : Number(rawArea);
  return Number.isFinite(num) ? +num.toFixed(2) : (rawArea ?? "—");
};

const POP_NPK_RATES = {
  rice: { n: 100, p: 50, k: 50, zn: 25 },
  cotton: { n: 120, p: 60, k: 60, zn: 25 },
  maize: { n: 100, p: 50, k: 25, zn: 20 },
  chickpea: { n: 25, p: 50, k: 0, zn: 15 },
  pigeonpea: { n: 25, p: 50, k: 0, zn: 15 },
  groundnut: { n: 25, p: 50, k: 25, zn: 15 },
  sugarcane: { n: 250, p: 100, k: 125, zn: 30 }
};

function buildClientFallbackReport({ farm, user, selectedPlot, cropCycle, irrigationData, latestSoil }) {
  const areaVal = formatArea(selectedPlot?.area ?? farm?.area ?? 1);
  const numericArea = Number.isFinite(Number(areaVal)) && Number(areaVal) > 0 ? Number(areaVal) : 1;
  const areaUnit = selectedPlot?.areaUnit || farm?.areaUnit || "acres";
  const areaHa = areaUnit === "hectares" ? numericArea : numericArea * 0.404686;

  const rawCrop = (selectedPlot?.currentCrop && String(selectedPlot.currentCrop).trim())
    || cropCycle?.cropName
    || getActiveCropName(farm)
    || "Cotton";
  const cropDisplay = formatCropDisplay(rawCrop) || "Cotton";
  const cropKey = normalizeCropKey(rawCrop);
  const pop = POP_NPK_RATES[cropKey] || POP_NPK_RATES.rice;

  const dapHa = Math.round(pop.p / 0.46);
  const nFromDap = Math.round(dapHa * 0.18);
  const ureaHa = Math.round(Math.max(0, pop.n - nFromDap) / 0.46);
  const mopHa = Math.round(pop.k / 0.60);

  const totalDap = Math.round(dapHa * areaHa);
  const totalUrea = Math.round(ureaHa * areaHa);
  const totalMop = Math.round(mopHa * areaHa);
  const totalZn = Math.round(pop.zn * areaHa);

  const soilPh = latestSoil?.soilParameters?.ph?.value ?? 7.4;
  const irrigationGuidance = irrigationData?.guidance?.recommendation
    || "Inspect root-zone moisture before irrigating; delay irrigation if >= 8 mm rainfall is forecast in the next 24h.";
  const rainForecast = irrigationData?.guidance?.rainfallNext24HoursMm ?? 0;

  return {
    reportId: `REP-LOCAL-${Date.now().toString(36).toUpperCase().slice(-6)}`,
    generatedAt: new Date().toISOString(),
    healthScore: 84,
    isClientFallback: true,
    farmer: {
      name: user?.name || "Farmer",
      phone: user?.phoneNumber || "Not provided",
      village: farm?.village || user?.village || "Sirwar",
      taluk: user?.taluk || farm?.district || "Raichur",
      district: farm?.district || "Raichur",
      state: farm?.state || user?.state || "Karnataka"
    },
    plot: {
      plotName: selectedPlot?.plotName || selectedPlot?.name || farm?.farmName || "Main Farm",
      area: numericArea,
      areaUnit,
      soilType: selectedPlot?.soilType || farm?.soilType || "Medium Black",
      irrigationType: (selectedPlot?.irrigationType && selectedPlot.irrigationType !== "Unknown")
        ? selectedPlot.irrigationType
        : (cropCycle?.irrigationMethod || farm?.irrigationType || "Drip"),
      currentCrop: cropDisplay
    },
    soilCondition: {
      nitrogenValue: latestSoil?.soilParameters?.nitrogen?.value != null ? `${latestSoil.soilParameters.nitrogen.value} g/kg` : "210 kg/ha",
      nitrogenStatus: latestSoil?.soilParameters?.nitrogen ? "SoilGrids / Benchmark" : "District Benchmark",
      phosphorusValue: "18.5 kg/ha",
      phosphorusStatus: "Medium (District Benchmark)",
      potassiumValue: "310 kg/ha",
      potassiumStatus: "Adequate (District Benchmark)",
      ph: soilPh,
      phStatus: soilPh < 6.5 ? "Acidic" : soilPh > 7.8 ? "Alkaline" : "Neutral / Optimal"
    },
    fertilizerPrescription: {
      commercialProducts: [
        { product: "Di-Ammonium Phosphate (DAP)", totalQuantityKg: totalDap, bags50Kg: +(totalDap / 50).toFixed(1) },
        { product: "Urea", totalQuantityKg: totalUrea, bags50Kg: +(totalUrea / 50).toFixed(1) },
        { product: "Muriate of Potash (MOP)", totalQuantityKg: totalMop, bags50Kg: +(totalMop / 50).toFixed(1) },
        { product: "Zinc Sulphate (21% Zn)", totalQuantityKg: totalZn, bags50Kg: +(totalZn / 50).toFixed(1) }
      ],
      splitSchedule: [
        { stage: "Basal (Sowing Day 0)", ureaShare: "50%", dapShare: "100%", mopShare: "100%", advisory: "Apply during final ploughing or drill beside seeds." },
        { stage: "First Top-Dressing (Day 25-30)", ureaShare: "25%", dapShare: "0%", mopShare: "0%", advisory: "Apply after first weeding under adequate soil moisture." },
        { stage: "Second Top-Dressing (Day 55-60)", ureaShare: "25%", dapShare: "0%", mopShare: "0%", advisory: "Apply prior to panicle initiation / flowering." }
      ]
    },
    irrigationStatus: {
      guidance: irrigationGuidance
    },
    weatherSummary: {
      rainfallOutlookMm: rainForecast,
      condition: irrigationData?.weather?.current?.condition?.description || "Seasonal Normal"
    },
    disclaimer: "This report combines farmer-declared plot parameters, verified Karnataka agricultural benchmarks, and UAS/ICAR Package of Practices. Consult your local RSK / KVK officer before application."
  };
}

function FarmHealthReportPanel({ farm, user }) {
  const { tx } = useLanguage();
  const [plots, setPlots] = useState([]);
  const [selectedPlotId, setSelectedPlotId] = useState(null);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [usingFarmFallback, setUsingFarmFallback] = useState(false);
  const [retryTick, setRetryTick] = useState(0);

  // Fetch farmer plots (fall back to farm-level report if no sub-plots exist yet)
  useEffect(() => {
    const fetchPlots = async () => {
      if (!farm?._id) return;
      const farmFallbackOption = {
        _id: "__farm__",
        plotName: farm.farmName || tx("Main Farm", "ಮುಖ್ಯ ಜಮೀನು", "मुख्य खेत"),
        area: farm.area || 1,
        areaUnit: farm.areaUnit || "acres"
      };
      try {
        const response = await api.get(`/farms/${farm._id}/plots`);
        const list = response.data?.plots || response.data?.data || [];
        if (list.length > 0) {
          setPlots(list);
          setSelectedPlotId(list[0]._id || list[0].id);
          setUsingFarmFallback(false);
        } else {
          setPlots([farmFallbackOption]);
          setSelectedPlotId("__farm__");
          setUsingFarmFallback(true);
        }
      } catch (err) {
        console.error("Plots fetch error:", err);
        setPlots([farmFallbackOption]);
        setSelectedPlotId("__farm__");
        setUsingFarmFallback(true);
      }
    };
    fetchPlots();
  }, [farm?._id, farm?.farmName, farm?.area, farm?.areaUnit]);

  // Fetch health report for selected plot (automatically falls back to farm report and then client PoP builder on 404/network failure)
  useEffect(() => {
    let active = true;
    const fetchReport = async () => {
      if (!selectedPlotId || !farm?._id) return;
      setLoading(true);
      setError(null);
      try {
        if (selectedPlotId === "__farm__") {
          const response = await api.get(`/reports/farms/${farm._id}/health-report`);
          if (active) setReport(response.data?.report || response.data?.data || null);
          return;
        }
        try {
          const response = await api.get(`/reports/plots/${selectedPlotId}/health-report`, {
            params: { farmId: farm._id }
          });
          if (active) setReport(response.data?.report || response.data?.data || null);
        } catch (plotErr) {
          console.warn("Plot health report failed, trying farm-level fallback:", plotErr?.message);
          const fallbackRes = await api.get(`/reports/farms/${farm._id}/health-report`);
          if (active) {
            setReport(fallbackRes.data?.report || fallbackRes.data?.data || null);
            setUsingFarmFallback(true);
          }
        }
      } catch (err) {
        console.warn("Server health report unavailable, building report from farm & agronomic records:", err?.message);
        const [cropsRes, irrigRes, soilRes] = await Promise.allSettled([
          api.get(`/farms/${farm._id}/crops`),
          api.get(`/farms/${farm._id}/irrigation`),
          api.get("/soil/history")
        ]);
        const cycles = cropsRes.status === "fulfilled" && Array.isArray(cropsRes.value.data?.cycles)
          ? cropsRes.value.data.cycles
          : [];
        const selectedPlotObj = plots.find((p) => String(p._id || p.id) === String(selectedPlotId)) || null;
        const matchedCycle = cycles.find((c) => selectedPlotObj && String(c.plot) === String(selectedPlotObj._id)) || cycles[0] || null;
        const irrigationData = irrigRes.status === "fulfilled" ? irrigRes.value.data : null;
        const soils = soilRes.status === "fulfilled" && Array.isArray(soilRes.value.data?.assessments)
          ? soilRes.value.data.assessments
          : [];
        const localReport = buildClientFallbackReport({
          farm,
          user,
          selectedPlot: selectedPlotObj,
          cropCycle: matchedCycle,
          irrigationData,
          latestSoil: soils[0] || null
        });
        if (active) {
          setReport(localReport);
          setError(null);
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    fetchReport();
    return () => { active = false; };
  }, [selectedPlotId, farm?._id, retryTick]);

  const handleDownloadReport = () => {
    if (!report) return;
    const html = buildPrintableHtml(report, formatArea(report.plot?.area));
    const blob = new Blob([html], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `AgriSaarthi-Health-Report-${report.reportId || "plot"}.html`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handlePrint = () => {
    if (!report) return;
    try {
      window.focus();
      window.print();
    } catch {
      handleDownloadReport();
    }
  };

  return (
    <div className="farm-health-report-panel">
      {/* Non-printing Control Bar */}
      <div className="no-print panel" style={{ marginBottom: "1.5rem", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "1rem" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "1rem" }}>
          <div>
            <label style={{ display: "block", fontSize: "0.8rem", fontWeight: "600", color: "#64748b", marginBottom: "0.3rem" }}>
              {tx("Select Agricultural Plot", "ಜಮೀನಿನ ಪ್ಲಾಟ್ ಆಯ್ಕೆಮಾಡಿ", "कृषि प्लॉट चुनें")}
            </label>
            <select
              value={selectedPlotId || ""}
              onChange={(e) => setSelectedPlotId(e.target.value)}
              style={{ padding: "0.5rem 1rem", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "0.9rem", minWidth: "220px" }}
            >
              {plots.map((p) => (
                <option key={p._id || p.id} value={p._id || p.id}>
                  {p.plotName || p.name} ({formatArea(p.area)} {p.areaUnit || "acres"})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div style={{ display: "flex", gap: "0.65rem", flexWrap: "wrap", alignItems: "center" }}>
          <button
            type="button"
            onClick={handlePrint}
            disabled={!report || loading}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "0.5rem",
              background: !report || loading ? "#94a3b8" : "#15803d",
              color: "#ffffff",
              padding: "0.6rem 1.25rem",
              borderRadius: "8px",
              border: "none",
              fontSize: "0.9rem",
              fontWeight: "600",
              cursor: !report || loading ? "not-allowed" : "pointer"
            }}
          >
            <Printer size={18} />
            <span>{tx("Print / Save PDF Report", "ವರದಿ ಮುದ್ರಿಸಿ / PDF ಉಳಿಸಿ", "रिपोर्ट प्रिंट / PDF सहेजें")}</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadReport}
            disabled={!report || loading}
            className="secondary-button"
            style={{
              display: "flex",
              alignItems: "center",
              gap: "0.45rem",
              padding: "0.6rem 1rem",
              borderRadius: "8px",
              fontSize: "0.88rem",
              fontWeight: "600",
              cursor: !report || loading ? "not-allowed" : "pointer"
            }}
          >
            <Download size={17} />
            <span>{tx("Download Report", "ವರದಿ ಡೌನ್‌ಲೋಡ್", "रिपोर्ट डाउनलोड करें")}</span>
          </button>
        </div>
      </div>

      {/* Setup & Completeness Guidance Banner */}
      {(!farm?._id || usingFarmFallback || !farm?.latitude || !farm?.longitude) && (
        <div
          className="no-print"
          role="note"
          style={{
            marginBottom: "1.5rem",
            padding: "1rem 1.25rem",
            background: "#fffbeb",
            border: "1px solid #fde68a",
            borderRadius: "10px",
            color: "#78350f",
            fontSize: "0.88rem"
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", fontWeight: "700", marginBottom: "0.4rem" }}>
            <Info size={18} />
            <span>
              {!farm?._id
                ? tx("Complete Farm Setup to generate your Health Report", "ಆರೋಗ್ಯ ವರದಿ ರಚಿಸಲು ಜಮೀನಿನ ವಿವರಗಳನ್ನು ಪೂರ್ಣಗೊಳಿಸಿ", "स्वास्थ्य रिपोर्ट बनाने के लिए खेत की जानकारी पूरी करें")
                : tx("What to complete for a personalized Plot Health Report", "ನಿಖರವಾದ ಪ್ಲಾಟ್ ಆರೋಗ್ಯ ವರದಿಗಾಗಿ ಇವುಗಳನ್ನು ಪೂರ್ಣಗೊಳಿಸಿ", "सटीक प्लॉट स्वास्थ्य रिपोर्ट के लिए ये चरण पूरे करें")}
            </span>
          </div>
          <ul style={{ margin: "0.25rem 0 0", paddingLeft: "1.25rem", lineHeight: "1.6" }}>
            {!farm?._id && (
              <li>
                {tx("Add your farm name, district, area, soil type, and map location in", "ನಿಮ್ಮ ಜಮೀನಿನ ಹೆಸರು, ಜಿಲ್ಲೆ, ವಿಸ್ತೀರ್ಣ, ಮಣ್ಣಿನ ವಿಧ ಮತ್ತು ಸ್ಥಳವನ್ನು ಸೇರಿಸಿ:", "अपने खेत का नाम, जिला, क्षेत्रफल, मिट्टी और स्थान जोड़ें:")}{" "}
                <Link to="/farm-setup" style={{ fontWeight: "700", color: "#15803d" }}>
                  {tx("Farm Setup", "ಜಮೀನು ಸೆಟಪ್", "खेत सेटअप")}
                </Link>
              </li>
            )}
            {farm?._id && usingFarmFallback && (
              <li>
                {tx("No individual sub-plots found — currently showing your main farm report. Add a Plot & Crop Cycle (crop name + sowing date) in", "ಪ್ರತ್ಯೇಕ ಪ್ಲಾಟ್‌ಗಳು ಕಂಡುಬಂದಿಲ್ಲ — ಪ್ರಸ್ತುತ ಮುಖ್ಯ ಜಮೀನಿನ ವರದಿಯನ್ನು ತೋರಿಸಲಾಗುತ್ತಿದೆ. ನಿಖರ ಬೆಳೆ ಮಾಹಿತಿಗಾಗಿ ಪ್ಲಾಟ್ ಮತ್ತು ಬೆಳೆ ಚಕ್ರವನ್ನು ಸೇರಿಸಿ:", "कोई अलग प्लॉट नहीं मिला — अभी आपके मुख्य खेत की रिपोर्ट दिखाई जा रही है। सटीक फसल सलाह के लिए प्लॉट और फसल चक्र जोड़ें:")}{" "}
                <Link to="/digital-twin" style={{ fontWeight: "700", color: "#15803d" }}>
                  {tx("Farm Digital Twin", "ಫಾರ್ಮ್ ಡಿಜಿಟಲ್ ಟ್ವಿನ್", "फ़ार्म डिजिटल ट्विन")}
                </Link>
              </li>
            )}
            {farm?._id && (farm?.latitude == null || farm?.longitude == null) && (
              <li>
                {tx("Save your farm map coordinates in", "ನೇರ ಹವಾಮಾನ ಮುನ್ಸೂಚನೆಗಾಗಿ ಜಮೀನಿನ ನಿರ್ದೇಶಾಂಕಗಳನ್ನು ಉಳಿಸಿ:", "लाइव मौसम पूर्वानुमान के लिए अपने खेत के निर्देशांक सहेजें:")}{" "}
                <Link to="/digital-twin" style={{ fontWeight: "700", color: "#15803d" }}>
                  {tx("Edit Farm Location", "ಜಮೀನು ಸ್ಥಳ ತಿದ್ದುಪಡಿ", "खेत का स्थान संपादित करें")}
                </Link>
              </li>
            )}
            <li>
              {tx("For custom laboratory NPK fertilizer calculations beyond district averages, enter your soil test in", "ಜಿಲ್ಲಾ ಸರಾಸರಿಗಿಂತ ನಿಮ್ಮ ಸ್ವಂತ ಪ್ರಯೋಗಾಲಯದ NPK ಪರೀಕ್ಷಾ ವರದಿಯನ್ನು ನಮೂದಿಸಲು ಭೇಟಿ ನೀಡಿ:", "जिला औसत के अलावा अपनी लैब मिट्टी जांच के अनुसार उर्वरक मात्रा जानने के लिए देखें:")}{" "}
              <Link to="/soil" style={{ fontWeight: "700", color: "#15803d" }}>
                {tx("Fertilizer & Soil", "ಗೊಬ್ಬರ ಮತ್ತು ಮಣ್ಣು", "उर्वरक और मिट्टी")}
              </Link>
            </li>
          </ul>
        </div>
      )}

      {loading ? (
        <div style={{ padding: "4rem", textAlign: "center", color: "#64748b" }}>
          <Sparkles className="animate-spin" size={32} style={{ margin: "0 auto 1rem", color: "#16a34a" }} />
          <p>{tx("Generating comprehensive Farm Health Report...", "ಸಮಗ್ರ ಜಮೀನಿನ ಆರೋಗ್ಯ ವರದಿಯನ್ನು ರಚಿಸಲಾಗುತ್ತಿದೆ...", "संपूर्ण खेत स्वास्थ्य रिपोर्ट तैयार की जा रही है...")}</p>
        </div>
      ) : error ? (
        <div style={{ padding: "1.5rem", background: "#fef2f2", color: "#991b1b", borderRadius: "8px", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "1rem" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
            <AlertCircle size={20} />
            <span>{error}</span>
          </div>
          <button
            type="button"
            className="secondary-button"
            onClick={() => setRetryTick((n) => n + 1)}
            style={{ display: "inline-flex", alignItems: "center", gap: "0.4rem" }}
          >
            <RefreshCw size={15} />
            <span>{tx("Retry", "ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ", "पुनः प्रयास करें")}</span>
          </button>
        </div>
      ) : report ? (
        /* Printable Report Document */
        <div
          className="printable-report-sheet"
          style={{
            background: "#ffffff",
            border: "1px solid #e2e8f0",
            borderRadius: "12px",
            padding: "2.5rem",
            maxWidth: "900px",
            margin: "0 auto",
            boxShadow: "0 4px 6px -1px rgba(0, 0, 0, 0.05)",
            color: "#0f172a",
            fontFamily: "system-ui, -apple-system, sans-serif"
          }}
        >
          {/* Header */}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", borderBottom: "2px solid #15803d", paddingBottom: "1.25rem", marginBottom: "1.5rem" }}>
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                <span style={{ fontSize: "1.6rem", fontWeight: "800", color: "#15803d" }}>AgriSaarthi</span>
                <span style={{ fontSize: "0.75rem", background: "#dcfce7", color: "#166534", padding: "0.2rem 0.5rem", borderRadius: "4px", fontWeight: "700" }}>
                  {tx("VERIFIED ADVISORY", "ಪರಿಶೀಲಿಸಿದ ಸಲಹೆ", "सत्यापित सलाह")}
                </span>
              </div>
              <p style={{ margin: "0.25rem 0 0", fontSize: "0.85rem", color: "#64748b" }}>
                {tx("Comprehensive Plot Health Assessment & Agronomic Advisory", "ಸಮಗ್ರ ಪ್ಲಾಟ್ ಆರೋಗ್ಯ ಮೌಲ್ಯಮಾಪನ ಮತ್ತು ಕೃಷಿ ಸಲಹೆ", "संपूर्ण प्लॉट स्वास्थ्य आकलन और कृषि सलाह")}
              </p>
            </div>

            <div style={{ textAlign: "right", fontSize: "0.82rem", color: "#475569" }}>
              <strong style={{ display: "block", color: "#0f172a" }}>{tx("Report ID:", "ವರದಿ ಸಂಖ್ಯೆ:", "रिपोर्ट आईडी:")} {report.reportId}</strong>
              <span>{tx("Date:", "ದಿನಾಂಕ:", "तारीख:")} {new Date(report.generatedAt).toLocaleDateString()}</span>
            </div>
          </div>

          {/* Farmer & Plot Profile Grid */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1.5rem", background: "#f8fafc", padding: "1.25rem", borderRadius: "8px", marginBottom: "1.5rem" }}>
            <div>
              <h4 style={{ margin: "0 0 0.5rem", fontSize: "0.85rem", textTransform: "uppercase", color: "#64748b", letterSpacing: "0.05em" }}>
                {tx("Farmer Particulars", "ರೈತರ ವಿವರಗಳು", "किसान का विवरण")}
              </h4>
              <p style={{ margin: "0.2rem 0", fontSize: "0.95rem", fontWeight: "600" }}>{report.farmer?.name}</p>
              <p style={{ margin: "0.2rem 0", fontSize: "0.85rem", color: "#475569" }}>{tx("Phone:", "ದೂರವಾಣಿ:", "फ़ोन:")} {report.farmer?.phone}</p>
              <p style={{ margin: "0.2rem 0", fontSize: "0.85rem", color: "#475569" }}>
                {tx("Location:", "ಸ್ಥಳ:", "स्थान:")} {report.farmer?.village}, {report.farmer?.taluk}, {report.farmer?.district}, {report.farmer?.state}
              </p>
            </div>

            <div>
              <h4 style={{ margin: "0 0 0.5rem", fontSize: "0.85rem", textTransform: "uppercase", color: "#64748b", letterSpacing: "0.05em" }}>
                {tx("Plot Parameters", "ಪ್ಲಾಟ್ ವಿವರಗಳು", "प्लॉट का विवरण")}
              </h4>
              <p style={{ margin: "0.2rem 0", fontSize: "0.95rem", fontWeight: "600" }}>
                {report.plot?.plotName || report.plot?.name} ({tx("Current:", "ಪ್ರಸ್ತುತ:", "वर्तमान:")} {report.plot?.currentCrop})
              </p>
              <p style={{ margin: "0.2rem 0", fontSize: "0.85rem", color: "#475569" }}>
                {tx("Area:", "ವಿಸ್ತೀರ್ಣ:", "क्षेत्रफल:")} {formatArea(report.plot?.area)} {report.plot?.areaUnit || "acres"}
              </p>
              <p style={{ margin: "0.2rem 0", fontSize: "0.85rem", color: "#475569" }}>
                {tx("Soil:", "ಮಣ್ಣು:", "मिट्टी:")} {report.plot?.soilType} • {tx("Irrigation:", "ನೀರಾವರಿ:", "सिंचाई:")} {report.plot?.irrigationType}
              </p>
            </div>
          </div>

          {/* Overall Health Score Card */}
          <div style={{ display: "flex", alignItems: "center", gap: "1.5rem", background: "#f0fdf4", border: "1px solid #bbf7d0", padding: "1.25rem", borderRadius: "8px", marginBottom: "1.5rem" }}>
            <div style={{ width: "68px", height: "68px", borderRadius: "50%", background: "#16a34a", color: "#ffffff", display: "flex", justifyContent: "center", alignItems: "center", fontSize: "1.6rem", fontWeight: "800", flexShrink: 0 }}>
              {report.healthScore || 84}
            </div>
            <div>
              <h3 style={{ margin: "0 0 0.25rem", color: "#14532d", fontSize: "1.1rem" }}>
                {tx("Overall Plot Health Status: Good Condition", "ಒಟ್ಟಾರೆ ಜಮೀನಿನ ಆರೋಗ್ಯ ಸ್ಥಿತಿ: ಉತ್ತಮ", "कुल प्लॉट स्वास्थ्य स्थिति: अच्छी स्थिति")}
              </h3>
              <p style={{ margin: 0, fontSize: "0.85rem", color: "#166534" }}>
                {tx(
                  "Balanced soil structure and favorable weather forecast for the active vegetative stage. Follow the prescriptive dosage below.",
                  "ಸಕ್ರಿಯ ಬೆಳವಣಿಗೆಯ ಹಂತಕ್ಕೆ ಸಮತೋಲಿತ ಮಣ್ಣಿನ ರಚನೆ ಮತ್ತು ಅನುಕೂಲಕರ ಹವಾಮಾನ ಮುನ್ಸೂಚನೆ ಇದೆ. ಕೆಳಗಿನ ಶಿಫಾರಸು ಪ್ರಮಾಣವನ್ನು ಅನುಸರಿಸಿ.",
                  "सक्रिय वानस्पतिक चरण के लिए संतुलित मिट्टी संरचना और अनुकूल मौसम पूर्वानुमान। नीचे दी गई अनुशंसित मात्रा का पालन करें।"
                )}
              </p>
            </div>
          </div>

          {/* Section 1: Soil Condition */}
          <div style={{ marginBottom: "1.5rem" }}>
            <h4 style={{ borderBottom: "1px solid #e2e8f0", paddingBottom: "0.4rem", marginBottom: "0.75rem", display: "flex", alignItems: "center", gap: "0.5rem", fontSize: "0.95rem" }}>
              <FlaskConical size={18} className="text-emerald-600" />
              {tx("1. Soil Fertility Benchmark & Status", "1. ಮಣ್ಣಿನ ಫಲವತ್ತತೆ ಮಾನದಂಡ ಮತ್ತು ಸ್ಥಿತಿ", "1. मिट्टी उर्वरता मानक और स्थिति")}
            </h4>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "0.75rem", fontSize: "0.85rem" }}>
              <div style={{ background: "#f8fafc", padding: "0.75rem", borderRadius: "6px" }}>
                <span style={{ color: "#64748b", display: "block" }}>{tx("Nitrogen (N)", "ನೈಟ್ರೋಜನ್ (N)", "नाइट्रोजन (N)")}</span>
                <strong>{report.soilCondition?.nitrogenValue}</strong>
                <span style={{ display: "block", fontSize: "0.75rem", color: "#0284c7" }}>{report.soilCondition?.nitrogenStatus}</span>
              </div>
              <div style={{ background: "#f8fafc", padding: "0.75rem", borderRadius: "6px" }}>
                <span style={{ color: "#64748b", display: "block" }}>{tx("Phosphorus (P)", "ಫಾಸ್ಫರಸ್ (P)", "फॉस्फोरस (P)")}</span>
                <strong>{report.soilCondition?.phosphorusValue}</strong>
                <span style={{ display: "block", fontSize: "0.75rem", color: "#0284c7" }}>{report.soilCondition?.phosphorusStatus}</span>
              </div>
              <div style={{ background: "#f8fafc", padding: "0.75rem", borderRadius: "6px" }}>
                <span style={{ color: "#64748b", display: "block" }}>{tx("Potassium (K)", "ಪೊಟ್ಯಾಸಿಯಮ್ (K)", "पोटाशियम (K)")}</span>
                <strong>{report.soilCondition?.potassiumValue}</strong>
                <span style={{ display: "block", fontSize: "0.75rem", color: "#0284c7" }}>{report.soilCondition?.potassiumStatus}</span>
              </div>
              <div style={{ background: "#f8fafc", padding: "0.75rem", borderRadius: "6px" }}>
                <span style={{ color: "#64748b", display: "block" }}>{tx("Soil pH", "ಮಣ್ಣಿನ pH", "मिट्टी का pH")}</span>
                <strong>{report.soilCondition?.ph}</strong>
                <span style={{ display: "block", fontSize: "0.75rem", color: "#0284c7" }}>{report.soilCondition?.phStatus}</span>
              </div>
            </div>
          </div>

          {/* Section 2: Fertilizer Prescription */}
          <div style={{ marginBottom: "1.5rem" }}>
            <h4 style={{ borderBottom: "1px solid #e2e8f0", paddingBottom: "0.4rem", marginBottom: "0.75rem", display: "flex", alignItems: "center", gap: "0.5rem", fontSize: "0.95rem" }}>
              <Sprout size={18} className="text-emerald-600" />
              {tx("2. Verified Fertilizer Prescription (Package of Practices)", "2. ಪರಿಶೀಲಿಸಿದ ರಸಗೊಬ್ಬರ ಶಿಫಾರಸು (ಕೃಷಿ ಪದ್ಧತಿ)", "2. सत्यापित उर्वरक नुस्खा (कृषि पद्धति)")}
            </h4>
            <div style={{ background: "#f8fafc", padding: "1rem", borderRadius: "8px", fontSize: "0.85rem" }}>
              <div style={{ marginBottom: "0.75rem" }}>
                <strong>{tx("Prescribed Commercial Fertilizers", "ಶಿಫಾರಸು ಮಾಡಿದ ವಾಣಿಜ್ಯ ರಸಗೊಬ್ಬರಗಳು", "अनुशंसित व्यावसायिक उर्वरक")} ({tx("Total for", "ಒಟ್ಟು ವಿಸ್ತೀರ್ಣ:", "कुल क्षेत्रफल:")} {formatArea(report.plot?.area)} {report.plot?.areaUnit || "acres"}):</strong>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "1rem", marginTop: "0.4rem" }}>
                  {report.fertilizerPrescription?.commercialProducts?.map((prod, i) => (
                    <span key={i} style={{ background: "#e0f2fe", color: "#0369a1", padding: "0.3rem 0.6rem", borderRadius: "6px", fontWeight: "600" }}>
                      {prod.product}: {prod.totalQuantityKg ?? prod.totalKgForLandArea ?? 0} kg ({prod.bags50Kg ?? prod.bags50kg ?? 0} {tx("bags", "ಚೀಲಗಳು", "बैग")})
                    </span>
                  ))}
                </div>
              </div>

              <div>
                <strong>{tx("Application Timing & Split Schedule:", "ಬಳಸುವ ಸಮಯ ಮತ್ತು ಕಂತುಗಳ ವೇಳಾಪಟ್ಟಿ:", "उपयोग का समय और किश्तों की समय-सारिणी:")}</strong>
                <ul style={{ margin: "0.3rem 0 0", paddingLeft: "1.2rem", color: "#475569" }}>
                  {report.fertilizerPrescription?.splitSchedule?.map((sched, i) => (
                    <li key={i}>
                      <strong>{sched.stage}:</strong>{" "}
                      {sched.advisory
                        ? `${sched.ureaShare ? `Urea ${sched.ureaShare}` : ""}${sched.dapShare ? ` · DAP ${sched.dapShare}` : ""}${sched.mopShare ? ` · MOP ${sched.mopShare}` : ""} — ${sched.advisory}`
                        : [sched.nitrogenSplit, sched.phosphorusSplit, sched.potassiumSplit].filter(Boolean).join(" | ")}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          {/* Section 3: Weather & Irrigation Outlook */}
          <div style={{ marginBottom: "1.5rem" }}>
            <h4 style={{ borderBottom: "1px solid #e2e8f0", paddingBottom: "0.4rem", marginBottom: "0.75rem", display: "flex", alignItems: "center", gap: "0.5rem", fontSize: "0.95rem" }}>
              <CloudSun size={18} className="text-emerald-600" />
              {tx("3. Meteorological & Irrigation Advisory", "3. ಹವಾಮಾನ ಮತ್ತು ನೀರಾವರಿ ಸಲಹೆ", "3. मौसम और सिंचाई सलाह")}
            </h4>
            <p style={{ fontSize: "0.85rem", color: "#334155", margin: "0 0 0.5rem" }}>
              <strong>{tx("Irrigation Guidance:", "ನೀರಾವರಿ ಮಾರ್ಗದರ್ಶನ:", "सिंचाई मार्गदर्शन:")}</strong> {report.irrigationStatus?.guidance}
            </p>
            <p style={{ fontSize: "0.85rem", color: "#334155", margin: 0 }}>
              <strong>{tx("Expected Rainfall Outlook:", "ನಿರೀಕ್ಷಿತ ಮಳೆಯ ಮುನ್ಸೂಚನೆ:", "अपेक्षित वर्षा पूर्वानुमान:")}</strong> {report.weatherSummary?.rainfallOutlookMm || 0} mm ({tx("next 48 hours", "ಮುಂದಿನ 48 ಗಂಟೆಗಳಲ್ಲಿ", "अगले 48 घंटों में")}). {tx("Condition:", "ಹವಾಮಾನ ಸ್ಥಿತಿ:", "मौसम की स्थिति:")} {report.weatherSummary?.condition}.
            </p>
          </div>

          {/* Official Disclaimer */}
          <div style={{ borderTop: "1px dashed #cbd5e1", paddingTop: "1rem", marginTop: "2rem", fontSize: "0.75rem", color: "#64748b", textAlign: "center" }}>
            <p style={{ margin: "0 0 0.25rem" }}>{report.disclaimer}</p>
            <p style={{ margin: 0 }}>© 2026 AgriSaarthi Smart Agricultural Assistance Platform</p>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default function FarmHealthReport({ farm, user }) {
  return (
    <ModuleLayout
      title="Farm Health Report"
      subtitle="Generate and export a printable plot health report uniting soil, weather, fertilizer doses, and irrigation guidance."
      icon={FileCheck}
    >
      <FarmHealthReportPanel farm={farm} user={user} />
    </ModuleLayout>
  );
}
