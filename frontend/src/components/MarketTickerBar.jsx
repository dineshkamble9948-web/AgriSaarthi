import { useEffect, useState } from "react";
import { TrendingUp } from "lucide-react";
import api from "../services/api";
import SourceBadge from "./SourceBadge";
import { getActiveCropName, matchCropFromOptions } from "../utils/activeCrop";

const DISTRICTS = ["Raichur", "Hubballi", "Kalaburagi", "Belagavi", "Mandya", "Mysuru", "Ballari", "Vijayapura", "Gangavathi", "All"];
const CROPS = ["Cotton", "Rice (Paddy)", "Maize (Corn)", "Pigeonpea (Tur)", "Chickpea (Bengal Gram)", "Groundnut", "Sunflower", "Soybean", "Sorghum (Jowar)"];

const getCropEmoji = (commodity = "") => {
  const c = String(commodity).toLowerCase();
  if (c.includes("cotton")) return "🧶";
  if (c.includes("rice") || c.includes("paddy")) return "🌾";
  if (c.includes("maize") || c.includes("corn")) return "🌽";
  if (c.includes("tur") || c.includes("pigeonpea")) return "🥣";
  if (c.includes("chickpea") || c.includes("gram")) return "🫘";
  if (c.includes("groundnut")) return "🥜";
  if (c.includes("sunflower")) return "🌻";
  if (c.includes("soybean")) return "🌱";
  if (c.includes("onion")) return "🧅";
  if (c.includes("tomato")) return "🍅";
  if (c.includes("chilli")) return "🌶️";
  return "🌿";
};

