import { useCallback, useEffect, useState } from "react";
import { Calculator } from "lucide-react";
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

export default function WhatIfSimulator({ farm }) {
  const { tx } = useLanguage();
  const initialAreaAcres = Number(farm?.area) > 0
    ? +(Number(farm.area) * (farm.areaUnit === "hectares" ? 2.47105 : 1)).toFixed(2)
    : 2.5;
  const [area, setArea] = useState(String(initialAreaAcres));
  const [irrigationMethod, setIrrigationMethod] = useState(IRRIGATION_METHODS.includes(farm?.irrigationType) ? farm.irrigationType : "Drip");
  const [sowingMonth, setSowingMonth] = useState("June");
  const [district, setDistrict] = useState(farm?.district || "Raichur");
  const [options, setOptions] = useState(() => {
    const preferred = matchCropFromOptions(WHAT_IF_CROPS, getActiveCropName(farm), "Cotton");
    const secondaryPool = ["Groundnut", "Chickpea", "Cotton", "Maize"].filter((c) => c !== preferred);
    return [
      { crop: preferred, costPerAcre: "" },
      { crop: secondaryPool[0], costPerAcre: "" },
      { crop: secondaryPool[1], costPerAcre: "" }
    ];
  });
  const [simResult, setSimResult] = useState(null);
  const [simLoading, setSimLoading] = useState(false);
  const [simError, setSimError] = useState("");

  const runSimulation = useCallback(async () => {
    setSimLoading(true);
    setSimError("");
    try {
      const res = await api.post("/simulate", {
        area: Number(area) || 1,
        irrigationMethod,
        sowingMonth,
        district,
        state: farm?.state || "Karnataka",
        options: options.map((opt) => ({
          crop: opt.crop,
          ...(String(opt.costPerAcre).trim() !== "" ? { costPerAcre: Number(opt.costPerAcre) } : {})
        }))
      });
      setSimResult(res.data);
    } catch (err) {
      setSimError(err.response?.data?.message || "Could not run simulation.");
    } finally {
      setSimLoading(false);
    }
  }, [area, irrigationMethod, sowingMonth, district, farm?.state, options]);

  useEffect(() => { runSimulation(); }, []);

  const updateOption = (index, field, value) => {
    setOptions((prev) => prev.map((opt, idx) => (idx === index ? { ...opt, [field]: value } : opt)));
  };

  const results = simResult?.results || [];
  const highlights = simResult?.highlights || {};
  const chartData = results.map((r) => ({
    crop: r.crop,
    Revenue: r.expectedRevenue,
    Cost: r.costOfCultivation?.total || 0,
    Profit: r.expectedProfit
  }));

  return (
    <ModuleLayout
      title="What-If Farm Simulator"
      subtitle="Compare up to 3 crop options across yield ranges, FAO-56 water needs, disease risk, and expected ROI."
      icon={Calculator}
    >
      <div className="what-if-dashboard">
        <section className="panel">
          <div className="what-if-heading">
            <div>
              <h2>{tx("Configure Scenario Assumptions", "ಸನ್ನಿವೇಶದ ವಿವರಗಳನ್ನು ನಮೂದಿಸಿ", "परिदृश्य अनुमान सेट करें")}</h2>
              <p>{tx("Enter landholding area, irrigation system, sowing month, and up to 3 crop options.", "ಜಮೀನಿನ ವಿಸ್ತೀರ್ಣ, ನೀರಾವರಿ ಪದ್ಧತಿ, ಬಿತ್ತನೆ ತಿಂಗಳು ಮತ್ತು ೩ ಬೆಳೆ ಆಯ್ಕೆಗಳನ್ನು ನಮೂದಿಸಿ.", "जमीन का क्षेत्रफल, सिंचाई विधि, बुवाई का महीना और अधिकतम 3 फसलें चुनें।")}</p>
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
              {options.map((opt, index) => (
                <section className={`what-if-scenario what-if-scenario-${index + 1}`} key={`sim-opt-${index}`}>
                  <h3>{tx("Option", "ಆಯ್ಕೆ", "विकल्प")} {index + 1}</h3>
                  <div className="what-if-fields">
                    <label>{tx("Crop", "ಬೆಳೆ", "फसल")}
                      <select value={opt.crop} onChange={(e) => updateOption(index, "crop", e.target.value)}>
                        {WHAT_IF_CROPS.map((c) => <option key={c} value={c}>{c}</option>)}
                      </select>
                    </label>
                    <label>{tx("Cost override (₹ / acre, optional)", "ವೆಚ್ಚ ಬದಲಾವಣೆ (₹ / ಎಕರೆ)", "लागत संशोधन (₹ / एकड़)")}
                      <input type="number" min="0" step="500" placeholder="Auto (CACP estimate)" value={opt.costPerAcre} onChange={(e) => updateOption(index, "costPerAcre", e.target.value)} />
                    </label>
                  </div>
                </section>
              ))}
            </div>

            <div style={{ marginTop: "14px", display: "flex", gap: "10px", alignItems: "center" }}>
              <button type="submit" className="primary-button" disabled={simLoading}>
                {simLoading ? tx("Simulating...", "ಲೆಕ್ಕಹಾಕಲಾಗುತ್ತಿದೆ...", "सिमुलेशन चल रहा है...") : tx("Run Simulation", "ಸಿಮ್ಯುಲೇಶನ್ ನಡೆಸಿ", "सिमुलेशन चलाएं")}
              </button>
              {simError && <span role="alert" style={{ color: "#b91c1c", fontSize: "13px" }}>{simError}</span>}
            </div>
          </form>
        </section>

        {results.length > 0 && (
          <>
            <section className="panel" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: "12px" }}>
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
            </section>

            <section className="panel what-if-results">
              <div className="what-if-table-scroll">
                <table className="what-if-table">
                  <thead>
                    <tr>
                      <th>Parameter</th>
                      {results.map((r, i) => <th key={`h-${i}`}>Option {i + 1}: {r.crop}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <th>Expected yield</th>
                      {results.map((r, i) => <td key={`y-${i}`}><strong>{r.expectedYield.totalMeanQtl} Qtl</strong><small style={{ display: "block" }}>{r.expectedYield.totalMinQtl}–{r.expectedYield.totalMaxQtl} Qtl</small></td>)}
                    </tr>
                    <tr>
                      <th>Water need (FAO-56)</th>
                      {results.map((r, i) => <td key={`w-${i}`}><strong>{r.waterNeed.cropEtcMm} mm</strong><small style={{ display: "block" }}>Gross: {r.waterNeed.grossIrrigationMm} mm</small></td>)}
                    </tr>
                    <tr>
                      <th>Disease risk (0–100)</th>
                      {results.map((r, i) => <td key={`r-${i}`}><strong>{r.diseaseRisk.score}/100 ({r.diseaseRisk.level})</strong><small style={{ display: "block" }}>{r.diseaseRisk.drivers?.[0]}</small></td>)}
                    </tr>
                    <tr>
                      <th>Expected price</th>
                      {results.map((r, i) => <td key={`p-${i}`}><strong>₹{r.expectedPrice.meanPerQtl.toLocaleString("en-IN")}/Q</strong><small style={{ display: "block" }}>±₹{r.expectedPrice.stdPerQtl}</small></td>)}
                    </tr>
                    <tr>
                      <th>Cultivation cost</th>
                      {results.map((r, i) => (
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
                    <tr className="what-if-profit-row">
                      <th>Expected profit &amp; ROI</th>
                      {results.map((r, i) => (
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

            <section className="panel">
              <h2 style={{ margin: "0 0 12px 0", color: "#166534" }}>Financial Comparison</h2>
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
