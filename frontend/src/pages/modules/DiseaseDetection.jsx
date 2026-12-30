import { useEffect, useState } from "react";
import { ScanSearch, ShieldAlert, ShieldCheck } from "lucide-react";
import api from "../../services/api";
import ModuleLayout from "../../components/ModuleLayout";
import SourceBadge from "../../components/SourceBadge";
import SymptomDiagnosisPanel from "../../components/SymptomDiagnosisPanel";
import VoiceInputButton from "../../components/VoiceInputButton";
import { useLanguage } from "../../utils/LanguageContext";
import { getActiveCropName, hasExplicitActiveCrop, matchCropFromOptions } from "../../utils/activeCrop";
import { getSavedModulePrefs, persistModuleChanges } from "../../utils/userPreferences";

const DISEASE_CROPS = [
  "Rice",
  "Cotton",
  "Maize",
  "Tomato",
  "Potato",
  "Chilli",
  "Wheat",
  "Chickpea",
  "Pigeonpea",
  "Sugarcane",
  "Onion",
  "Other"
];

export default function DiseaseDetection({ farm }) {
  const { tx } = useLanguage();
  const [savedDiseasePrefs] = useState(() => getSavedModulePrefs("diseaseDetection"));
  const [activeTab, setActiveTab] = useState(() => savedDiseasePrefs?.activeTab || "image");
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState("");
  const [result, setResult] = useState(null);
  const [history, setHistory] = useState([]);
  const [crop, setCrop] = useState(() => {
    const baseCrop = savedDiseasePrefs?.crop || matchCropFromOptions(DISEASE_CROPS, getActiveCropName(farm), "Rice");
    return hasExplicitActiveCrop(farm)
      ? matchCropFromOptions(DISEASE_CROPS, getActiveCropName(farm), baseCrop)
      : baseCrop;
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [selectedSymptoms, setSelectedSymptoms] = useState([]);
  const [plantPart, setPlantPart] = useState(() => savedDiseasePrefs?.plantPart || "Leaf");
  const [initialPrefSnapshot] = useState(() => JSON.stringify({ crop, plantPart, activeTab }));
  const [symptomLoading, setSymptomLoading] = useState(false);
  const [symptomResults, setSymptomResults] = useState(null);
  const [symptomError, setSymptomError] = useState("");

  useEffect(() => {
    api.get("/disease/history")
      .then((response) => setHistory(Array.isArray(response.data.history) ? response.data.history : []))
      .catch(() => {});
  }, []);

  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);

  useEffect(() => {
    persistModuleChanges("diseaseDetection", { crop, plantPart, activeTab }, initialPrefSnapshot);
  }, [crop, plantPart, activeTab, initialPrefSnapshot]);

  const toggleSymptom = (symptom) => {
    setSelectedSymptoms((prev) =>
      prev.includes(symptom) ? prev.filter((s) => s !== symptom) : [...prev, symptom]
    );
  };

  const handleFileChange = (event) => {
    const selected = event.target.files?.[0];
    if (!selected) return;

    if (selected.size > 5 * 1024 * 1024) {
      setFile(null);
      setPreview("");
      setError("Image must be 5 MB or smaller.");
      event.target.value = "";
      return;
    }

    if (!["image/jpeg", "image/png", "image/webp"].includes(selected.type)) {
      setFile(null);
      setPreview("");
      setError("Please upload a JPEG, PNG, or WebP leaf image.");
      event.target.value = "";
      return;
    }

    setError("");
    setFile(selected);
    setPreview(URL.createObjectURL(selected));
    setResult(null);
  };

  const handleAnalyze = async (event) => {
    event.preventDefault();
    if (!file || !crop) {
      setError("Choose a crop and upload a JPEG, PNG, or WebP leaf image.");
      return;
    }

    setError("");
    const formData = new FormData();
    formData.append("file", file);
    formData.append("crop", crop);
    formData.append("district", farm?.district || "Raichur");
    setLoading(true);

    try {
      const response = await api.post("/disease/analyze", formData, {
        headers: { "Content-Type": "multipart/form-data" },
        timeout: 55000
      });

      setResult(response.data);
      if (response.data.report) {
        setHistory((prev) => [response.data.report, ...prev.filter((item) => item._id !== response.data.report._id)]);
      }
    } catch (requestError) {
      const status = requestError?.response?.status;
      const shouldFallbackToGov = !status || status >= 500;
      if (shouldFallbackToGov) {
        try {
          const fallbackForm = new FormData();
          fallbackForm.append("file", file);
          fallbackForm.append("crop", crop);
          fallbackForm.append("district", farm?.district || "Raichur");
          const govResponse = await api.post("/disease/diagnose-government", fallbackForm, {
            headers: { "Content-Type": "multipart/form-data" },
            timeout: 20000
          });
          setResult(govResponse.data);
          if (govResponse.data.report) {
            setHistory((prev) => [govResponse.data.report, ...prev.filter((item) => item._id !== govResponse.data.report._id)]);
          }
          return;
        } catch {
          // fall through to show primary error
        }
      }
      setError(requestError.response?.data?.message || "Unable to complete disease diagnostic.");
      setResult(null);
    } finally {
      setLoading(false);
    }
  };

  const handleSymptomDiagnostic = async (e) => {
    e.preventDefault();
    if (selectedSymptoms.length === 0) {
      setSymptomError("Select at least one observed symptom to run the diagnostic matrix.");
      return;
    }
    setSymptomError("");
    setSymptomLoading(true);
    try {
      const response = await api.post("/disease/diagnose-symptoms", {
        crop,
        symptoms: selectedSymptoms,
        plantPart,
        district: farm?.district || "Raichur"
      });
      setSymptomResults(response.data);
    } catch (err) {
      setSymptomError(err.response?.data?.message || "Could not complete symptom diagnosis.");
    } finally {
      setSymptomLoading(false);
    }
  };

  const prediction = result?.prediction;
  const visualMetrics = prediction?.visual_metrics;
  const isNonLeafMode =
    result?.mode === "non_leaf" ||
    result?.is_plant_leaf === false ||
    prediction?.mode === "non_leaf" ||
    prediction?.is_plant_leaf === false;
  const isUncertainMode =
    result?.mode === "uncertain" ||
    prediction?.mode === "uncertain";
  const isHeuristicMode =
    isNonLeafMode ||
    isUncertainMode ||
    result?.mode === "heuristic" ||
    result?.is_diagnosis === false ||
    prediction?.mode === "heuristic" ||
    prediction?.is_diagnosis === false ||
    prediction?.prediction_source === "heuristic_fallback";

  return (
    <ModuleLayout
      title="Disease Detection"
      subtitle="Upload a crop leaf image (JPEG/PNG/WebP) or match symptoms against ICAR & CIBRC protocols."
      icon={ScanSearch}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
        <div style={{ background: "linear-gradient(135deg, #064e3b 0%, #065f46 100%)", color: "#ffffff", padding: "16px 20px", borderRadius: "12px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px", marginBottom: "12px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <ShieldCheck size={22} color="#34d399" aria-hidden="true" />
              <h2 style={{ margin: 0, fontSize: "1.2rem", color: "#ffffff" }}>{tx("Plant Disease & Pest Screening", "ಬೆಳೆ ರೋಗ ಮತ್ತು ಕೀಟ ತಪಾಸಣೆ", "फसल रोग एवं कीट जांच")}</h2>
            </div>
            <SourceBadge source={result?.source || "ml_model"} />
          </div>

          <div style={{ display: "flex", gap: "8px" }} role="tablist" aria-label="Disease diagnosis mode">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "image"}
              onClick={() => setActiveTab("image")}
              className={activeTab === "image" ? "primary-button" : "secondary-button"}
            >
              {tx("Leaf Image Analyzer", "ಎಲೆ ಚಿತ್ರ ವಿಶ್ಲೇಷಕ", "पत्ती छवि विश्लेषक")}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "symptoms"}
              onClick={() => setActiveTab("symptoms")}
              className={activeTab === "symptoms" ? "primary-button" : "secondary-button"}
            >
              {tx("Symptom Diagnostic Matrix", "ರೋಗ ಲಕ್ಷಣಗಳ ಪರಿಶೀಲನೆ", "लक्षण निदान तालिका")}
            </button>
          </div>
        </div>

        {activeTab === "image" ? (
          <div className="module-content-grid">
            <form className="panel" onSubmit={handleAnalyze} style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              <label>
                {tx("Crop", "ಬೆಳೆ", "फसल")}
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
                  <option value="Other">Other</option>
                </select>
              </label>

              <label>
                {tx("Leaf Photograph (JPEG, PNG, or WebP, max 5 MB)", "ಎಲೆಯ ಫೋಟೋ (JPEG, PNG, WebP)", "पत्ती की फोटो (JPEG, PNG, WebP)")}
                <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handleFileChange} />
              </label>

              {preview && (
                <img src={preview} alt="Uploaded crop leaf preview" style={{ maxHeight: "220px", objectFit: "contain", borderRadius: "8px", border: "1px solid #e2e8f0" }} />
              )}

              {error && (
                <div className="risk-box" role="alert">
                  <ShieldAlert size={18} aria-hidden="true" />
                  <span>{error}</span>
                </div>
              )}

              <button type="submit" className="primary-button" disabled={loading}>
                {loading ? tx("Running Pathology Analysis (may take ~20s if AI wakes up)...", "ವಿಶ್ಲೇಷಣೆ ನಡೆಯುತ್ತಿದೆ...", "रोग विश्लेषण चल रहा है...") : tx("Analyze Disease & Get Treatment", "ರೋಗ ಪರೀಕ್ಷಿಸಿ ಮತ್ತು ಚಿಕಿತ್ಸೆ ಪಡೆಯಿರಿ", "रोग जांचें और उपचार पाएं")}
              </button>
            </form>

            <div className="panel">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", marginBottom: "10px" }}>
                <h3 style={{ margin: 0, color: "#166534" }}>{tx("Diagnosis & Treatment Protocol", "ರೋಗ ಪತ್ತೆ ಮತ್ತು ಚಿಕಿತ್ಸಾ ಕ್ರಮ", "निदान और उपचार प्रोटोकॉल")}</h3>
                <SourceBadge source={result?.source || "ml_model"} />
              </div>
              <p style={{ fontSize: "11.5px", color: "#475569", background: "#f8fafc", padding: "6px 10px", borderRadius: "6px", border: "1px solid #e2e8f0", margin: "0 0 12px 0" }}>
                Model: <strong>{prediction?.model_architecture || result?.model || "MobileNetV2 (PlantVillage 38 classes)"}</strong>. Advisory screening only — verify with your RSK officer before spraying pesticides.
              </p>

              {prediction ? (
                isHeuristicMode ? (
                  <div>
                    <div
                      role="alert"
                      style={{
                        background: "#fef2f2",
                        border: "1px solid #fecaca",
                        color: "#991b1b",
                        padding: "14px",
                        borderRadius: "8px",
                        marginBottom: "12px",
                        display: "flex",
                        gap: "10px",
                        alignItems: "flex-start"
                      }}
                    >
                      <ShieldAlert size={20} color="#dc2626" aria-hidden="true" style={{ flexShrink: 0, marginTop: "2px" }} />
                      <div>
                        <strong style={{ display: "block", marginBottom: "4px" }}>
                          {result?.warning || prediction.warning || "Model unavailable: this is a rough colour check, not a diagnosis. Consult the nearest RSK/KVK officer."}
                        </strong>
                        <span style={{ fontSize: "12px" }}>
                          {isNonLeafMode
                            ? "Please take a well-lit close-up photo where the crop leaf fills most of the frame."
                            : "Automated disease classification and confidence scores are hidden because no reliable diagnosis could be made."}
                        </span>
                      </div>
                    </div>

                    {prediction.leaf_validation && (
                      <div style={{ background: "#f8fafc", padding: "10px", borderRadius: "8px", marginBottom: "10px", fontSize: "12px" }}>
                        <span>Leaf foliage coverage: {prediction.leaf_validation.green_percent}% green · {prediction.leaf_validation.leaf_tone_percent}% leaf tones</span>
                      </div>
                    )}

                    {visualMetrics && (
                      <div style={{ background: "#f8fafc", padding: "10px", borderRadius: "8px", marginBottom: "10px", fontSize: "12px" }}>
                        <span>Observed pixel share — Green: {visualMetrics.healthy_tissue_percent}% · Yellowish: {visualMetrics.chlorosis_percent}% · Brown/Dark: {visualMetrics.necrosis_percent}%</span>
                      </div>
                    )}

                    {!isNonLeafMode && Array.isArray(result?.cropPathologyReference) && result.cropPathologyReference.length > 0 && (
                      <div style={{ background: "#f0fdf4", border: "1px solid #bbf7d0", padding: "12px", borderRadius: "8px", marginBottom: "10px" }}>
                        <strong style={{ display: "block", fontSize: "12.5px", color: "#166534", marginBottom: "6px" }}>
                          Common ICAR Pathologies to Visually Check for {crop}:
                        </strong>
                        <ul style={{ margin: "0 0 8px 18px", padding: 0, fontSize: "12px", color: "#1e293b" }}>
                          {result.cropPathologyReference.slice(0, 3).map((ref) => (
                            <li key={ref.name} style={{ marginBottom: "4px" }}>
                              <strong>{ref.name}</strong> ({ref.type}) — {ref.symptoms?.[0]}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    <button
                      type="button"
                      className="secondary-button"
                      onClick={() => setActiveTab("symptoms")}
                    >
                      Switch to Symptom Diagnostic Matrix
                    </button>
                  </div>
                ) : (
                  <div>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
                      <span style={{ fontWeight: 700, color: prediction.is_healthy ? "#15803d" : "#b91c1c" }}>
                        {prediction.is_healthy ? "Healthy Foliage" : `${prediction.pathogen_type || "Pathogen"} Detected`}
                      </span>
                      {prediction.confidence_percent != null && (
                        <strong>{prediction.confidence_percent}% Confidence</strong>
                      )}
                    </div>
                    {prediction.prediction && (
                      <h2 style={{ margin: "0 0 6px 0", fontSize: "1.2rem" }}>{prediction.prediction}</h2>
                    )}

                    {visualMetrics && (
                      <div style={{ background: "#f8fafc", padding: "10px", borderRadius: "8px", marginBottom: "10px", fontSize: "12px" }}>
                        <span>Healthy: {visualMetrics.healthy_tissue_percent}% · Chlorosis: {visualMetrics.chlorosis_percent}% · Necrosis: {visualMetrics.necrosis_percent}%</span>
                      </div>
                    )}

                    {prediction.crop_mismatch_warning && (
                      <div style={{ background: "#fffbeb", border: "1px solid #fcd34d", color: "#92400e", padding: "8px 10px", borderRadius: "6px", marginBottom: "10px", fontSize: "12px" }}>
                        {prediction.crop_mismatch_warning}
                      </div>
                    )}

                    {Array.isArray(prediction.symptoms || result?.symptoms) && (prediction.symptoms || result?.symptoms || []).length > 0 && (
                      <p style={{ fontSize: "12px" }}>
                        <strong>Observed Pattern:</strong> {(prediction.symptoms || result?.symptoms || []).join(" · ")}
                      </p>
                    )}

                    {(prediction.cultural_management || result?.verifiedIcarAdvisory?.culturalManagement) && (
                      <p style={{ fontSize: "12px" }}>
                        <strong>1. Cultural:</strong> {prediction.cultural_management || result?.verifiedIcarAdvisory?.culturalManagement}
                      </p>
                    )}
                    {(prediction.biological_control || result?.verifiedIcarAdvisory?.biologicalControl) && (
                      <p style={{ fontSize: "12px" }}>
                        <strong>2. Biological:</strong> {prediction.biological_control || result?.verifiedIcarAdvisory?.biologicalControl}
                      </p>
                    )}
                    {(prediction.chemical_control || result?.verifiedIcarAdvisory?.chemicalControl) && (
                      <p style={{ fontSize: "12px" }}>
                        <strong>3. CIBRC Chemical:</strong> {prediction.chemical_control || result?.verifiedIcarAdvisory?.chemicalControl}
                      </p>
                    )}
                    {prediction.recommendation && !prediction.cultural_management && (
                      <p style={{ fontSize: "12px" }}><strong>Recommendation:</strong> {prediction.recommendation}</p>
                    )}

                    {Array.isArray(result?.results) && result.results.length > 1 && (
                      <div style={{ marginTop: "8px", padding: "8px 10px", background: "#f8fafc", borderRadius: "6px", fontSize: "11.5px", color: "#475569" }}>
                        <strong>Top Model Matches: </strong>
                        {result.results.slice(0, 3).map((m) => `${m.name} (${m.score_percent ?? Math.round((m.score || 0) * 100)}%)`).join(" · ")}
                      </div>
                    )}
                  </div>
                )
              ) : (
                <div style={{ textAlign: "center", padding: "28px 16px", color: "#64748b" }}>
                  <ScanSearch size={36} color="#94a3b8" aria-hidden="true" />
                  <p style={{ fontSize: "13px" }}>Upload a leaf photograph to start screening.</p>
                </div>
              )}
            </div>
          </div>
        ) : (
          <SymptomDiagnosisPanel
            crop={crop}
            setCrop={setCrop}
            plantPart={plantPart}
            setPlantPart={setPlantPart}
            selectedSymptoms={selectedSymptoms}
            toggleSymptom={toggleSymptom}
            symptomError={symptomError}
            symptomLoading={symptomLoading}
            symptomResults={symptomResults}
            onSubmit={handleSymptomDiagnostic}
            voiceButton={(
              <VoiceInputButton
                ariaLabel="Speak crop symptom"
                onTranscript={(spoken) => {
                  const text = spoken.toLowerCase();
                  const keywords = [
                    { match: ["ring", "halo", "target"], chip: "Target rings on leaves / concentric halos" },
                    { match: ["water", "dark", "lesion"], chip: "Water-soaked dark lesions" },
                    { match: ["white", "mold", "downy"], chip: "Downy white or grey mold on leaf underside" },
                    { match: ["curl", "cup"], chip: "Upward curling and cupping of leaflets" },
                    { match: ["diamond", "spindle", "blast"], chip: "Spindle / diamond-shaped spots with grey center" },
                    { match: ["hole", "pod", "boll", "borer"], chip: "Circular holes bored in pods / bolls with frass" },
                    { match: ["rust", "orange", "powder"], chip: "Yellow-orange powdery pustules (rust)" },
                    { match: ["dead heart", "stem", "shoot"], chip: "Dead heart in stem / central shoot drying" },
                    { match: ["wilt", "droop", "dry"], chip: "Gradual wilting from bottom leaves" },
                    { match: ["yellow", "hopper"], chip: "Circular yellowing patches / hopperburn" }
                  ];
                  const hit = keywords.find((k) => k.match.some((w) => text.includes(w)));
                  if (hit && !selectedSymptoms.includes(hit.chip)) {
                    toggleSymptom(hit.chip);
                  } else if (!selectedSymptoms.includes(spoken)) {
                    toggleSymptom(spoken);
                  }
                }}
              />
            )}
          />
        )}

        <div className="panel">
          <h3 style={{ margin: "0 0 8px 0", fontSize: "14px", color: "#166534" }}>Recent Disease Checks</h3>
          {history.length === 0 ? (
            <p style={{ margin: 0, fontSize: "12px", color: "#64748b" }}>No previous disease checks yet.</p>
          ) : (
            <ul className="module-bullets" style={{ margin: 0, fontSize: "12px" }}>
              {history.slice(0, 4).map((item, idx) => (
                <li key={item._id || item.id || idx}>
                  <strong>
                    {item.mode === "heuristic" || item.is_diagnosis === false
                      ? "Rough colour check (not a diagnosis)"
                      : item.results?.[0]?.name || item.prediction?.prediction || "Recorded check"}
                  </strong> — {item.crop || "Crop"} ({new Date(item.createdAt || item.analysisTime).toLocaleDateString()})
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </ModuleLayout>
  );
}
