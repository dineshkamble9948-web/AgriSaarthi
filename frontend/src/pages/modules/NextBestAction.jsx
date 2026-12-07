import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  CheckCircle2,
  CloudSun,
  Droplets,
  FlaskConical,
  Lightbulb,
  RefreshCw,
  ShieldAlert,
  Sprout,
  TrendingUp
} from "lucide-react";
import api from "../../services/api";
import ModuleLayout from "../../components/ModuleLayout";
import SourceBadge from "../../components/SourceBadge";
import { CardSkeleton } from "../../components/SkeletonLoader";
import { useLanguage } from "../../utils/LanguageContext";

const ACTION_TARGET_BY_CATEGORY = {
  irrigation: { path: "/irrigation", label: "Open Smart Irrigation" },
  protection: { path: "/disease", label: "Open Disease Detection" },
  disease: { path: "/disease", label: "Open Disease Detection" },
  soil: { path: "/soil", label: "Open Fertilizer & Soil" },
  market: { path: "/market", label: "Open Market Prices" },
  lifecycle: { path: "/calendar", label: "Open Crop Farming Process" },
  profile: { path: "/digital-twin", label: "Update Farm Location" },
  records: { path: "/farm-history", label: "Open Farm History" }
};

const ACTION_LABEL_TRANSLATIONS = {
  "Open Smart Irrigation": ["ಸ್ಮಾರ್ಟ್ ನೀರಾವರಿ ತೆರೆಯಿರಿ", "स्मार्ट सिंचाई खोलें"],
  "Open Disease Detection": ["ರೋಗ ಪತ್ತೆ ತೆರೆಯಿರಿ", "रोग पहचान खोलें"],
  "Open Fertilizer & Soil": ["ಗೊಬ್ಬರ ಮತ್ತು ಮಣ್ಣು ತೆರೆಯಿರಿ", "उर्वरक और मिट्टी खोलें"],
  "Open Crop Farming Process": ["ಬೆಳೆ ಕೃಷಿ ಪ್ರಕ್ರಿಯೆ ತೆರೆಯಿರಿ", "फसल खेती प्रक्रिया खोलें"],
  "Add Crop Cycle": ["ಬೆಳೆ ಚಕ್ರ ಸೇರಿಸಿ", "फसल चक्र जोड़ें"],
  "Open Market Prices": ["ಮಾರುಕಟ್ಟೆ ದರ ತೆರೆಯಿರಿ", "मंडी भाव खोलें"],
  "Update Farm Location": ["ಜಮೀನು ಸ್ಥಳ ನವೀಕರಿಸಿ", "खेत स्थान अपडेट करें"],
  "Open Farm History": ["ಕೃಷಿ ಇತಿಹಾಸ ತೆರೆಯಿರಿ", "खेत इतिहास खोलें"],
  "Open Digital Twin": ["ಡಿಜಿಟಲ್ ಟ್ವಿನ್ ತೆರೆಯಿರಿ", "डिजिटल ट्विन खोलें"]
};

function resolveActionTarget(action) {
  if (action?.actionPath) {
    return { path: action.actionPath, label: action.actionLabel || "Open Module" };
  }
  const cat = String(action?.category || "").toLowerCase();
  const key = Object.keys(ACTION_TARGET_BY_CATEGORY).find((k) => cat.includes(k));
  return key ? ACTION_TARGET_BY_CATEGORY[key] : { path: "/digital-twin", label: "Open Digital Twin" };
}

