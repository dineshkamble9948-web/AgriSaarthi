import { useEffect, useState } from "react";
import { AlertCircle, Droplets, RefreshCw, Sprout } from "lucide-react";
import api from "../../services/api";
import ModuleLayout from "../../components/ModuleLayout";
import SourceBadge from "../../components/SourceBadge";
import { CardSkeleton } from "../../components/SkeletonLoader";
import { useLanguage } from "../../utils/LanguageContext";

export default function Irrigation({ farm }) {
  const { tx } = useLanguage();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    if (!farm?._id) {
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    setError("");
    api.get(`/farms/${farm._id}/irrigation`)
      .then((res) => {
        if (active) setData(res.data);
      })
      .catch((err) => {
        if (active) setError(err.response?.data?.message || "Could not load irrigation guidance.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [farm?._id, refreshTick]);

  const guidance = data?.guidance || {};
  const waterModel = guidance?.agronomicWaterModel || {};

  return (
    <ModuleLayout
      title="Smart Irrigation"
      subtitle="FAO-56 crop evapotranspiration coefficients (Kc), forecast rainfall deferral, and stage-specific water guidance."
      icon={Droplets}
    >
      {!farm?._id ? (
        <section className="panel">
          <p className="twin-muted">{tx("Complete your farm setup to compute plot-level FAO-56 irrigation guidance.", "ನೀರಾವರಿ ಸಲಹೆ ಪಡೆಯಲು ನಿಮ್ಮ ಜಮೀನಿನ ವಿವರಗಳನ್ನು ಪೂರ್ಣಗೊಳಿಸಿ.", "सिंचाई सलाह पाने के लिए अपने खेत की जानकारी पूरी करें।")}</p>
        </section>
      ) : loading ? (
        <CardSkeleton lines={4} />
      ) : error ? (
        <section className="panel" role="alert">
          <p style={{ display: "flex", alignItems: "center", gap: "8px", color: "#991b1b", margin: "0 0 10px" }}>
            <AlertCircle size={18} />
            <span>{error}</span>
          </p>
          <button type="button" className="secondary-button" onClick={() => setRefreshTick((n) => n + 1)}>
            <RefreshCw size={15} /> {tx("Retry", "ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ", "पुनः प्रयास करें")}
          </button>
        </section>
      ) : (
        <div style={{ display: "grid", gap: "18px" }}>
          <section className="panel" style={{ borderLeft: "4px solid #0284c7" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px", flexWrap: "wrap", marginBottom: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                <Droplets size={20} color="#0284c7" />
                <h2 style={{ margin: 0, fontSize: "18px" }}>{tx("Irrigation Advisory", "ನೀರಾವರಿ ಸಲಹೆ", "सिंचाई सलाह")}</h2>
                <SourceBadge source={data?.source || "official_dataset"} />
              </div>
              <button type="button" className="secondary-button" onClick={() => setRefreshTick((n) => n + 1)}>
                <RefreshCw size={14} /> {tx("Refresh", "ನವೀಕರಿಸಿ", "ताज़ा करें")}
              </button>
            </div>
            <p style={{ margin: "0 0 8px", fontSize: "15px", fontWeight: 600, color: "#0f172a" }}>
              {guidance.recommendation}
            </p>
            <p style={{ margin: 0, fontSize: "13px", color: "#475569" }}>
              <strong>{tx("Recommended timing:", "ಶಿಫಾರಸು ಸಮಯ:", "अनुशंसित समय:")}</strong> {guidance.recommendedTiming}
            </p>
          </section>

          <section className="panel">
            <h3 style={{ marginTop: 0, display: "flex", alignItems: "center", gap: "8px" }}>
              <Sprout size={18} color="#16a34a" /> {tx("FAO-56 & ICAR-IIWM Parameters", "FAO-56 ಮತ್ತು ICAR-IIWM ಮಾನದಂಡಗಳು", "FAO-56 और ICAR-IIWM पैरामीटर")}
            </h3>
            <div className="twin-soil-values">
              <div>
                <span>{tx("Crop Coefficient (Kc)", "ಬೆಳೆ ಗುಣಾಂಕ (Kc)", "फसल गुणांक (Kc)")}</span>
                <strong>{waterModel.cropCoefficientKc ?? "—"}</strong>
              </div>
              <div>
                <span>{tx("Active Crop & Stage", "ಸಕ್ರಿಯ ಬೆಳೆ ಮತ್ತು ಹಂತ", "सक्रिय फसल और चरण")}</span>
                <strong>{[guidance.crop, guidance.growthStage].filter(Boolean).join(" · ") || tx("Not logged", "ದಾಖಲಾಗಿಲ್ಲ", "दर्ज नहीं")}</strong>
              </div>
              <div>
                <span>{tx("Seasonal Demand", "ಋತುಮಾನ ನೀರಿನ ಅಗತ್ಯ", "मौसमी पानी की मांग")}</span>
                <strong>{waterModel.totalSeasonalWaterDemand || "—"}</strong>
              </div>
              <div>
                <span>{tx("Forecast Rain (24h)", "ಮುಂದಿನ ೨೪ ಗಂಟೆಯ ಮಳೆ", "अगले 24 घंटे की बारिश")}</span>
                <strong>{guidance.rainfallNext24HoursMm != null ? `${guidance.rainfallNext24HoursMm} mm` : "—"}</strong>
              </div>
            </div>
            {waterModel.scientificPractice && (
              <p style={{ marginTop: "14px", fontSize: "13px", color: "#334155", background: "#f0f9ff", padding: "12px", borderRadius: "8px", border: "1px solid #bae6fd" }}>
                <strong>{tx("Agronomic Practice:", "ಕೃಷಿ ಪದ್ಧತಿ:", "कृषि पद्धति:")}</strong> {waterModel.scientificPractice}
              </p>
            )}
          </section>

          {Array.isArray(guidance.evidence) && guidance.evidence.length > 0 && (
            <section className="panel">
              <h3 style={{ marginTop: 0 }}>{tx("Supporting Evidence", "ಪೋಷಕ ಪುರಾವೆಗಳು", "सहायक प्रमाण")}</h3>
              <ul style={{ margin: 0, paddingLeft: "18px", display: "grid", gap: "6px", fontSize: "13px", color: "#334155" }}>
                {guidance.evidence.map((item) => <li key={item}>{item}</li>)}
              </ul>
            </section>
          )}
        </div>
      )}
    </ModuleLayout>
  );
}
