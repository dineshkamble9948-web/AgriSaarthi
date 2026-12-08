import { useCallback, useEffect, useState } from "react";
import { Calculator, HelpCircle, ShieldCheck, Sliders, TrendingUp } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import api from "../../services/api";
import ModuleLayout from "../../components/ModuleLayout";
import SourceBadge from "../../components/SourceBadge";
import { useLanguage } from "../../utils/LanguageContext";
import { getActiveCropName, matchCropFromOptions } from "../../utils/activeCrop";

const WHAT_IF_CROPS = ["Cotton", "Rice", "Maize", "Pigeonpea", "Chickpea", "Groundnut", "Sunflower", "Soybean", "Sorghum", "Tomato", "Onion"];
const IRRIGATION_METHODS = ["Drip", "Sprinkler", "Flood", "Rainfed"];
const SOWING_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DISTRICTS = ["Raichur", "Bengaluru Urban", "Mysuru", "Belagavi", "Kalaburagi", "Ballari", "Vijayapura", "Dharwad", "Mandya", "Davanagere"];

const formatINR = (value) => {
  if (!Number.isFinite(value)) return "—";
  const formatted = Math.abs(value).toLocaleString("en-IN", { maximumFractionDigits: 0 });
  return value < 0 ? `−₹${formatted}` : `₹${formatted}`;
};

function deriveAnalytics(result, areaAcres) {
  if (result?.analytics) return result.analytics;

  const totalCost = Number(result?.costOfCultivation?.total) || 0;
  const meanQtl = Number(result?.expectedYield?.totalMeanQtl) || 0;
  const meanPrice = Number(result?.expectedPrice?.meanPerQtl) || 0;
  const revenue = Number(result?.expectedRevenue) || Math.round(meanQtl * meanPrice);
  const profit = Number(result?.expectedProfit) ?? (revenue - totalCost);
  const roi = Number(result?.roiPercent) || (totalCost > 0 ? +(((profit / totalCost) * 100).toFixed(1)) : 0);
  const waterMm = Number(result?.waterNeed?.cropEtcMm) || 0;
  const diseaseScore = Number(result?.diseaseRisk?.score) || 35;
  const safeAcres = Math.max(0.01, Number(areaAcres) || 1);
  const costPerAcre = totalCost / safeAcres;

  const breakEvenPricePerQtl = meanQtl > 0 ? Math.round(totalCost / meanQtl) : null;
  const breakEvenYieldQtlPerAcre = meanPrice > 0 ? +(costPerAcre / meanPrice).toFixed(2) : null;
  const marginOfSafetyPercent = revenue > 0 ? +(((profit / revenue) * 100).toFixed(1)) : 0;
  const profitPerAcre = Math.round(profit / safeAcres);
  const profitPerMmWater = waterMm > 0 ? +(profit / waterMm).toFixed(1) : 0;
  const crash20Profit = Math.round(meanQtl * meanPrice * 0.8) - totalCost;
  const rally20Profit = Math.round(meanQtl * meanPrice * 1.2) - totalCost;

  const riskAdjustedScore = Math.max(
    5,
    Math.min(
      99,
      Math.round(
        Math.max(0, Math.min(45, (roi / 200) * 45)) +
        Math.max(0, Math.min(25, (marginOfSafetyPercent / 65) * 25)) +
        (100 - diseaseScore) * 0.18 +
        Math.max(0, Math.min(12, 12 - (waterMm / 1300) * 12))
      )
    )
  );

  return {
    breakEvenPricePerQtl,
    breakEvenYieldQtlPerAcre,
    marginOfSafetyPercent,
    profitPerAcre,
    profitPerMmWater,
    priceSensitivity: {
      crash20Profit,
      baseProfit: profit,
      rally20Profit
    },
    riskAdjustedScore
  };
}

