import { useEffect, useState } from "react";
import { AlertCircle, FlaskConical, Search } from "lucide-react";
import api from "../../services/api";
import ModuleLayout from "../../components/ModuleLayout";
import SourceBadge from "../../components/SourceBadge";
import { CardSkeleton } from "../../components/SkeletonLoader";
import { useLanguage } from "../../utils/LanguageContext";
import { getActiveCropName, hasExplicitActiveCrop, matchCropFromOptions } from "../../utils/activeCrop";
import { getSavedModulePrefs, persistModuleChanges } from "../../utils/userPreferences";

const CROPS = ["", "Rice", "Cotton", "Maize", "Chickpea", "Groundnut", "Sugarcane", "Soybean", "Pigeonpea"];
const SOIL_TYPES = ["", "Black Soil", "Red Loamy Soil", "Alluvial Soil", "Sandy Loam"];

export default function Fertilizer({ farm }) {
  const { tx } = useLanguage();
  const [savedFertilizerPrefs] = useState(() => getSavedModulePrefs("fertilizer"));
  const [crop, setCrop] = useState(() => {
    const savedCrop = savedFertilizerPrefs?.crop;
    const baseCrop = savedCrop !== undefined
      ? savedCrop
      : matchCropFromOptions(CROPS.filter(Boolean), getActiveCropName(farm), "Rice");
    return hasExplicitActiveCrop(farm)
      ? matchCropFromOptions(CROPS.filter(Boolean), getActiveCropName(farm), baseCrop)
      : baseCrop;
  });
  const [soilType, setSoilType] = useState(() => (
    savedFertilizerPrefs?.soilType !== undefined ? savedFertilizerPrefs.soilType : (farm?.soilType || "")
  ));
  const [district, setDistrict] = useState(() => (
    savedFertilizerPrefs?.district !== undefined ? savedFertilizerPrefs.district : (farm?.district || "Raichur")
  ));
  const [initialPrefSnapshot] = useState(() => JSON.stringify({ crop, soilType, district }));
  const [rows, setRows] = useState([]);
  const [source, setSource] = useState("official_dataset");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    const params = { limit: 25 };
    if (crop) params.crop = crop;
    if (soilType) params.soilType = soilType;
    if (district) params.district = district;

    api.get("/datasets/fertilizer", { params })
      .then((res) => {
        if (!active) return;
        setRows(Array.isArray(res.data?.data) ? res.data.data : []);
        setSource(res.data?.source || "official_dataset");
      })
      .catch((err) => {
        if (active) setError(err.response?.data?.message || "Could not load fertilizer dataset.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [crop, soilType, district]);

  useEffect(() => {
    persistModuleChanges("fertilizer", { crop, soilType, district }, initialPrefSnapshot);
  }, [crop, soilType, district, initialPrefSnapshot]);

  return (
    <ModuleLayout
      title="Fertilizer & STCR Schedule"
      subtitle="ICAR Soil Test Crop Response (STCR) & UAS Raichur basal and split top-dressing fertilizer schedules."
      icon={FlaskConical}
    >
      <section className="panel" style={{ marginBottom: "18px" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "8px", marginBottom: "12px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <Search size={18} color="#15803d" />
            <h3 style={{ margin: 0 }}>{tx("Filter Crop & Soil Schedule", "ಬೆಳೆ ಮತ್ತು ಮಣ್ಣಿನ ವೇಳಾಪಟ್ಟಿ ಫಿಲ್ಟರ್ ಮಾಡಿ", "फसल और मिट्टी सारणी फ़िल्टर करें")}</h3>
          </div>
          <SourceBadge source={source} />
        </div>

        <div className="form-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "12px" }}>
          <label>
            {tx("Crop", "ಬೆಳೆ", "फसल")}
            <select value={crop} onChange={(e) => setCrop(e.target.value)}>
              {CROPS.map((c) => <option key={c || "all"} value={c}>{c || tx("All crops", "ಎಲ್ಲಾ ಬೆಳೆಗಳು", "सभी फसलें")}</option>)}
            </select>
          </label>
          <label>
            {tx("Soil Type", "ಮಣ್ಣಿನ ವಿಧ", "मिट्टी का प्रकार")}
            <select value={soilType} onChange={(e) => setSoilType(e.target.value)}>
              {SOIL_TYPES.map((s) => <option key={s || "all"} value={s}>{s || tx("All soils", "ಎಲ್ಲಾ ಮಣ್ಣುಗಳು", "सभी मिट्टी")}</option>)}
            </select>
          </label>
          <label>
            {tx("District", "ಜಿಲ್ಲೆ", "जिला")}
            <input type="text" value={district} onChange={(e) => setDistrict(e.target.value)} placeholder="e.g. Raichur" />
          </label>
        </div>
      </section>

      <section className="panel">
        <h3 style={{ marginTop: 0 }}>{tx("Recommended Fertilizer Schedules", "ಶಿಫಾರಸು ಮಾಡಿದ ಗೊಬ್ಬರ ವೇಳಾಪಟ್ಟಿ", "अनुशंसित उर्वरक सारणी")} ({rows.length})</h3>
        {loading ? (
          <CardSkeleton lines={4} />
        ) : error ? (
          <p role="alert" style={{ color: "#991b1b", display: "flex", alignItems: "center", gap: "6px" }}>
            <AlertCircle size={16} /> {error}
          </p>
        ) : rows.length === 0 ? (
          <p className="twin-muted">{tx("No fertilizer schedules matched these filters. Try clearing soil type or district.", "ಈ ಫಿಲ್ಟರ್‌ಗಳಿಗೆ ಯಾವುದೇ ಗೊಬ್ಬರ ವೇಳಾಪಟ್ಟಿ ಕಂಡುಬಂದಿಲ್ಲ.", "इन फ़िल्टर के लिए कोई उर्वरक सारणी नहीं मिली।")}</p>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "13px" }}>
              <thead>
                <tr style={{ background: "#f0fdf4", textAlign: "left" }}>
                  <th style={{ padding: "8px" }}>{tx("Crop", "ಬೆಳೆ", "फसल")}</th>
                  <th style={{ padding: "8px" }}>{tx("Soil Type", "ಮಣ್ಣಿನ ವಿಧ", "मिट्टी का प्रकार")}</th>
                  <th style={{ padding: "8px" }}>{tx("Stage", "ಹಂತ", "चरण")}</th>
                  <th style={{ padding: "8px" }}>{tx("N-P-K Dose", "ಎನ್-ಪಿ-ಕೆ ಪ್ರಮಾಣ", "एन-पी-के मात्रा")}</th>
                  <th style={{ padding: "8px" }}>{tx("Guidance", "ಮಾರ್ಗದರ್ಶನ", "मार्गदर्शन")}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row, idx) => (
                  <tr key={row._id || idx} style={{ borderBottom: "1px solid #e2e8f0" }}>
                    <td style={{ padding: "8px", fontWeight: 600 }}>{row.crop || row.Crop || "—"}</td>
                    <td style={{ padding: "8px" }}>{row.soilType || row.Soil_Type || "General"}</td>
                    <td style={{ padding: "8px" }}>{row.growthStage || row.Stage || "Basal / Split"}</td>
                    <td style={{ padding: "8px" }}>{row.npkRatio || row.Fertilizer_Name || row.dose || "See guide"}</td>
                    <td style={{ padding: "8px", color: "#475569" }}>{row.applicationNote || row.notes || row.Dosage || "Apply in split doses with soil moisture"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </ModuleLayout>
  );
}
