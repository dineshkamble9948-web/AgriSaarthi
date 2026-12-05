import { useEffect, useState } from "react";
import { AlertCircle, FlaskConical, Search } from "lucide-react";
import api from "../../services/api";
import ModuleLayout from "../../components/ModuleLayout";
import SourceBadge from "../../components/SourceBadge";
import { CardSkeleton } from "../../components/SkeletonLoader";

const CROPS = ["", "Rice", "Cotton", "Maize", "Chickpea", "Groundnut", "Sugarcane", "Soybean", "Pigeonpea"];
const SOIL_TYPES = ["", "Black Soil", "Red Loamy Soil", "Alluvial Soil", "Sandy Loam"];

export default function Fertilizer({ farm }) {
  const [crop, setCrop] = useState(farm?.primaryCrop || "Rice");
  const [soilType, setSoilType] = useState(farm?.soilType || "");
  const [district, setDistrict] = useState(farm?.district || "Raichur");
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
            <h3 style={{ margin: 0 }}>Filter Crop &amp; Soil Schedule</h3>
          </div>
          <SourceBadge source={source} />
        </div>

        <div className="form-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "12px" }}>
          <label>
            Crop
            <select value={crop} onChange={(e) => setCrop(e.target.value)}>
              {CROPS.map((c) => <option key={c || "all"} value={c}>{c || "All crops"}</option>)}
            </select>
          </label>
          <label>
            Soil Type
            <select value={soilType} onChange={(e) => setSoilType(e.target.value)}>
              {SOIL_TYPES.map((s) => <option key={s || "all"} value={s}>{s || "All soils"}</option>)}
            </select>
          </label>
          <label>
            District
            <input type="text" value={district} onChange={(e) => setDistrict(e.target.value)} placeholder="e.g. Raichur" />
          </label>
        </div>
      </section>

      <section className="panel">
        <h3 style={{ marginTop: 0 }}>Recommended Fertilizer Schedules ({rows.length})</h3>
        {loading ? (
          <CardSkeleton lines={4} />
        ) : error ? (
          <p role="alert" style={{ color: "#991b1b", display: "flex", alignItems: "center", gap: "6px" }}>
            <AlertCircle size={16} /> {error}
          </p>
        ) : rows.length === 0 ? (
          <p className="twin-muted">No fertilizer schedules matched these filters. Try clearing soil type or district.</p>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "13px" }}>
              <thead>
                <tr style={{ background: "#f0fdf4", textAlign: "left" }}>
                  <th style={{ padding: "8px" }}>Crop</th>
                  <th style={{ padding: "8px" }}>Soil Type</th>
                  <th style={{ padding: "8px" }}>Stage</th>
                  <th style={{ padding: "8px" }}>N-P-K Dose</th>
                  <th style={{ padding: "8px" }}>Guidance</th>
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