export default function WhatIfSimulator({ farm }) {
  const { tx } = useLanguage();
  const initialAreaAcres = Number(farm?.area) > 0
    ? +(Number(farm.area) * (farm.areaUnit === "hectares" ? 2.47105 : 1)).toFixed(2)
    : 2.5;
  const [area, setArea] = useState(String(initialAreaAcres));
  const [irrigationMethod, setIrrigationMethod] = useState(IRRIGATION_METHODS.includes(farm?.irrigationType) ? farm.irrigationType : "Drip");
  const [sowingMonth, setSowingMonth] = useState("June");
  const [district, setDistrict] = useState(farm?.district || "Raichur");
  const [priceShockPercent, setPriceShockPercent] = useState(0);
  const [yieldFactorPercent, setYieldFactorPercent] = useState(100);
  const [showUseGuide, setShowUseGuide] = useState(true);
  const [options, setOptions] = useState(() => {
    const preferred = matchCropFromOptions(WHAT_IF_CROPS, getActiveCropName(farm), "Cotton");
    const secondaryPool = ["Groundnut", "Chickpea", "Cotton", "Maize"].filter((c) => c !== preferred);
    return [
      { crop: preferred, costPerAcre: "", priceOverride: "" },
      { crop: secondaryPool[0], costPerAcre: "", priceOverride: "" },
      { crop: secondaryPool[1], costPerAcre: "", priceOverride: "" }
    ];
  });
  const [simResult, setSimResult] = useState(null);
  const [simLoading, setSimLoading] = useState(false);
  const [simError, setSimError] = useState("");

  const runSimulation = useCallback(async (overrides = {}) => {
    setSimLoading(true);
    setSimError("");
    const nextPriceShock = overrides.priceShockPercent ?? priceShockPercent;
    const nextYieldFactor = overrides.yieldFactorPercent ?? yieldFactorPercent;
    try {
      const res = await api.post("/simulate", {
        area: Number(area) || 1,
        irrigationMethod,
        sowingMonth,
        district,
        state: farm?.state || "Karnataka",
        priceShockPercent: Number(nextPriceShock) || 0,
        yieldFactorPercent: Number(nextYieldFactor) || 100,
        options: options.map((opt) => {
          const parsedCost = Number(opt.costPerAcre);
          const parsedPrice = Number(opt.priceOverride);
          return {
            crop: opt.crop,
            ...(String(opt.costPerAcre).trim() !== "" && Number.isFinite(parsedCost) && parsedCost >= 0 ? { costPerAcre: parsedCost } : {}),
            ...(String(opt.priceOverride).trim() !== "" && Number.isFinite(parsedPrice) && parsedPrice > 0 ? { priceOverride: parsedPrice } : {})
          };
        })
      });
      setSimResult(res.data);
    } catch (err) {
      setSimError(err.response?.data?.message || "Could not run simulation.");
    } finally {
      setSimLoading(false);
    }
  }, [area, irrigationMethod, sowingMonth, district, farm?.state, options, priceShockPercent, yieldFactorPercent]);

  useEffect(() => { runSimulation(); }, []);

  const updateOption = (index, field, value) => {
    setOptions((prev) => prev.map((opt, idx) => (idx === index ? { ...opt, [field]: value } : opt)));
  };

  const results = simResult?.results || [];
  const effectiveAreaAcres = simResult?.inputs?.areaAcres || Number(area) || 1;
  const enrichedResults = results.map((r) => ({
    ...r,
    analytics: deriveAnalytics(r, effectiveAreaAcres)
  }));
  const highlights = simResult?.highlights || {};
  const bestByWaterProductivity = highlights.bestByWaterProductivity
    || enrichedResults.slice().sort((a, b) => b.analytics.profitPerMmWater - a.analytics.profitPerMmWater)[0]?.crop
    || "—";
  const bestByRiskAdjusted = highlights.bestByRiskAdjusted
    || enrichedResults.slice().sort((a, b) => b.analytics.riskAdjustedScore - a.analytics.riskAdjustedScore)[0]?.crop
    || "—";
  const topDecisionCrop = enrichedResults.find((r) => r.crop === bestByRiskAdjusted) || enrichedResults[0] || null;

  const chartData = enrichedResults.map((r) => ({
    crop: r.crop,
    Revenue: r.expectedRevenue,
    Cost: r.costOfCultivation?.total || 0,
    Profit: r.expectedProfit
  }));

  const sensitivityChartData = enrichedResults.map((r) => ({
    crop: r.crop,
    "Crash (-20% Price)": r.analytics.priceSensitivity.crash20Profit,
    "Expected Profit": r.analytics.priceSensitivity.baseProfit,
    "Rally (+20% Price)": r.analytics.priceSensitivity.rally20Profit
  }));

  return (
    <ModuleLayout
      title="What-If Farm Simulator"
      subtitle="Compare up to 3 crop options with custom mandi prices, cultivation costs, FAO-56 water needs, break-even thresholds, and crash stress tests."
      icon={Calculator}
    >
      <div className="what-if-dashboard">
        {/* Purpose & How to Use Banner */}
        <section className="panel" aria-label="What-If Simulator Purpose and Guide" style={{ background: "#f0fdf4", border: "1px solid #bbf7d0" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <HelpCircle size={18} color="#15803d" aria-hidden="true" />
              <h2 style={{ margin: 0, fontSize: "15px", color: "#14532d" }}>
                {tx("Why & How to Use What-If Farm Simulator", "ವಾಟ್-ಇಫ್ ಫಾರ್ಮ್ ಸಿಮ್ಯುಲೇಟರ್ ಉಪಯೋಗ ಮತ್ತು ಬಳಕೆ", "व्हाट-इफ फार्म सिमुलेटर का उपयोग और लाभ")}
              </h2>
            </div>
            <button
              type="button"
              className="secondary-button"
              onClick={() => setShowUseGuide((prev) => !prev)}
              style={{ fontSize: "12px", padding: "5px 10px" }}
            >
              {showUseGuide ? tx("Hide Guide", "ಮಾರ್ಗದರ್ಶಿ ಮರೆಮಾಡಿ", "गाइड छिपाएँ") : tx("Show Use Guide", "ಬಳಕೆ ಮಾರ್ಗದರ್ಶಿ ತೋರಿಸಿ", "उपयोग गाइड दिखाएँ")}
            </button>
          </div>
          {showUseGuide && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: "10px", marginTop: "10px" }}>
              <div style={{ background: "#ffffff", borderRadius: "8px", padding: "10px", border: "1px solid #dcfce7" }}>
                <strong style={{ display: "block", fontSize: "12px", color: "#14532d" }}>1. {tx("Compare Before Sowing", "ಬಿತ್ತನೆಗೆ ಮುನ್ನ ಹೋಲಿಕೆ", "बुवाई से पहले तुलना")}</strong>
                <span style={{ fontSize: "12px", color: "#334155" }}>
                  {tx("Test 3 crops side by side using your exact acreage, district yield data, irrigation method, and sowing month.", "ನಿಮ್ಮ ಜಮೀನಿನ ವಿಸ್ತೀರ್ಣ, ಜಿಲ್ಲೆಯ ಇಳುವರಿ, ನೀರಾವರಿ ಮತ್ತು ಬಿತ್ತನೆ ತಿಂಗಳ ಆಧಾರದ ಮೇಲೆ 3 ಬೆಳೆಗಳನ್ನು ಹೋಲಿಸಿ.", "अपनी जमीन, जिले की उपज, सिंचाई और बुवाई के महीने के आधार पर 3 फसलों की तुलना करें।")}
                </span>
              </div>
              <div style={{ background: "#ffffff", borderRadius: "8px", padding: "10px", border: "1px solid #dcfce7" }}>
                <strong style={{ display: "block", fontSize: "12px", color: "#14532d" }}>2. {tx("Test Your Local Mandi Price", "ಸ್ಥಳೀಯ ಮಾರುಕಟ್ಟೆ ದರ ಪರೀಕ್ಷಿಸಿ", "अपना मंडी भाव दर्ज करें")}</strong>
                <span style={{ fontSize: "12px", color: "#334155" }}>
                  {tx("Enter any village buyer rate or APMC price (₹/Qtl) and your input budget (₹/acre) to calculate realistic profit.", "ನಿಮ್ಮ ಸ್ಥಳೀಯ ಖರೀದಿ ದರ (₹/ಕ್ವಿಂಟಾಲ್) ಮತ್ತು ಖರ್ಚು (₹/ಎಕರೆ) ನಮೂದಿಸಿ ನಿಖರ ಲಾಭ ತಿಳಿಯಿರಿ.", "सटीक लाभ जानने के लिए कोई भी मंडी भाव (₹/क्विंटल) और लागत (₹/एकड़) डालें।")}
                </span>
              </div>
              <div style={{ background: "#ffffff", borderRadius: "8px", padding: "10px", border: "1px solid #dcfce7" }}>
                <strong style={{ display: "block", fontSize: "12px", color: "#14532d" }}>3. {tx("Check Break-Even & Price Crash", "ನಷ್ಟ-ರಹಿತ ಬೆಲೆ ಮತ್ತು ಕುಸಿತ ಪರೀಕ್ಷೆ", "ब्रेक-ईवन और मंदी जाँच")}</strong>
                <span style={{ fontSize: "12px", color: "#334155" }}>
                  {tx("See minimum Break-Even selling price, Margin of Safety, and whether profit survives a -20% mandi price drop.", "ಕನಿಷ್ಠ ಬ್ರೇಕ್-ಈವನ್ ದರ ಮತ್ತು -20% ಬೆಲೆ ಕುಸಿತದಲ್ಲಿಯೂ ಲಾಭ ಉಳಿಯುತ್ತದೆಯೇ ಎಂದು ಪರಿಶೀಲಿಸಿ.", "न्यूनतम ब्रेक-ईवन भाव और -20% कीमत गिरने पर भी मुनाफा बचेगा या नहीं, यह देखें।")}
                </span>
              </div>
              <div style={{ background: "#ffffff", borderRadius: "8px", padding: "10px", border: "1px solid #dcfce7" }}>
                <strong style={{ display: "block", fontSize: "12px", color: "#14532d" }}>4. {tx("Pick Best Return Per Drop", "ಪ್ರತಿ ಹನಿ ನೀರಿಗೆ ಗರಿಷ್ಠ ಆದಾಯ", "प्रति बूंद अधिकतम आय")}</strong>
                <span style={{ fontSize: "12px", color: "#334155" }}>
                  {tx("Rank crops by ₹ Profit per mm of FAO-56 water needed and disease risk—ideal for borewell or low-rainfall farms.", "FAO-56 ನೀರಿನ ಬೇಡಿಕೆಗೆ ಅನುಗುಣವಾಗಿ ಪ್ರತಿ ಮಿಮೀ ನೀರಿಗೆ ಸಿಗುವ ಲಾಭ (₹/mm) ಮತ್ತು ರೋಗದ ಅಪಾಯ ನೋಡಿ.", "FAO-56 पानी की जरूरत के हिसाब से ₹/mm रिटर्न और रोग जोखिम के अनुसार सुरक्षित फसल चुनें।")}
                </span>
              </div>
            </div>
          )}
        </section>

        <section className="panel">
          <div className="what-if-heading">
            <div>
              <h2>{tx("Configure Scenario Assumptions", "ಸನ್ನಿವೇಶದ ವಿವರಗಳನ್ನು ನಮೂದಿಸಿ", "परिदृश्य अनुमान सेट करें")}</h2>
              <p>{tx("Enter landholding area, irrigation system, sowing month, custom prices, and up to 3 crop options.", "ಜಮೀನಿನ ವಿಸ್ತೀರ್ಣ, ನೀರಾವರಿ ಪದ್ಧತಿ, ಬಿತ್ತನೆ ತಿಂಗಳು, ಸ್ವಂತ ಬೆಲೆ ಮತ್ತು ೩ ಬೆಳೆ ಆಯ್ಕೆಗಳನ್ನು ನಮೂದಿಸಿ.", "जमीन का क्षेत्रफल, सिंचाई विधि, बुवाई का महीना, मंडी भाव और अधिकतम 3 फसलें चुनें।")}</p>
            </div>
            <SourceBadge
              source={simResult?.source || "synthetic_model"}
              label={
                simResult?.provenance?.confidence === "cited"
                  ? "Based on DES & MSP"
                  : "Estimated (verify inputs)"
              }
            />
          </div>

          {simResult?.price_source === "synthetic" && (
            <div
              role="alert"
              style={{
                background: "#fffbeb",
                border: "1px solid #f59e0b",
                color: "#92400e",
                padding: "10px 14px",
                borderRadius: "8px",
                marginBottom: "14px",
                fontSize: "13px"
              }}
            >
              <strong>Synthetic Price Warning:</strong>{" "}
              {simResult.price_warning || "Live APMC or official MSP rates are unavailable for one or more crops; profits reflect synthetic market prices. Verify current mandi rates."}
            </div>
          )}

          <form onSubmit={(e) => { e.preventDefault(); runSimulation(); }}>
            <div className="what-if-global-fields">
              <label>{tx("Area (acres)", "ವಿಸ್ತೀರ್ಣ (ಎಕರೆ)", "क्षेत्रफल (एकड़)")}
                <input type="number" min="0.01" step="0.01" value={area} onChange={(e) => setArea(e.target.value)} required />
              </label>
              <label>{tx("Irrigation method", "ನೀರಾವರಿ ವಿಧಾನ", "सिंचाई विधि")}
                <select value={irrigationMethod} onChange={(e) => setIrrigationMethod(e.target.value)}>
                  {IRRIGATION_METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
                </select>
              </label>
              <label>{tx("Sowing month", "ಬಿತ್ತನೆ ತಿಂಗಳು", "बुवाई का महीना")}
                <select value={sowingMonth} onChange={(e) => setSowingMonth(e.target.value)}>
                  {SOWING_MONTHS.map((m) => <option key={m} value={m}>{m}</option>)}
                </select>
              </label>
              <label>{tx("District", "ಜಿಲ್ಲೆ", "जिला")}
                <select value={district} onChange={(e) => setDistrict(e.target.value)}>
                  {DISTRICTS.map((d) => <option key={d} value={d}>{d}</option>)}
                </select>
              </label>
            </div>

            <div className="what-if-scenario-grid" style={{ marginTop: "14px" }}>
              {options.map((opt, index) => {
                const matchedRes = enrichedResults.find((r) => r.crop === opt.crop) || enrichedResults[index];
                const refPrice = matchedRes?.expectedPrice?.baseMeanPerQtl ?? matchedRes?.expectedPrice?.meanPerQtl;
                return (
                  <section className={`what-if-scenario what-if-scenario-${index + 1}`} key={`sim-opt-${index}`}>
                    <h3>{tx("Option", "ಆಯ್ಕೆ", "विकल्प")} {index + 1}</h3>
                    <div className="what-if-fields">
                      <label>{tx("Crop", "ಬೆಳೆ", "फसल")}
                        <select value={opt.crop} onChange={(e) => updateOption(index, "crop", e.target.value)}>
                          {WHAT_IF_CROPS.map((c) => <option key={c} value={c}>{c}</option>)}
                        </select>
                      </label>
                      <label>{tx("Market price override (₹ / Qtl, optional)", "ಮಾರುಕಟ್ಟೆ ದರ ಬದಲಾವಣೆ (₹ / ಕ್ವಿಂಟಾಲ್)", "मंडी भाव संशोधन (₹ / क्विंटल)")}
                        <input
                          type="number"
                          min="1"
                          step="any"
                          placeholder={refPrice ? `Auto (₹${refPrice}/Qtl)` : "Auto (MSP / Mandi rate)"}
                          value={opt.priceOverride}
                          onChange={(e) => updateOption(index, "priceOverride", e.target.value)}
                        />
                      </label>
                      <label>{tx("Cost override (₹ / acre, optional)", "ವೆಚ್ಚ ಬದಲಾವಣೆ (₹ / ಎಕರೆ)", "लागत संशोधन (₹ / एकड़)")}
                        <input
                          type="number"
                          min="0"
                          step="any"
                          placeholder="Auto (CACP estimate)"
                          value={opt.costPerAcre}
                          onChange={(e) => updateOption(index, "costPerAcre", e.target.value)}
                        />
                      </label>
                    </div>
                    {(refPrice || opt.priceOverride !== "") && (
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", marginTop: "8px", fontSize: "11px", color: "#475569", flexWrap: "wrap" }}>
                        <span>{refPrice ? `Reference rate: ₹${Number(refPrice).toLocaleString("en-IN")}/Qtl` : "Custom price ready"}</span>
                        <div style={{ display: "flex", gap: "6px" }}>
                          {refPrice && opt.priceOverride === "" && (
                            <button
                              type="button"
                              className="secondary-button"
                              style={{ fontSize: "11px", padding: "2px 8px", minHeight: "24px" }}
                              onClick={() => updateOption(index, "priceOverride", String(refPrice))}
                            >
                              Fill ₹{refPrice}
                            </button>
                          )}
                          {opt.priceOverride !== "" && (
                            <button
                              type="button"
                              className="secondary-button"
                              style={{ fontSize: "11px", padding: "2px 8px", minHeight: "24px" }}
                              onClick={() => updateOption(index, "priceOverride", "")}
                            >
                              Reset Price
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </section>
                );
              })}
            </div>

            {/* Advanced Sensitivity & Risk Controls */}
            <div style={{ marginTop: "14px", background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "10px", padding: "12px 14px" }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", flexWrap: "wrap", marginBottom: "10px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                  <Sliders size={16} color="#15803d" aria-hidden="true" />
                  <strong style={{ fontSize: "13px", color: "#14532d" }}>
                    {tx("Advanced Market & Weather Stress-Test Controls", "ಸುಧಾರಿತ ಮಾರುಕಟ್ಟೆ ಮತ್ತು ಇಳುವರಿ ಒತ್ತಡ ಪರೀಕ್ಷೆ", "उन्नत बाजार और उपज स्ट्रेस-टेस्ट नियंत्रण")}
                  </strong>
                </div>
                <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className="secondary-button"
                    style={{ fontSize: "11px", padding: "4px 9px" }}
                    onClick={() => {
                      setPriceShockPercent(-20);
                      runSimulation({ priceShockPercent: -20 });
                    }}
                  >
                    -20% Price Crash
                  </button>
                  <button
                    type="button"
                    className="secondary-button"
                    style={{ fontSize: "11px", padding: "4px 9px" }}
                    onClick={() => {
                      setPriceShockPercent(0);
                      setYieldFactorPercent(100);
                      runSimulation({ priceShockPercent: 0, yieldFactorPercent: 100 });
                    }}
                  >
                    Baseline (0%)
                  </button>
                  <button
                    type="button"
                    className="secondary-button"
                    style={{ fontSize: "11px", padding: "4px 9px" }}
                    onClick={() => {
                      setPriceShockPercent(20);
                      runSimulation({ priceShockPercent: 20 });
                    }}
                  >
                    +20% Price Rally
                  </button>
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "12px" }}>
                <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px", color: "#334155", fontWeight: 600 }}>
                  <span>
                    {tx("Market Price Shock", "ಮಾರುಕಟ್ಟೆ ಬೆಲೆ ಬದಲಾವಣೆ", "बाजार भाव बदलाव")}: <strong>{priceShockPercent > 0 ? `+${priceShockPercent}%` : `${priceShockPercent}%`}</strong>
                  </span>
                  <input
                    type="range"
                    min="-30"
                    max="30"
                    step="5"
                    value={priceShockPercent}
                    onChange={(e) => setPriceShockPercent(Number(e.target.value))}
                  />
                </label>

                <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px", color: "#334155", fontWeight: 600 }}>
                  <span>
                    {tx("Expected Yield Realization", "ಅಂದಾಜು ಇಳುವರಿ ಮಟ್ಟ", "अनुमानित उपज स्तर")}: <strong>{yieldFactorPercent}%</strong>
                  </span>
                  <input
                    type="range"
                    min="70"
                    max="120"
                    step="5"
                    value={yieldFactorPercent}
                    onChange={(e) => setYieldFactorPercent(Number(e.target.value))}
                  />
                </label>
              </div>
            </div>

            <div style={{ marginTop: "14px", display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap" }}>
              <button type="submit" className="primary-button" disabled={simLoading}>
                {simLoading ? tx("Simulating...", "ಲೆಕ್ಕಹಾಕಲಾಗುತ್ತಿದೆ...", "सिमुलेशन चल रहा है...") : tx("Run Simulation", "ಸಿಮ್ಯುಲೇಶನ್ ನಡೆಸಿ", "सिमुलेशन चलाएं")}
              </button>
              {simError && <span role="alert" style={{ color: "#b91c1c", fontSize: "13px" }}>{simError}</span>}
            </div>
          </form>
        </section>

        {enrichedResults.length > 0 && (
          <>
            <section className="panel" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(185px, 1fr))", gap: "12px" }}>
              <div style={{ background: "#f0fdf4", border: "1px solid #86efac", borderRadius: "10px", padding: "12px" }}>
                <span style={{ fontSize: "11px", fontWeight: 700, color: "#166534" }}>BEST BY PROFIT</span>
                <strong style={{ display: "block", fontSize: "18px", color: "#0f172a" }}>{highlights.bestByProfit || "—"}</strong>
              </div>
              <div style={{ background: "#eff6ff", border: "1px solid #93c5fd", borderRadius: "10px", padding: "12px" }}>
                <span style={{ fontSize: "11px", fontWeight: 700, color: "#1d4ed8" }}>BEST BY LOWEST WATER</span>
                <strong style={{ display: "block", fontSize: "18px", color: "#0f172a" }}>{highlights.bestByLowestWater || "—"}</strong>
              </div>
              <div style={{ background: "#fefce8", border: "1px solid #fde047", borderRadius: "10px", padding: "12px" }}>
                <span style={{ fontSize: "11px", fontWeight: 700, color: "#854d0e" }}>BEST BY LOWEST RISK</span>
                <strong style={{ display: "block", fontSize: "18px", color: "#0f172a" }}>{highlights.bestByLowestRisk || "—"}</strong>
              </div>
              <div style={{ background: "#ecfeff", border: "1px solid #67e8f9", borderRadius: "10px", padding: "12px" }}>
                <span style={{ fontSize: "11px", fontWeight: 700, color: "#0e7490" }}>BEST WATER RETURN (₹/MM)</span>
                <strong style={{ display: "block", fontSize: "18px", color: "#0f172a" }}>{bestByWaterProductivity}</strong>
              </div>
              <div style={{ background: "#f5f3ff", border: "1px solid #c4b5fd", borderRadius: "10px", padding: "12px" }}>
                <span style={{ fontSize: "11px", fontWeight: 700, color: "#5b21b6" }}>BEST RISK-ADJUSTED CHOICE</span>
                <strong style={{ display: "block", fontSize: "18px", color: "#0f172a" }}>{bestByRiskAdjusted}</strong>
              </div>
            </section>

            {topDecisionCrop && (
              <section className="panel what-if-recommendation" style={{ background: "#f0fdf4", border: "1px solid #bbf7d0" }}>
                <ShieldCheck size={20} color="#15803d" aria-hidden="true" style={{ flexShrink: 0, marginTop: "2px" }} />
                <div>
                  <strong style={{ fontSize: "14px", color: "#14532d", display: "block", marginBottom: "4px" }}>
                    Decision Summary: {topDecisionCrop.crop} scores highest risk-adjusted viability ({topDecisionCrop.analytics.riskAdjustedScore}/100)
                  </strong>
                  <p style={{ margin: 0, fontSize: "13px", color: "#334155" }}>
                    For {effectiveAreaAcres} acres in {district} ({irrigationMethod}, {sowingMonth}), {topDecisionCrop.crop} breaks even at{" "}
                    <strong>₹{topDecisionCrop.analytics.breakEvenPricePerQtl?.toLocaleString("en-IN") || "—"}/Qtl</strong>{" "}
                    with a <strong>{topDecisionCrop.analytics.marginOfSafetyPercent}% margin of safety</strong>. Even under a -20% mandi price crash, projected net profit is{" "}
                    <strong>{formatINR(topDecisionCrop.analytics.priceSensitivity.crash20Profit)}</strong> (water return:{" "}
                    <strong>{formatINR(topDecisionCrop.analytics.profitPerMmWater)}/mm ETc</strong>).
                  </p>
                </div>
              </section>
            )}

            <section className="panel what-if-results">
              <div className="what-if-table-scroll">
                <table className="what-if-table">
                  <thead>
                    <tr>
                      <th scope="col">Parameter</th>
                      {enrichedResults.map((r, i) => <th scope="col" key={`h-${i}`}>Option {i + 1}: {r.crop}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <th scope="row">Expected yield</th>
                      {enrichedResults.map((r, i) => <td key={`y-${i}`}><strong>{r.expectedYield.totalMeanQtl} Qtl</strong><small style={{ display: "block" }}>{r.expectedYield.totalMinQtl}–{r.expectedYield.totalMaxQtl} Qtl</small></td>)}
                    </tr>
                    <tr>
                      <th scope="row">Water need (FAO-56)</th>
                      {enrichedResults.map((r, i) => <td key={`w-${i}`}><strong>{r.waterNeed.cropEtcMm} mm</strong><small style={{ display: "block" }}>Gross: {r.waterNeed.grossIrrigationMm} mm | Return: {formatINR(r.analytics.profitPerMmWater)}/mm</small></td>)}
                    </tr>
                    <tr>
                      <th scope="row">Disease risk (0–100)</th>
                      {enrichedResults.map((r, i) => <td key={`r-${i}`}><strong>{r.diseaseRisk.score}/100 ({r.diseaseRisk.level})</strong><small style={{ display: "block" }}>{r.diseaseRisk.drivers?.[0]}</small></td>)}
                    </tr>
                    <tr>
                      <th scope="row">Expected price</th>
                      {enrichedResults.map((r, i) => (
                        <td key={`p-${i}`}>
                          <strong>₹{Number(r.expectedPrice.meanPerQtl).toLocaleString("en-IN")}/Q</strong>
                          <small style={{ display: "block" }}>
                            ₹{(Number(r.expectedPrice.meanPerQtl) / 100).toFixed(1)}/kg ±₹{r.expectedPrice.stdPerQtl}
                          </small>
                          <small style={{ display: "block", color: "#475569" }}>
                            {r.expectedPrice.provenanceNote || (r.expectedPrice.price_source === "user_override" ? "Custom override" : "Benchmark rate")}
                          </small>
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <th scope="row">Cultivation cost</th>
                      {enrichedResults.map((r, i) => (
                        <td key={`c-${i}`}>
                          <strong>{formatINR(r.costOfCultivation.total)}</strong>
                          {r.costOfCultivation.lowTotal != null && r.costOfCultivation.highTotal != null && (
                            <small style={{ display: "block" }}>
                              Range: {formatINR(r.costOfCultivation.lowTotal)} – {formatINR(r.costOfCultivation.highTotal)}
                            </small>
                          )}
                          <small style={{ display: "block", color: "#64748b" }}>
                            {r.costOfCultivation.confidence === "cited" ? "Based on: Farmer/Official" : `Estimated (${r.costOfCultivation.citation || "team estimate - verify"})`}
                          </small>
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <th scope="row">Break-even threshold</th>
                      {enrichedResults.map((r, i) => (
                        <td key={`be-${i}`}>
                          <strong>{r.analytics.breakEvenPricePerQtl != null ? `₹${r.analytics.breakEvenPricePerQtl.toLocaleString("en-IN")}/Q` : "—"}</strong>
                          <small style={{ display: "block" }}>
                            Min yield: {r.analytics.breakEvenYieldQtlPerAcre ?? "—"} Qtl/acre
                          </small>
                          <small style={{ display: "block", color: r.analytics.marginOfSafetyPercent >= 25 ? "#15803d" : "#b45309" }}>
                            Margin of safety: {r.analytics.marginOfSafetyPercent}%
                          </small>
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <th scope="row">Price crash (-20%) vs rally (+20%)</th>
                      {enrichedResults.map((r, i) => (
                        <td key={`sens-${i}`}>
                          <strong style={{ color: r.analytics.priceSensitivity.crash20Profit >= 0 ? "#15803d" : "#b91c1c" }}>
                            -20%: {formatINR(r.analytics.priceSensitivity.crash20Profit)}
                          </strong>
                          <small style={{ display: "block" }}>
                            +20%: {formatINR(r.analytics.priceSensitivity.rally20Profit)}
                          </small>
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <th scope="row">Viability score &amp; profit/acre</th>
                      {enrichedResults.map((r, i) => (
                        <td key={`sc-${i}`}>
                          <strong>{r.analytics.riskAdjustedScore}/100</strong>
                          <small style={{ display: "block" }}>{formatINR(r.analytics.profitPerAcre)} / acre</small>
                        </td>
                      ))}
                    </tr>
                    <tr className="what-if-profit-row">
                      <th scope="row">Expected profit &amp; ROI</th>
                      {enrichedResults.map((r, i) => (
                        <td key={`pr-${i}`}>
                          {r.expectedProfitRange ? (
                            <>
                              <strong>{formatINR(r.expectedProfitRange.low)} to {formatINR(r.expectedProfitRange.high)}</strong>
                              <small style={{ display: "block" }}>Mid: {formatINR(r.expectedProfit)}</small>
                            </>
                          ) : (
                            <strong>{formatINR(r.expectedProfit)}</strong>
                          )}
                          <small style={{ display: "block" }}>
                            ROI: {r.roiRange ? `${r.roiRange.low}% to ${r.roiRange.high}%` : `${r.roiPercent}%`}
                          </small>
                        </td>
                      ))}
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>

            <section className="panel" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: "18px" }}>
              <div>
                <h2 style={{ margin: "0 0 12px 0", color: "#166534", fontSize: "16px", display: "flex", alignItems: "center", gap: "6px" }}>
                  <Calculator size={16} aria-hidden="true" /> Financial Comparison
                </h2>
                <div style={{ width: "100%", height: 260 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="crop" />
                      <YAxis tickFormatter={(v) => `₹${Math.round(v / 1000)}k`} />
                      <Tooltip formatter={(val) => formatINR(Number(val))} />
                      <Legend />
                      <Bar dataKey="Revenue" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="Cost" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="Profit" fill="#16a34a" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div>
                <h2 style={{ margin: "0 0 12px 0", color: "#166534", fontSize: "16px", display: "flex", alignItems: "center", gap: "6px" }}>
                  <TrendingUp size={16} aria-hidden="true" /> Price Shock Sensitivity (-20% vs +20%)
                </h2>
                <div style={{ width: "100%", height: 260 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={sensitivityChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="crop" />
                      <YAxis tickFormatter={(v) => `₹${Math.round(v / 1000)}k`} />
                      <Tooltip formatter={(val) => formatINR(Number(val))} />
                      <Legend />
                      <Bar dataKey="Crash (-20% Price)" fill="#ef4444" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="Expected Profit" fill="#16a34a" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="Rally (+20% Price)" fill="#0284c7" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </section>

            {Array.isArray(simResult?.assumptions) && (
              <section className="panel" style={{ background: "#f8fafc" }}>
                <h2 style={{ margin: "0 0 8px 0", fontSize: "14px" }}>Assumptions</h2>
                <ul style={{ margin: 0, paddingLeft: "18px", fontSize: "12px", color: "#475569" }}>
                  {simResult.assumptions.map((a, idx) => <li key={idx}>{a}</li>)}
                </ul>
              </section>
            )}
          </>
        )}
      </div>
    </ModuleLayout>
  );
}
