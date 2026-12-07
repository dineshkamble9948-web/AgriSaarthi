import { useEffect, useState } from "react";
import { Droplets, FlaskConical, Lightbulb, ShieldAlert, Sprout, TrendingUp } from "lucide-react";
import api from "../../services/api";
import ModuleLayout from "../../components/ModuleLayout";
import SourceBadge from "../../components/SourceBadge";
import { CardSkeleton } from "../../components/SkeletonLoader";
import { useLanguage } from "../../utils/LanguageContext";

export default function NextBestAction({ farm }) {
  const { tx } = useLanguage();
  const [actions, setActions] = useState([]);
  const [meta, setMeta] = useState({ district: "", activeCrop: "", source: "official_dataset" });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    api.get("/actions/next", { params: farm?._id ? { farmId: farm._id } : {} })
      .then((res) => {
        if (!active) return;
        setActions(Array.isArray(res.data?.actions) ? res.data.actions : []);
        setMeta({
          district: res.data?.district || farm?.district || "Raichur",
          activeCrop: res.data?.activeCrop || "",
          source: res.data?.source || "official_dataset"
        });
      })
      .catch((err) => {
        if (active) setError(err.response?.data?.message || "Could not load action recommendations.");
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [farm?._id, farm?.district, refreshKey]);

  const iconForCategory = (category = "") => {
    const c = category.toLowerCase();
    if (c.includes("irrigation")) return Droplets;
    if (c.includes("protection") || c.includes("disease")) return ShieldAlert;
    if (c.includes("market")) return TrendingUp;
    if (c.includes("soil")) return FlaskConical;
    return Sprout;
  };

  return (
    <ModuleLayout
      title="Next Best Action"
      subtitle="Deterministic daily farm decisions ranked from weather, soil, crop lifecycle, disease risk, and market prices."
      icon={Lightbulb}
    >
      <div className="next-action-dashboard">
        <section className="panel next-action-toolbar">
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
              <h3 style={{ margin: 0 }}>{tx("Next-Best-Action Decision Engine", "ಮುಂದಿನ ಅತ್ಯುತ್ತಮ ಕ್ರಮ ನಿರ್ಧಾರ ವ್ಯವಸ್ಥೆ", "अगला सर्वोत्तम कदम निर्णय इंजन")}</h3>
              <SourceBadge source={meta.source} />
            </div>
            <p>{tx("Ranked recommendations with explicit supporting evidence for", "ಪ್ರಮುಖ ಶಿಫಾರಸುಗಳು ಮತ್ತು ಆಧಾರಗಳು:", "सहायक प्रमाणों के साथ क्रमबद्ध सुझाव:")} {[farm?.farmName, meta.district].filter(Boolean).join(" · ")}.</p>
          </div>
          <button className="secondary-button" type="button" onClick={() => setRefreshKey((k) => k + 1)} disabled={loading}>
            {loading ? tx("Refreshing...", "ನವೀಕರಿಸಲಾಗುತ್ತಿದೆ...", "ताज़ा हो रहा है...") : tx("Refresh signals", "ಸಲಹೆಗಳನ್ನು ನವೀಕರಿಸಿ", "सलाह ताज़ा करें")}
          </button>
        </section>

        {error && (
          <div className="risk-box" role="alert">
            <ShieldAlert size={18} aria-hidden="true" />
            <div><strong>{tx("Action engine unavailable", "ಕ್ರಮ ವ್ಯವಸ್ಥೆ ಲಭ್ಯವಿಲ್ಲ", "एक्शन इंजन उपलब्ध नहीं")}</strong><p>{error}</p></div>
          </div>
        )}

        <section className="panel next-action-plan">
          {loading ? (
            <CardSkeleton lines={4} />
          ) : actions.length === 0 ? (
            <p style={{ margin: 0, color: "#475569" }} role="status">
              {tx("No urgent actions triggered right now for", "ಈಗ ತಕ್ಷಣದ ತುರ್ತು ಕ್ರಮಗಳಿಲ್ಲ:", "अभी कोई तत्काल कार्य नहीं है:")} {[farm?.farmName, meta.district].filter(Boolean).join(" · ")}. {tx("Add soil or crop-cycle details to unlock deeper guidance.", "ಹೆಚ್ಚಿನ ಸಲಹೆಗಾಗಿ ಮಣ್ಣು ಅಥವಾ ಬೆಳೆ ವಿವರಗಳನ್ನು ಸೇರಿಸಿ.", "अधिक मार्गदर्शन के लिए मिट्टी या फसल चक्र जोड़ें।")}
            </p>
          ) : (
          <div className="next-action-list">
            {actions.map((action) => {
              const Icon = iconForCategory(action.category);
              return (
                <article className="next-action-card" key={action.id || action.title}>
                  <div className="next-action-icon"><Icon size={20} aria-hidden="true" /></div>
                  <div className="next-action-copy" style={{ width: "100%" }}>
                    <div className="next-action-card-heading">
                      <strong>{action.title}</strong>
                      <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
                        <SourceBadge source={action.source || "official_dataset"} />
                        <span className={`next-action-priority priority-${String(action.priority || "medium").toLowerCase()}`}>
                          {action.priority}
                        </span>
                      </div>
                    </div>
                    <p>{action.reason}</p>
                    {Array.isArray(action.evidence) && action.evidence.length > 0 && (
                      <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginTop: "4px", marginBottom: "4px" }}>
                        {action.evidence.map((ev, idx) => (
                          <span key={idx} style={{ fontSize: "11px", background: "#f1f5f9", color: "#334155", padding: "2px 8px", borderRadius: "6px" }}>
                            {ev}
                          </span>
                        ))}
                      </div>
                    )}
                    <small>{action.dueBy} · Category: {action.category}</small>
                  </div>
                </article>
              );
            })}
          </div>
          )}
        </section>
      </div>
    </ModuleLayout>
  );
}
