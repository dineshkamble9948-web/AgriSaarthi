import { useEffect, useState } from "react";
import { CheckCircle2, Landmark, LocateFixed, Sparkles, Sprout } from "lucide-react";
import api from "../../services/api";
import ModuleLayout from "../../components/ModuleLayout";
import CropResultCards from "../../components/CropResultCards";

const KARNATAKA_DISTRICTS_LIST = [
  "Raichur", "Bengaluru Urban", "Bengaluru Rural", "Mysuru", "Belagavi",
  "Kalaburagi", "Ballari", "Vijayapura", "Dharwad", "Chitradurga",
  "Davanagere", "Mandya", "Tumakuru", "Shivamogga", "Hassan", "Udupi"
];

export default function CropRecommendation({ farm }) {
  const [districts, setDistricts] = useState(KARNATAKA_DISTRICTS_LIST);
  const [selectedDistrict, setSelectedDistrict] = useState(() => (
    farm?.district && KARNATAKA_DISTRICTS_LIST.includes(farm.district) ? farm.district : "Raichur"
  ));
  const [taluks, setTaluks] = useState(["Raichur", "Manvi", "Sindhanur", "Devadurga", "Lingsugur"]);
  const [selectedTaluk, setSelectedTaluk] = useState(() => farm?.taluk || "Raichur");
  const [season, setSeason] = useState("Kharif");
  const [dataSource, setDataSource] = useState("benchmark");
  const [micronutrients, setMicronutrients] = useState({ organic_carbon: "0.42", zinc: "0.52", boron: "0.45", sulphur: "12.0" });
  const [form, setForm] = useState({ N: "210", P: "18.5", K: "310", temperature: "27", humidity: "72", ph: "8.2", rainfall: "618" });
  const [recommendations, setRecommendations] = useState([]);
  const [enhancedResult, setEnhancedResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [detectingLocation, setDetectingLocation] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [error, setError] = useState("");
  const [isOffline, setIsOffline] = useState(false);
  const [cachedTimestamp, setCachedTimestamp] = useState(null);
  const [showAgroZones, setShowAgroZones] = useState(false);
  const [agroZones, setAgroZones] = useState([]);
  const [modelInfo, setModelInfo] = useState(null);
  const [recSource, setRecSource] = useState("ml_model");

  const fetchBenchmarkForDistrict = async (districtName, talukName) => {
    try {
      const [soilRes, rainRes] = await Promise.allSettled([
        api.get("/crops/karnataka/soil", { params: { district: districtName, taluk: talukName } }),
        api.get("/crops/karnataka/rainfall", { params: { district: districtName, taluk: talukName } })
      ]);
      const soil = soilRes.status === "fulfilled" ? soilRes.value.data?.soil : null;
      const rain = rainRes.status === "fulfilled" ? rainRes.value.data?.rainfall : null;
      if (soil) {
        setForm((prev) => ({
          ...prev,
          N: soil.nitrogen != null ? String(soil.nitrogen) : prev.N,
          P: soil.phosphorus != null ? String(soil.phosphorus) : prev.P,
          K: soil.potassium != null ? String(soil.potassium) : prev.K,
          ph: soil.ph != null ? String(soil.ph) : prev.ph
        }));
        setMicronutrients({
          organic_carbon: soil.organic_carbon_percent != null ? String(soil.organic_carbon_percent) : "0.50",
          zinc: soil.zinc_ppm != null ? String(soil.zinc_ppm) : "0.60",
          boron: soil.boron_ppm != null ? String(soil.boron_ppm) : "0.50",
          sulphur: soil.sulphur_ppm != null ? String(soil.sulphur_ppm) : "15.0"
        });
      }
      if (rain) {
        setForm((prev) => ({ ...prev, rainfall: rain.annual_rainfall_mm != null ? String(Math.round(rain.annual_rainfall_mm)) : prev.rainfall }));
      }
    } catch {
      // keep baseline values
    }
  };

  useEffect(() => {
    api.get("/crops/model-info").then((res) => res.data?.success && setModelInfo(res.data)).catch(() => {});
    api.get("/crops/karnataka/districts").then((res) => Array.isArray(res.data?.districts) && res.data.districts.length > 0 && setDistricts(res.data.districts)).catch(() => {});
    api.get("/crops/karnataka/agro-climatic-zones").then((res) => Array.isArray(res.data?.zones) && setAgroZones(res.data.zones)).catch(() => {});
  }, []);

  useEffect(() => {
    if (!selectedDistrict) return;
    api.get("/crops/karnataka/taluks", { params: { district: selectedDistrict } })
      .then((res) => {
        if (Array.isArray(res.data?.taluks) && res.data.taluks.length > 0) {
          setTaluks(res.data.taluks);
          if (!res.data.taluks.includes(selectedTaluk)) setSelectedTaluk(res.data.taluks[0]);
        }
      })
      .catch(() => {});
    if (dataSource === "benchmark") fetchBenchmarkForDistrict(selectedDistrict, selectedTaluk);
  }, [selectedDistrict]);

  useEffect(() => {
    if (dataSource === "benchmark" && selectedDistrict) fetchBenchmarkForDistrict(selectedDistrict, selectedTaluk);
  }, [selectedTaluk, dataSource]);

  const detectLocation = () => {
    if (!navigator.geolocation) {
      setError("Geolocation is not supported by your browser. Please select your district manually.");
      return;
    }
    setDetectingLocation(true);
    setStatusMessage("Acquiring GPS coordinates...");
    setError("");
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const { latitude, longitude } = position.coords;
        try {
          const res = await api.get("/auth/reverse-geocode", { params: { latitude, longitude } });
          const dist = res.data?.district;
          const matched = dist && districts.find((d) => d.toLowerCase() === dist.toLowerCase() || dist.toLowerCase().includes(d.toLowerCase()));
          if (matched) {
            setSelectedDistrict(matched);
            setStatusMessage(`Location identified: ${matched} District`);
          } else {
            setStatusMessage(`Coordinates [${latitude.toFixed(3)}, ${longitude.toFixed(3)}] detected.`);
          }
        } catch {
          setStatusMessage(`GPS [${latitude.toFixed(3)}, ${longitude.toFixed(3)}] acquired.`);
        } finally {
          setDetectingLocation(false);
        }
      },
      (geoError) => {
        setDetectingLocation(false);
        setError(geoError.message || "GPS permission denied or unavailable.");
      },
      { timeout: 10000, enableHighAccuracy: true }
    );
  };

  const getRecommendations = async (event) => {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
      const inputs = {
        N: Number(form.N), P: Number(form.P), K: Number(form.K),
        temperature: Number(form.temperature), humidity: Number(form.humidity),
        ph: Number(form.ph), rainfall: Number(form.rainfall),
        district: selectedDistrict, taluk: selectedTaluk, season,
        is_actual_soil_test: dataSource === "custom"
      };
      const response = await api.post("/crops/recommend", inputs);
      const data = response.data;
      setRecommendations(data.recommendations || []);
      setEnhancedResult(data);
      setRecSource(data.source || "ml_model");
      setIsOffline(false);
      localStorage.setItem("agrisaarthi_cached_crop_rec", JSON.stringify({ recommendations: data.recommendations || [], enhancedResult: data, timestamp: new Date().toISOString() }));
    } catch (requestError) {
      const cached = localStorage.getItem("agrisaarthi_cached_crop_rec");
      if (cached) {
        try {
          const parsed = JSON.parse(cached);
          setRecommendations(parsed.recommendations || []);
          setEnhancedResult(parsed.enhancedResult || null);
          setIsOffline(true);
          setCachedTimestamp(parsed.timestamp);
          setError("");
        } catch {
          setError(requestError.response?.data?.message || "Crop recommendation unavailable.");
        }
      } else {
        setError(requestError.response?.data?.message || "Crop recommendation unavailable.");
      }
    } finally {
      setLoading(false);
    }
  };

  const topCrops = enhancedResult?.top_three_recommendations || recommendations.map((r) => ({
    crop: r.crop,
    canonical_name: r.crop.charAt(0).toUpperCase() + r.crop.slice(1),
    suitability_score: r.score_percent || Math.round((r.score || 0) * 100),
    suitable_seasons: ["Kharif", "Rabi"],
    active_season_match: true,
    explanation: `Recommended based on Random Forest model and ${selectedDistrict} soil & rainfall conditions.`
  }));

  return (
    <ModuleLayout
      title="Crop Recommendation"
      subtitle="ML-assisted crop suitability engine aligned with Karnataka Agro-Climatic Zones and DES benchmarks."
      icon={Sprout}
    >
      <div className="module-content-grid" style={{ gap: "20px" }}>
        <form className="panel" onSubmit={getRecommendations} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "10px" }}>
            <div>
              <h3 style={{ margin: "0 0 4px 0", color: "#166534", display: "flex", alignItems: "center", gap: "8px" }}>
                <Sprout size={20} color="#16a34a" aria-hidden="true" /> Karnataka Crop Suitability Inputs
              </h3>
              <p style={{ margin: 0, fontSize: "12px", color: "#6b7280" }}>Backed by Random Forest ML + DAC&amp;FW Soil Benchmarks.</p>
            </div>
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              <button type="button" onClick={() => setShowAgroZones(!showAgroZones)} className="secondary-button">
                <Landmark size={14} aria-hidden="true" /> {showAgroZones ? "Hide Zones" : "10 Agro-Climatic Zones"}
              </button>
              <button type="button" onClick={detectLocation} disabled={detectingLocation} className="secondary-button">
                <LocateFixed size={14} aria-hidden="true" /> {detectingLocation ? "Detecting..." : "Detect Location"}
              </button>
            </div>
          </div>

          {showAgroZones && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "8px", background: "#f8fafc", padding: "12px", borderRadius: "8px", border: "1px solid #cbd5e1" }}>
              {agroZones.map((z) => (
                <button
                  key={z.id}
                  type="button"
                  onClick={() => {
                    const m = z.districts.find((d) => districts.includes(d));
                    if (m) setSelectedDistrict(m);
                  }}
                  style={{ textAlign: "left", background: z.districts.includes(selectedDistrict) ? "#f0fdf4" : "#ffffff", border: z.districts.includes(selectedDistrict) ? "2px solid #16a34a" : "1px solid #e2e8f0", borderRadius: "8px", padding: "8px 10px", cursor: "pointer" }}
                >
                  <strong style={{ fontSize: "12px", display: "block" }}>Zone {z.id}: {z.name}</strong>
                  <span style={{ fontSize: "11px", color: "#475569" }}>{z.districts.join(", ")}</span>
                </button>
              ))}
            </div>
          )}

          {statusMessage && (
            <div role="status" style={{ fontSize: "12px", color: "#15803d", background: "#f0fdf4", padding: "8px 12px", borderRadius: "6px", border: "1px solid #bbf7d0", display: "flex", alignItems: "center", gap: "6px" }}>
              <CheckCircle2 size={15} aria-hidden="true" /> {statusMessage}
            </div>
          )}

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: "10px" }}>
            <label>District
              <select value={selectedDistrict} onChange={(e) => setSelectedDistrict(e.target.value)}>
                {districts.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
            </label>
            <label>Taluk / Hobli
              <select value={selectedTaluk} onChange={(e) => setSelectedTaluk(e.target.value)}>
                {taluks.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </label>
            <label>Season
              <select value={season} onChange={(e) => setSeason(e.target.value)}>
                <option value="Kharif">Kharif</option>
                <option value="Rabi">Rabi</option>
                <option value="Summer">Summer</option>
              </select>
            </label>
          </div>

          <div style={{ display: "flex", gap: "8px" }}>
            <button type="button" onClick={() => setDataSource("benchmark")} className={dataSource === "benchmark" ? "primary-button" : "secondary-button"} style={{ flex: 1 }}>
              Use District Benchmark
            </button>
            <button type="button" onClick={() => setDataSource("custom")} className={dataSource === "custom" ? "primary-button" : "secondary-button"} style={{ flex: 1 }}>
              Enter Soil Health Card
            </button>
          </div>

          <div className="module-form-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))" }}>
            <label>Nitrogen (N kg/ha)<input type="number" step="0.1" min="0" max="200" value={form.N} onChange={(e) => setForm({ ...form, N: e.target.value })} required /></label>
            <label>Phosphorus (P kg/ha)<input type="number" step="0.1" min="0" max="200" value={form.P} onChange={(e) => setForm({ ...form, P: e.target.value })} required /></label>
            <label>Potassium (K kg/ha)<input type="number" step="0.1" min="0" max="300" value={form.K} onChange={(e) => setForm({ ...form, K: e.target.value })} required /></label>
            <label>Soil pH<input type="number" step="0.1" min="0" max="14" value={form.ph} onChange={(e) => setForm({ ...form, ph: e.target.value })} required /></label>
            <label>Rainfall (mm)<input type="number" step="1" min="0" max="5000" value={form.rainfall} onChange={(e) => setForm({ ...form, rainfall: e.target.value })} required /></label>
            <label>Temperature (°C)<input type="number" step="0.5" min="-10" max="60" value={form.temperature} onChange={(e) => setForm({ ...form, temperature: e.target.value })} required /></label>
            <label>Humidity (%)<input type="number" step="1" min="0" max="100" value={form.humidity} onChange={(e) => setForm({ ...form, humidity: e.target.value })} required /></label>
          </div>

          <div style={{ fontSize: "11px", color: "#475569", background: "#f8fafc", padding: "8px 12px", borderRadius: "6px" }}>
            Micronutrients ({selectedDistrict}): OC {micronutrients.organic_carbon}% · Zn {micronutrients.zinc} ppm · B {micronutrients.boron} ppm · S {micronutrients.sulphur} ppm
          </div>

          <button type="submit" className="primary-button" disabled={loading}>
            <Sparkles size={16} aria-hidden="true" />
            {loading ? "Evaluating ML & agronomic models..." : "Get Location-Aware Crop Recommendations"}
          </button>
        </form>

        <CropResultCards
          recommendations={recommendations}
          topCrops={topCrops}
          enhancedResult={enhancedResult}
          season={season}
          selectedDistrict={selectedDistrict}
          soilDeficiencies={enhancedResult?.soil_health_deficiencies || []}
          soilAdvisories={enhancedResult?.soil_management_suggestions || []}
          isOffline={isOffline}
          cachedTimestamp={cachedTimestamp}
          error={error}
          modelInfo={modelInfo}
          recSource={recSource}
        />
      </div>
    </ModuleLayout>
  );
}