export default function MarketTickerBar({ initialDistrict = "Raichur" }) {
  const [liveTickers, setLiveTickers] = useState([]);
  const [tickerDistrict, setTickerDistrict] = useState(initialDistrict);
  const [tickerLoading, setTickerLoading] = useState(false);
  const [sellingAdvisory, setSellingAdvisory] = useState(null);
  const [advisoryCrop, setAdvisoryCrop] = useState(() => (
    matchCropFromOptions(CROPS, getActiveCropName(), "Cotton")
  ));
  const [advisoryLoading, setAdvisoryLoading] = useState(false);

  useEffect(() => {
    let active = true;
    setTickerLoading(true);
    api.get("/market/ticker", { params: { district: tickerDistrict === "All" ? "" : tickerDistrict } })
      .then((res) => {
        if (active && Array.isArray(res.data?.tickers)) setLiveTickers(res.data.tickers);
      })
      .catch(() => {})
      .finally(() => { if (active) setTickerLoading(false); });
    return () => { active = false; };
  }, [tickerDistrict]);

  useEffect(() => {
    let active = true;
    setAdvisoryLoading(true);
    api.get("/market/advisory", { params: { commodity: advisoryCrop, district: tickerDistrict === "All" ? "Raichur" : tickerDistrict } })
      .then((res) => {
        if (active && res.data?.success) setSellingAdvisory(res.data);
      })
      .catch(() => {})
      .finally(() => { if (active) setAdvisoryLoading(false); });
    return () => { active = false; };
  }, [advisoryCrop, tickerDistrict]);

  return (
    <>
      <div className="panel" style={{ background: "#ffffff", border: "1px solid #bbf7d0", borderRadius: "12px", padding: "16px", marginBottom: "16px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px", flexWrap: "wrap", gap: "10px" }}>
          <div>
            <h3 style={{ margin: 0, color: "#166534", display: "flex", alignItems: "center", gap: "8px", fontSize: "16px" }}>
              Live APMC Market Feed
            </h3>
            <p style={{ margin: "2px 0 0", fontSize: "12px", color: "#64748b" }}>
              Daily commodity arrivals &amp; modal quotes modelled on KSAMB &amp; Agmarknet ranges.
            </p>
          </div>
          <SourceBadge source="synthetic_model" label="Modelled APMC Ticker" />
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap", marginBottom: "14px" }}>
          <span style={{ fontSize: "12px", fontWeight: 600, color: "#475569" }}>Filter Market:</span>
          {DISTRICTS.map((dist) => (
            <button
              key={dist}
              type="button"
              onClick={() => setTickerDistrict(dist)}
              style={{
                background: tickerDistrict === dist ? "#16a34a" : "#f1f5f9",
                color: tickerDistrict === dist ? "#ffffff" : "#334155",
                border: "none", borderRadius: "16px", padding: "4px 12px", fontSize: "11px", fontWeight: 600, cursor: "pointer"
              }}
            >
              {dist}
            </button>
          ))}
        </div>

        {tickerLoading ? (
          <div className="status-pill" role="status">Loading APMC ticker...</div>
        ) : liveTickers.length > 0 ? (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "12px" }}>
            {liveTickers.slice(0, 8).map((t) => (
              <div
                key={t.id}
                style={{
                  background: "#ffffff",
                  border: t.isAboveMsp ? "1.5px solid #86efac" : "1.5px solid #fca5a5",
                  borderRadius: "10px",
                  padding: "12px 14px"
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "6px" }}>
                  <div>
                    <strong style={{ fontSize: "14px", color: "#0f172a", display: "flex", alignItems: "center", gap: "6px" }}>
                      <span aria-hidden="true">{getCropEmoji(t.commodity)}</span> {t.commodity}
                    </strong>
                    <div style={{ fontSize: "11px", color: "#64748b", marginTop: "2px" }}>
                      {t.market} • <span style={{ color: "#047857", fontWeight: 600 }}>{t.variety}</span>
                    </div>
                  </div>
                  <span style={{
                    fontSize: "10px", fontWeight: 700, padding: "3px 8px", borderRadius: "10px",
                    background: t.isAboveMsp ? "#dcfce7" : "#fee2e2",
                    color: t.isAboveMsp ? "#166534" : "#991b1b"
                  }}>
                    {t.isAboveMsp ? `+₹${t.priceVsMspDiff} vs MSP` : `-₹${Math.abs(t.priceVsMspDiff)} vs MSP`}
                  </span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginTop: "6px" }}>
                  <span style={{ fontSize: "18px", fontWeight: 800, color: "#0f172a" }}>₹{t.modalPrice.toLocaleString("en-IN")} <small style={{ fontSize: "11px", fontWeight: 500, color: "#64748b" }}>/ Q</small></span>
                  <span style={{ fontSize: "11px", color: "#475569" }}>Arrivals: <strong>{t.arrivalsTonnes} t</strong></span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "10px", color: "#94a3b8", marginTop: "6px", borderTop: "1px dashed #e2e8f0", paddingTop: "6px" }}>
                  <span>Arrival: <strong>{t.arrivalDate}</strong></span>
                  <span>{t.trend}</span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p style={{ fontSize: "12px", color: "#64748b" }}>No ticker records available.</p>
        )}
      </div>

      <div className="panel" style={{ background: "linear-gradient(135deg, #f0fdf4 0%, #ecfdf5 100%)", border: "1px solid #86efac", borderRadius: "12px", padding: "16px", marginBottom: "16px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px", flexWrap: "wrap", gap: "10px" }}>
          <div>
            <h3 style={{ margin: 0, color: "#166534", display: "flex", alignItems: "center", gap: "8px", fontSize: "16px" }}>
              <TrendingUp size={18} color="#16a34a" aria-hidden="true" /> Official MSP Benchmark &amp; Selling Action Advisory
            </h3>
            <p style={{ margin: "2px 0 0", fontSize: "12px", color: "#475569" }}>
              Compare mandi realization against CACP Minimum Support Price.
            </p>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <SourceBadge source="official_dataset" label="CACP MSP" />
            <label htmlFor="advisory-crop-select" className="sr-only">Select crop for advisory</label>
            <select
              id="advisory-crop-select"
              value={advisoryCrop}
              onChange={(e) => setAdvisoryCrop(e.target.value)}
              style={{ padding: "6px 10px", borderRadius: "6px", border: "1px solid #16a34a", fontSize: "12px", fontWeight: 600 }}
            >
              {CROPS.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
        </div>

        {advisoryLoading ? (
          <div className="status-pill">Evaluating MSP arbitrage...</div>
        ) : sellingAdvisory ? (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "12px" }}>
            <div style={{ background: "#ffffff", borderRadius: "8px", padding: "12px", border: "1px solid #bbf7d0" }}>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "6px" }}>
                <span style={{ fontSize: "12px", color: "#64748b" }}>CCEA Official MSP:</span>
                <strong style={{ fontSize: "14px", color: "#0f172a" }}>₹{sellingAdvisory.mspBenchmark} / quintal</strong>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "6px" }}>
                <span style={{ fontSize: "12px", color: "#64748b" }}>Market Modal Price:</span>
                <strong style={{ fontSize: "15px", color: "#16a34a" }}>₹{sellingAdvisory.modalPrice} / quintal</strong>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", borderTop: "1px dashed #e2e8f0", paddingTop: "6px" }}>
                <span style={{ fontSize: "12px", color: "#64748b" }}>Net Spread:</span>
                <strong style={{ fontSize: "13px", color: sellingAdvisory.priceDifference >= 0 ? "#166534" : "#dc2626" }}>
                  {sellingAdvisory.priceDifference >= 0 ? `+₹${sellingAdvisory.priceDifference}/Q` : `-₹${Math.abs(sellingAdvisory.priceDifference)}/Q`}
                </strong>
              </div>
            </div>

            <div style={{ background: "#ffffff", borderRadius: "8px", padding: "12px", border: "1px solid #bbf7d0" }}>
              <span style={{
                display: "inline-block", fontSize: "11px", fontWeight: 700, padding: "2px 8px", borderRadius: "10px", marginBottom: "6px",
                background: sellingAdvisory.signal === "SELL_NOW" ? "#dcfce7" : sellingAdvisory.signal === "AVOID_DISTRESS_SALE" ? "#fee2e2" : "#fef3c7",
                color: sellingAdvisory.signal === "SELL_NOW" ? "#166534" : sellingAdvisory.signal === "AVOID_DISTRESS_SALE" ? "#991b1b" : "#854d0e"
              }}>
                {sellingAdvisory.signal}
              </span>
              <p style={{ margin: "0 0 6px", fontSize: "12px", color: "#334155" }}>{sellingAdvisory.recommendation}</p>
              <ul style={{ margin: 0, paddingLeft: "16px", fontSize: "11px", color: "#475569" }}>
                {sellingAdvisory.actionPlan?.map((plan, idx) => <li key={idx}>{plan}</li>)}
              </ul>
            </div>
          </div>
        ) : null}
      </div>
    </>
  );
}
