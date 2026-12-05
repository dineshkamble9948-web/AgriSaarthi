import { lazy, Suspense, useEffect, useState } from "react";
import { AlertCircle, RefreshCw, Satellite as SatelliteIcon } from "lucide-react";
import api from "../../services/api";
import ModuleLayout from "../../components/ModuleLayout";
import SourceBadge from "../../components/SourceBadge";

const SatelliteNdviChart = lazy(() => import("../../components/SatelliteNdviChart"));

export default function Satellite({ farm }) {
  const [monitoring, setMonitoring] = useState(null);
  const [history, setHistory] = useState([]);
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
    Promise.all([
      api.get(`/farms/${farm._id}/satellite`),
      api.get(`/farms/${farm._id}/satellite/history`).catch(() => ({ data: { history: [] } }))
    ])
      .then(([monRes, histRes]) => {
        if (!active) return;
        setMonitoring(monRes.data?.monitoring || null);
        setHistory(Array.isArray(histRes.data?.history) ? histRes.data.history : []);
      })
      .catch((err) => {
        if (active) setError(err.response?.data?.message || "Could not fetch satellite NDVI monitoring.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [farm?._id, refreshTick]);

  const ndviData = (monitoring?.ndviSeries || []).map((item) => ({
    date: item.date ? String(item.date).slice(0, 10) : "",
    ndvi: typeof item.mean === "number" ? Number(item.mean.toFixed(3)) : null
  }));

  return (
    <ModuleLayout
      title="Satellite Vegetation Monitoring"
      subtitle="Sentinel-2 / Copernicus NDVI vigor tracking and observation history for your farm boundary."
      icon={SatelliteIcon}
    >
      {!farm?._id ? (
        <section className="panel">
          <p className="twin-muted">Complete your farm setup with coordinates or boundary polygon to enable satellite monitoring.</p>
        </section>
      ) : loading ? (
        <section className="panel" aria-busy="true">
          <div className="status-pill" role="status">Fetching Sentinel-2 NDVI time series...</div>
        </section>
      ) : error ? (
        <section className="panel" role="alert">
          <p style={{ color: "#991b1b", display: "flex", alignItems: "center", gap: "8px", margin: "0 0 10px" }}>
            <AlertCircle size={18} /> <span>{error}</span>
          </p>
          <button type="button" className="secondary-button" onClick={() => setRefreshTick((n) => n + 1)}>
            <RefreshCw size={15} /> Retry
          </button>
        </section>
      ) : (
        <div style={{ display: "grid", gap: "18px" }}>
          <section className="panel">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px", marginBottom: "12px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                <SatelliteIcon size={20} color="#15803d" />
                <h2 style={{ margin: 0, fontSize: "18px" }}>Latest Sentinel-2 Summary</h2>
                <SourceBadge source={monitoring?.source || "fallback"} />
              </div>
              <button type="button" className="secondary-button" onClick={() => setRefreshTick((n) => n + 1)}>
                <RefreshCw size={14} /> Refresh
              </button>
            </div>

            <div className="twin-soil-values">
              <div>
                <span>Latest NDVI</span>
                <strong>{monitoring?.latestNDVI != null ? Number(monitoring.latestNDVI).toFixed(3) : "—"}</strong>
              </div>
              <div>
                <span>Vigor Classification</span>
                <strong>{monitoring?.classification || "—"}</strong>
              </div>
              <div>
                <span>Latest Observation</span>
                <strong>{monitoring?.latestObservation ? String(monitoring.latestObservation).slice(0, 10) : "—"}</strong>
              </div>
              <div>
                <span>Stored Snapshots</span>
                <strong>{history.length}</strong>
              </div>
            </div>
            {monitoring?.classificationNote && (
              <p style={{ marginTop: "12px", fontSize: "13px", color: "#475569" }}>{monitoring.classificationNote}</p>
            )}
          </section>

          <section className="panel">
            <h3 style={{ marginTop: 0 }}>NDVI Time Series</h3>
            <Suspense fallback={<div className="status-pill">Loading NDVI chart...</div>}>
              <SatelliteNdviChart data={ndviData} />
            </Suspense>
          </section>
        </div>
      )}
    </ModuleLayout>
  );
}
