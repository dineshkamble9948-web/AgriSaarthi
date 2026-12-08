import { AlertCircle, CheckCircle2, Droplets, ShieldAlert, Sprout, TrendingUp } from "lucide-react";
import SourceBadge from "./SourceBadge";
import { normalizeCropKey } from "../utils/activeCrop";

export default function CropResultCards({
  recommendations = [],
  topCrops = [],
  enhancedResult = null,
  season = "Kharif",
  selectedDistrict = "Raichur",
  soilDeficiencies = [],
  soilAdvisories = [],
  isOffline = false,
  cachedTimestamp = null,
  error = "",
  modelInfo = null,
  recSource = "ml_model",
  selectedActiveCrop = "",
  onSelectCrop = null
}) {
  return (
    <div className="panel" style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <h3 style={{ margin: 0, color: "#166534" }}>Top 3 Recommended Crops</h3>
          <SourceBadge source={recSource} />
        </div>
        {enhancedResult?.location && (
          <span style={{ fontSize: "11px", background: "#dcfce7", color: "#166534", padding: "4px 8px", borderRadius: "12px", fontWeight: 600 }}>
            {enhancedResult.location.district} • {enhancedResult.selected_season || season} Season
          </span>
        )}
      </div>

      {modelInfo && (
        <div style={{ fontSize: "12px", background: "#f5f3ff", border: "1px solid #ddd6fe", color: "#4c1d95", padding: "10px 12px", borderRadius: "8px" }}>
          <div>
            <strong>{modelInfo.model_type || "RandomForestClassifier"}:</strong>{" "}
            {typeof modelInfo.accuracy === "number"
              ? `In-distribution accuracy (random stratified split${modelInfo.dataset_name ? ` on ${modelInfo.dataset_name}` : ""}): ${(modelInfo.accuracy * 100).toFixed(1)}% (F1: ${(modelInfo.f1 * 100).toFixed(1)}%)`
              : "Trained classification model"}
            {modelInfo.cv_accuracy_summary ? ` · ${modelInfo.cv_accuracy_summary}` : ""}
            {modelInfo.training_date ? `, trained on ${String(modelInfo.training_date).slice(0, 10)}` : ""}.
          </div>
          {modelInfo.limitations && (
            <div style={{ marginTop: "4px", color: "#6d28d9" }}>
              <strong>Limitations:</strong> {modelInfo.limitations}
            </div>
          )}
          <div style={{ marginTop: "4px" }}>
            {modelInfo.advisory_disclaimer || "Predictions are advisory decision support only."}
          </div>
        </div>
      )}

      {isOffline && (
        <div style={{ background: "#fef3c7", border: "1px solid #f59e0b", color: "#92400e", padding: "10px 14px", borderRadius: "8px", fontSize: "12px" }}>
          <strong>Offline Mode</strong>
          <p style={{ margin: "4px 0 0" }}>
            Displaying last saved recommendations cached on your device{cachedTimestamp ? ` (${new Date(cachedTimestamp).toLocaleDateString()})` : ""}.
          </p>
        </div>
      )}

      {error ? (
        <div className="risk-box" role="alert">
          <ShieldAlert size={18} aria-hidden="true" />
          <div><strong>Recommendations unavailable</strong><p>{error}</p></div>
        </div>
      ) : recommendations.length === 0 ? (
        <div style={{ textAlign: "center", padding: "40px 20px", color: "#64748b" }}>
          <Sprout size={48} color="#94a3b8" style={{ marginBottom: "12px" }} aria-hidden="true" />
          <p style={{ margin: 0, fontSize: "14px", fontWeight: 500 }}>
            Select your Karnataka district and season, verify soil parameters, and click <strong>Get Location-Aware Crop Recommendations</strong>.
          </p>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          {topCrops.map((crop, index) => (
            <div
              key={crop.crop}
              style={{
                background: "#ffffff",
                border: index === 0 ? "2px solid #22c55e" : "1px solid #e2e8f0",
                borderRadius: "10px",
                padding: "16px",
                boxShadow: "0 1px 3px rgba(0,0,0,0.05)"
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "8px", marginBottom: "10px" }}>
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <span style={{
                      display: "inline-flex", alignItems: "center", justifyContent: "center",
                      width: "24px", height: "24px", borderRadius: "50%",
                      background: index === 0 ? "#16a34a" : "#64748b", color: "#fff", fontWeight: 700, fontSize: "12px"
                    }}>
                      {index + 1}
                    </span>
                    <strong style={{ fontSize: "16px", color: "#0f172a" }}>{crop.canonical_name || crop.crop}</strong>
                  </div>
                  <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginTop: "6px" }}>
                    <span style={{ fontSize: "11px", padding: "2px 8px", borderRadius: "12px", background: crop.active_season_match ? "#dcfce7" : "#fef3c7", color: crop.active_season_match ? "#166534" : "#854d0e", fontWeight: 600 }}>
                      {crop.active_season_match ? `Ideal for ${season}` : `Season: ${(crop.suitable_seasons || []).join(", ")}`}
                    </span>
                    <span style={{ fontSize: "11px", padding: "2px 8px", borderRadius: "12px", background: "#f1f5f9", color: "#334155" }}>
                      {crop.regional_production_status || "Karnataka Agro-Zone"}
                    </span>
                  </div>
                </div>

                <div style={{ textAlign: "right" }}>
                  <div style={{ fontSize: "18px", fontWeight: 800, color: crop.suitability_score >= 80 ? "#16a34a" : crop.suitability_score >= 60 ? "#ca8a04" : "#dc2626" }}>
                    {crop.suitability_score}%
                  </div>
                  <span style={{ fontSize: "10px", color: "#64748b", textTransform: "uppercase" }}>Suitability</span>
                </div>
              </div>

              {crop.required_soil_conditions && crop.available_soil_conditions && (
                <div style={{ background: "#f8fafc", borderRadius: "8px", padding: "10px 12px", margin: "10px 0", border: "1px solid #f1f5f9", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))", gap: "8px", fontSize: "11px" }}>
                  <div><span style={{ color: "#64748b" }}>N:</span> <strong>{crop.available_soil_conditions.nitrogen}</strong> ({crop.required_soil_conditions.nitrogen_range})</div>
                  <div><span style={{ color: "#64748b" }}>P:</span> <strong>{crop.available_soil_conditions.phosphorus}</strong> ({crop.required_soil_conditions.phosphorus_range})</div>
                  <div><span style={{ color: "#64748b" }}>K:</span> <strong>{crop.available_soil_conditions.potassium}</strong> ({crop.required_soil_conditions.potassium_range})</div>
                  <div><span style={{ color: "#64748b" }}>pH:</span> <strong>{crop.available_soil_conditions.ph}</strong> ({crop.required_soil_conditions.ph_range})</div>
                  <div><span style={{ color: "#64748b" }}>Rain:</span> <strong>{crop.available_soil_conditions.rainfall}</strong></div>
                </div>
              )}

              {crop.sujala3_soil_classification && (
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", margin: "8px 0" }}>
                  <span style={{ fontSize: "11px", fontWeight: 700, background: "#f0fdf4", color: "#166534", padding: "3px 8px", borderRadius: "6px", border: "1px solid #bbf7d0" }}>
                    Sujala-3: {crop.sujala3_soil_classification.suitability_class}
                  </span>
                  <span style={{ fontSize: "11px", background: "#f8fafc", color: "#475569", padding: "3px 8px", borderRadius: "6px", border: "1px solid #e2e8f0" }}>
                    Depth: {crop.sujala3_soil_classification.soil_depth_requirement}
                  </span>
                </div>
              )}

              {crop.economics && (
                <div style={{ background: "#f0fdf4", borderRadius: "8px", padding: "10px 12px", border: "1px solid #86efac", margin: "10px 0" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
                    <span style={{ fontSize: "12px", fontWeight: 700, color: "#166534", display: "flex", alignItems: "center", gap: "4px" }}>
                      <TrendingUp size={14} color="#16a34a" aria-hidden="true" /> DES Yield &amp; CACP MSP Benchmark
                    </span>
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))", gap: "8px", fontSize: "11px" }}>
                    <div><span style={{ color: "#475569" }}>Govt MSP:</span> <strong>₹{crop.economics.msp_per_quintal_inr}/Q</strong></div>
                    <div><span style={{ color: "#475569" }}>DES Avg Yield:</span> <strong>{crop.economics.avg_yield_quintals_acre} Q/ac</strong></div>
                    <div><span style={{ color: "#475569" }}>Est. Net Profit:</span> <strong style={{ color: crop.economics.estimated_net_profit_acre_inr > 0 ? "#15803d" : "#b91c1c" }}>₹{crop.economics.estimated_net_profit_acre_inr?.toLocaleString("en-IN")}/ac</strong></div>
                  </div>
                </div>
              )}

              {crop.rainfall_suitability && (
                <div style={{ fontSize: "11px", color: "#0369a1", backgroundColor: "#f0f9ff", padding: "6px 10px", borderRadius: "6px", marginBottom: "6px", display: "flex", alignItems: "center", gap: "6px" }}>
                  <Droplets size={13} aria-hidden="true" />
                  <span><strong>Water Advisory:</strong> {crop.rainfall_suitability}</span>
                </div>
              )}
              {crop.explanation && <p style={{ margin: "4px 0 0", fontSize: "12px", color: "#334155", lineHeight: 1.5 }}>{crop.explanation}</p>}
              {typeof onSelectCrop === "function" && (() => {
                const candidateName = crop.canonical_name || crop.crop;
                const isSelected = selectedActiveCrop && normalizeCropKey(selectedActiveCrop) === normalizeCropKey(candidateName);
                return (
                  <div style={{ marginTop: "12px", paddingTop: "10px", borderTop: "1px solid #f1f5f9", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
                    <span style={{ fontSize: "11px", color: "#64748b" }}>
                      {isSelected
                        ? "Default active crop across Dashboard & all modules"
                        : "Use this crop as default across Dashboard & all modules"}
                    </span>
                    <button
                      type="button"
                      className={isSelected ? "secondary-button" : "primary-button"}
                      onClick={() => onSelectCrop(candidateName)}
                      style={{
                        padding: "6px 14px",
                        fontSize: "12px",
                        minHeight: "34px",
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "6px",
                        borderColor: isSelected ? "#16a34a" : undefined,
                        color: isSelected ? "#15803d" : undefined,
                        background: isSelected ? "#f0fdf4" : undefined
                      }}
                    >
                      <CheckCircle2 size={14} aria-hidden="true" />
                      <span>{isSelected ? "Selected Active Crop" : `Select ${candidateName}`}</span>
                    </button>
                  </div>
                );
              })()}
            </div>
          ))}

          {soilDeficiencies.length > 0 && (
            <div style={{ background: "#fffbeb", border: "1px solid #fde68a", borderRadius: "8px", padding: "14px" }}>
              <strong style={{ color: "#92400e", display: "flex", alignItems: "center", gap: "6px", fontSize: "13px", marginBottom: "6px" }}>
                <AlertCircle size={16} color="#d97706" aria-hidden="true" />
                {selectedDistrict} Soil Deficiencies &amp; Advisory
              </strong>
              <ul style={{ margin: "0 0 8px 0", paddingLeft: "20px", color: "#78350f", fontSize: "12px" }}>
                {soilDeficiencies.map((def, idx) => <li key={idx}>{def}</li>)}
              </ul>
              {soilAdvisories.length > 0 && (
                <ul style={{ margin: 0, paddingLeft: "20px", color: "#451a03", fontSize: "11px" }}>
                  {soilAdvisories.map((adv, idx) => <li key={idx}>{adv}</li>)}
                </ul>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