export default function NextBestAction({ farm }) {
  const { tx } = useLanguage();
  const [actions, setActions] = useState([]);
  const [signals, setSignals] = useState(null);
  const [meta, setMeta] = useState({ district: "", activeCrop: "", source: "official_dataset" });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  const storageKey = `agrisaarthi_done_actions_${farm?._id || "default"}_${new Date().toISOString().slice(0, 10)}`;
  const [completedIds, setCompletedIds] = useState(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const toggleActionDone = (actionId) => {
    setCompletedIds((prev) => {
      const next = prev.includes(actionId)
        ? prev.filter((id) => id !== actionId)
        : [...prev, actionId];
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  };

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    api.get("/actions/next", { params: farm?._id ? { farmId: farm._id } : {} })
      .then((res) => {
        if (!active) return;
        setActions(Array.isArray(res.data?.actions) ? res.data.actions : []);
        setSignals(res.data?.signals || null);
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

  const doneCount = actions.filter((a) => completedIds.includes(a.id || a.title)).length;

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
            <p>{tx("Ranked recommendations with explicit supporting evidence for", "ಪ್ರಮುಖ ಶಿಫಾರಸುಗಳು ಮತ್ತು ಆಧಾರಗಳು:", "सहायक प्रमाणों के साथ क्रमबद्ध सुझाव:")} {[farm?.farmName, meta.district, meta.activeCrop].filter(Boolean).join(" · ")}.</p>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
            {actions.length > 0 && (
              <span style={{ fontSize: "12px", fontWeight: 700, color: "#15803d", background: "#dcfce7", padding: "5px 10px", borderRadius: "999px" }}>
                {doneCount}/{actions.length} {tx("completed today", "ಇಂದು ಪೂರ್ಣಗೊಂಡಿವೆ", "आज पूर्ण")}
              </span>
            )}
            <button className="secondary-button" type="button" onClick={() => setRefreshKey((k) => k + 1)} disabled={loading} style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
              <RefreshCw size={14} className={loading ? "twin-spin" : ""} />
              {loading ? tx("Refreshing...", "ನವೀಕರಿಸಲಾಗುತ್ತಿದೆ...", "ताज़ा हो रहा है...") : tx("Refresh signals", "ಸಲಹೆಗಳನ್ನು ನವೀಕರಿಸಿ", "सलाह ताज़ा करें")}
            </button>
          </div>
        </section>

        {signals && (
          <section className="panel" style={{ padding: "12px 16px" }} aria-label="Evaluated Farm Signals">
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(175px, 1fr))", gap: "10px" }}>
              <Link to="/weather" style={{ textDecoration: "none", color: "inherit", background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "8px", padding: "8px 10px", display: "flex", alignItems: "center", gap: "8px" }}>
                <CloudSun size={18} color={signals.weather?.available ? "#0284c7" : "#94a3b8"} />
                <div>
                  <div style={{ fontSize: "11px", color: "#64748b", fontWeight: 600 }}>{tx("Weather Signal", "ಹವಾಮಾನ", "मौसम संकेत")}</div>
                  <div style={{ fontSize: "13px", fontWeight: 700, color: "#0f172a" }}>
                    {signals.weather?.available ? `${signals.weather.temperatureC ?? "—"}°C · ${signals.weather.rain48hMm ?? 0} mm` : tx("District normal", "ಜಿಲ್ಲಾ ಸರಾಸರಿ", "जिला औसत")}
                  </div>
                </div>
              </Link>
              <Link to={signals.crop?.hasCycle ? "/calendar" : "/digital-twin"} style={{ textDecoration: "none", color: "inherit", background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "8px", padding: "8px 10px", display: "flex", alignItems: "center", gap: "8px" }}>
                <Sprout size={18} color={signals.crop?.hasCycle ? "#16a34a" : "#d97706"} />
                <div>
                  <div style={{ fontSize: "11px", color: "#64748b", fontWeight: 600 }}>{tx("Crop Lifecycle", "ಬೆಳೆ ಹಂತ", "फसल चक्र")}</div>
                  <div style={{ fontSize: "13px", fontWeight: 700, color: "#0f172a" }}>
                    {signals.crop?.hasCycle ? `${signals.crop.cropName} · ${signals.crop.stage || "Active"}` : tx("Add cycle", "ಬೆಳೆ ಚಕ್ರ ಸೇರಿಸಿ", "फसल चक्र जोड़ें")}
                  </div>
                </div>
              </Link>
              <Link to="/soil" style={{ textDecoration: "none", color: "inherit", background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "8px", padding: "8px 10px", display: "flex", alignItems: "center", gap: "8px" }}>
                <FlaskConical size={18} color={signals.soil?.hasAssessment ? "#16a34a" : "#d97706"} />
                <div>
                  <div style={{ fontSize: "11px", color: "#64748b", fontWeight: 600 }}>{tx("Soil Profile", "ಮಣ್ಣಿನ ಸ್ಥಿತಿ", "मिट्टी प्रोफ़ाइल")}</div>
                  <div style={{ fontSize: "13px", fontWeight: 700, color: "#0f172a" }}>
                    {signals.soil?.ph != null ? `pH ${signals.soil.ph}` : tx("Check soil", "ಮಣ್ಣು ಪರೀಕ್ಷಿಸಿ", "मिट्टी जांचें")}
                  </div>
                </div>
              </Link>
              <Link to="/market" style={{ textDecoration: "none", color: "inherit", background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "8px", padding: "8px 10px", display: "flex", alignItems: "center", gap: "8px" }}>
                <TrendingUp size={18} color={signals.market ? "#16a34a" : "#94a3b8"} />
                <div>
                  <div style={{ fontSize: "11px", color: "#64748b", fontWeight: 600 }}>{tx("Market vs MSP", "ಮಾರುಕಟ್ಟೆ ದರ", "मंडी बनाम MSP")}</div>
                  <div style={{ fontSize: "13px", fontWeight: 700, color: "#0f172a" }}>
                    {signals.market?.modalPrice ? `₹${signals.market.modalPrice}/Q` : tx("Check APMC", "ಎಪಿಎಂಸಿ ನೋಡಿ", "मंडी देखें")}
                  </div>
                </div>
              </Link>
            </div>
          </section>
        )}

        {error && (
          <div className="risk-box" role="alert" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
            <div style={{ display: "flex", alignItems: "flex-start", gap: "10px" }}>
              <ShieldAlert size={18} aria-hidden="true" />
              <div><strong>{tx("Action engine unavailable", "ಕ್ರಮ ವ್ಯವಸ್ಥೆ ಲಭ್ಯವಿಲ್ಲ", "एक्शन इंजन उपलब्ध नहीं")}</strong><p>{error}</p></div>
            </div>
            <button type="button" className="secondary-button" onClick={() => setRefreshKey((k) => k + 1)}>
              <RefreshCw size={14} /> {tx("Retry", "ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ", "पुनः प्रयास करें")}
            </button>
          </div>
        )}

        <section className="panel next-action-plan">
          {loading ? (
            <CardSkeleton lines={4} />
          ) : actions.length === 0 ? (
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
              <p style={{ margin: 0, color: "#475569" }} role="status">
                {tx("No urgent actions triggered right now for", "ಈಗ ತಕ್ಷಣದ ತುರ್ತು ಕ್ರಮಗಳಿಲ್ಲ:", "अभी कोई तत्काल कार्य नहीं है:")} {[farm?.farmName, meta.district].filter(Boolean).join(" · ")}. {tx("Add soil or crop-cycle details to unlock deeper guidance.", "ಹೆಚ್ಚಿನ ಸಲಹೆಗಾಗಿ ಮಣ್ಣು ಅಥವಾ ಬೆಳೆ ವಿವರಗಳನ್ನು ಸೇರಿಸಿ.", "अधिक मार्गदर्शन के लिए मिट्टी या फसल चक्र जोड़ें।")}
              </p>
              <Link to="/digital-twin" className="secondary-button" style={{ textDecoration: "none" }}>
                {tx("Update Farm & Crop Cycle", "ಬೆಳೆ ವಿವರ ನವೀಕರಿಸಿ", "फसल चक्र जोड़ें")}
              </Link>
            </div>
          ) : (
          <div className="next-action-list">
            {actions.map((action) => {
              const Icon = iconForCategory(action.category);
              const actionKey = action.id || action.title;
              const isDone = completedIds.includes(actionKey);
              const target = resolveActionTarget(action);
              return (
                <article
                  className="next-action-card"
                  key={actionKey}
                  style={isDone ? { opacity: 0.72, background: "#f0fdf4", borderColor: "#bbf7d0" } : undefined}
                >
                  <div className="next-action-icon"><Icon size={20} aria-hidden="true" /></div>
                  <div className="next-action-copy" style={{ width: "100%" }}>
                    <div className="next-action-card-heading">
                      <strong style={isDone ? { textDecoration: "line-through" } : undefined}>{action.title}</strong>
                      <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
                        <SourceBadge source={action.source || "official_dataset"} />
                        <span className={`next-action-priority priority-${String(action.priority || "medium").toLowerCase()}`}>
                          {action.priority}
                        </span>
                      </div>
                    </div>
                    <p>{action.reason}</p>
                    {Array.isArray(action.evidence) && action.evidence.length > 0 && (
                      <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginTop: "6px", marginBottom: "6px" }}>
                        {action.evidence.map((ev, idx) => (
                          <span key={idx} style={{ fontSize: "11px", background: "#f1f5f9", color: "#334155", padding: "3px 8px", borderRadius: "6px" }}>
                            {ev}
                          </span>
                        ))}
                      </div>
                    )}
                    <small>{action.dueBy} · {tx("Category:", "ವಿಭಾಗ:", "श्रेणी:")} {action.category}</small>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap", marginTop: "10px" }}>
                      <Link
                        to={target.path}
                        className="primary-button"
                        style={{ padding: "5px 12px", fontSize: "12px", minHeight: "32px", textDecoration: "none", display: "inline-flex", alignItems: "center", gap: "5px" }}
                      >
                        <span>{tx(target.label, ...(ACTION_LABEL_TRANSLATIONS[target.label] || [target.label, target.label]))}</span>
                        <ArrowRight size={13} />
                      </Link>
                      <button
                        type="button"
                        className="secondary-button"
                        onClick={() => toggleActionDone(actionKey)}
                        style={{ padding: "5px 10px", fontSize: "12px", minHeight: "32px", display: "inline-flex", alignItems: "center", gap: "5px" }}
                      >
                        <CheckCircle2 size={13} color={isDone ? "#16a34a" : "#64748b"} />
                        <span>{isDone ? tx("Completed", "ಪೂರ್ಣಗೊಂಡಿದೆ", "पूर्ण") : tx("Mark Done", "ಪೂರ್ಣವೆಂದು ಗುರುತಿಸಿ", "पूर्ण चिह्नित करें")}</span>
                      </button>
                    </div>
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
