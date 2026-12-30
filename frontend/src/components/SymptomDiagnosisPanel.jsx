import SourceBadge from "./SourceBadge";

const COMMON_SYMPTOMS = [
  "Target rings on leaves / concentric halos",
  "Water-soaked dark lesions",
  "Downy white or grey mold on leaf underside",
  "Upward curling and cupping of leaflets",
  "Spindle / diamond-shaped spots with grey center",
  "Circular holes bored in pods / bolls with frass",
  "Yellow-orange powdery pustules (rust)",
  "Dead heart in stem / central shoot drying",
  "Internal red rot of pith with sour smell",
  "Purple lesions with yellow halo",
  "Gradual wilting from bottom leaves",
  "Circular yellowing patches / hopperburn",
  "Snake skin pattern / sheath blight"
];

export default function SymptomDiagnosisPanel({
  crop,
  setCrop,
  plantPart,
  setPlantPart,
  selectedSymptoms,
  toggleSymptom,
  symptomError,
  symptomLoading,
  symptomResults,
  onSubmit,
  voiceButton = null
}) {
  return (
    <div style={{ background: "#ffffff", borderRadius: "10px", padding: "20px", border: "1px solid #e2e8f0" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", marginBottom: "8px", flexWrap: "wrap" }}>
        <h3 style={{ margin: 0, fontSize: "16px", color: "#166534" }}>
          Symptom Diagnostic Matrix (ICAR &amp; CIBRC Records)
        </h3>
        <SourceBadge source="official_dataset" />
      </div>
      <p style={{ margin: "0 0 16px 0", fontSize: "12px", color: "#64748b" }}>
        Identify diseases without a camera by selecting observed field symptoms, plant part affected, and crop type.
      </p>

      <form onSubmit={onSubmit}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "12px", marginBottom: "16px" }}>
          <label>
            Crop
            <select value={crop} onChange={(e) => setCrop(e.target.value)}>
              <option value="Rice">Rice (Paddy)</option>
              <option value="Cotton">Cotton</option>
              <option value="Maize">Maize (Corn)</option>
              <option value="Tomato">Tomato</option>
              <option value="Potato">Potato</option>
              <option value="Chilli">Chilli</option>
              <option value="Wheat">Wheat</option>
              <option value="Chickpea">Chickpea (Bengal Gram)</option>
              <option value="Pigeonpea">Pigeonpea (Tur)</option>
              <option value="Sugarcane">Sugarcane</option>
              <option value="Onion">Onion</option>
              <option value="Other">Other / All Crops</option>
            </select>
          </label>
          <label>
            Affected Plant Part
            <select value={plantPart} onChange={(e) => setPlantPart(e.target.value)}>
              <option value="Leaf">Leaf / Foliage</option>
              <option value="Stem">Stem / Sheath / Whorl</option>
              <option value="Flower">Flower / Ear / Panicle</option>
              <option value="Pod">Pod / Boll / Fruit</option>
              <option value="Collar">Collar / Root Zone</option>
            </select>
          </label>
        </div>

        <div style={{ marginBottom: "16px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
            <span style={{ fontSize: "12px", fontWeight: 600, color: "#334155" }}>
              Select Observed Symptoms:
            </span>
            {voiceButton}
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
            {COMMON_SYMPTOMS.map((chip) => {
              const isSelected = selectedSymptoms.includes(chip);
              return (
                <button
                  key={chip}
                  type="button"
                  onClick={() => toggleSymptom(chip)}
                  aria-pressed={isSelected}
                  style={{
                    padding: "6px 12px",
                    borderRadius: "20px",
                    fontSize: "12px",
                    fontWeight: 500,
                    cursor: "pointer",
                    border: isSelected ? "2px solid #16a34a" : "1px solid #cbd5e1",
                    background: isSelected ? "#f0fdf4" : "#f8fafc",
                    color: isSelected ? "#166534" : "#475569"
                  }}
                >
                  {isSelected ? "✓ " : "+ "}{chip}
                </button>
              );
            })}
          </div>
        </div>

        {symptomError && (
          <div role="alert" style={{ background: "#fef2f2", color: "#b91c1c", padding: "8px 12px", borderRadius: "6px", fontSize: "12px", marginBottom: "12px" }}>
            {symptomError}
          </div>
        )}

        <button type="submit" className="primary-button" disabled={symptomLoading}>
          {symptomLoading ? "Analyzing symptom matrix..." : "Run Multi-Factor Symptom Diagnosis"}
        </button>
      </form>

      {symptomResults?.matches && symptomResults.matches.length > 0 && (
        <div style={{ marginTop: "20px", paddingTop: "16px", borderTop: "1px solid #e2e8f0" }}>
          <h4 style={{ margin: "0 0 12px 0", fontSize: "14px", color: "#166534" }}>
            Top Pathological Matches ({symptomResults.matches.length} identified)
          </h4>
          <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
            {symptomResults.matches.map((item, idx) => (
              <div key={idx} style={{ background: "#f8fafc", padding: "14px", borderRadius: "8px", border: "1px solid #e2e8f0" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
                  <strong style={{ fontSize: "14px", color: "#0f172a" }}>#{idx + 1}: {item.name}</strong>
                  <span style={{ fontSize: "12px", fontWeight: 700, color: "#166534", background: "#dcfce7", padding: "2px 8px", borderRadius: "12px" }}>
                    {item.confidence_percent}% Match
                  </span>
                </div>
                {item.scientific_name && (
                  <p style={{ margin: "0 0 6px 0", fontStyle: "italic", fontSize: "12px", color: "#64748b" }}>
                    Pathogen: {item.scientific_name} ({item.type})
                  </p>
                )}
                {Array.isArray(item.matched_keywords) && item.matched_keywords.length > 0 && (
                  <p style={{ margin: "0 0 6px 0", fontSize: "11.5px", color: "#15803d", fontWeight: 600 }}>
                    Matched cues: {item.matched_keywords.join(", ")}
                  </p>
                )}
                <p style={{ margin: "0 0 8px 0", fontSize: "12px", color: "#334155" }}>
                  <strong>Symptoms: </strong>{Array.isArray(item.symptoms) ? item.symptoms.join("; ") : item.symptoms}
                </p>
                {item.cultural_management && (
                  <p style={{ margin: "0 0 6px 0", fontSize: "12px", color: "#334155" }}>
                    <strong>1. Cultural: </strong>{item.cultural_management}
                  </p>
                )}
                {item.biological_control && (
                  <p style={{ margin: "0 0 6px 0", fontSize: "12px", color: "#334155" }}>
                    <strong>2. Biological: </strong>{item.biological_control}
                  </p>
                )}
                <div style={{ background: "#fff7ed", padding: "8px 12px", borderRadius: "6px", border: "1px solid #fed7aa", fontSize: "12px", color: "#7c2d12" }}>
                  <strong>3. CIBRC Chemical Control: </strong>{item.chemical_control}
                </div>
                {item.official_source && (
                  <p style={{ margin: "6px 0 0 0", fontSize: "11px", color: "#64748b" }}>
                    Source: {item.official_source}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
