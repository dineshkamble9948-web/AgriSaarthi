import { useCallback, useEffect, useMemo, useState } from "react";
import { ShieldAlert, TrendingUp } from "lucide-react";
import api from "../../services/api";
import ModuleLayout from "../../components/ModuleLayout";
import SourceBadge from "../../components/SourceBadge";
import MarketTickerBar from "../../components/MarketTickerBar";
import MarketChartsSection from "../../components/MarketChartsSection";
import { useLanguage } from "../../utils/LanguageContext";
import { formatCropDisplay, getActiveCropName, hasExplicitActiveCrop } from "../../utils/activeCrop";
import { getSavedModulePrefs, persistModuleChanges } from "../../utils/userPreferences";

const MARKET_PAGE_SIZE = 20;
const EMPTY_MARKET_FILTERS = { state: "", district: "", commodity: "", market: "", date: "" };

const dateForChart = (value) => {
  const dateValue = typeof value === "string" ? value : "";
  const mandiDate = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(dateValue);
  const isoDate = mandiDate ? `${mandiDate[3]}-${mandiDate[2]}-${mandiDate[1]}` : dateValue;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate || "")) return "";
  const parsed = new Date(`${isoDate}T00:00:00.000Z`);
  return Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== isoDate ? "" : isoDate;
};

const formatMandiPrice = (value) => (
  typeof value === "number" && Number.isFinite(value)
    ? `₹${value.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`
    : "—"
);

const normalizeMarketRecord = (record) => ({
  state: record?.state ? String(record.state) : "",
  district: record?.district ? String(record.district) : "",
  market: record?.market ? String(record.market) : "",
  commodity: record?.commodity ? String(record.commodity) : "",
  variety: record?.variety ? String(record.variety) : "",
  arrivalDate: record?.arrivalDate ? String(record.arrivalDate) : "",
  minPrice: Number.isFinite(Number(record?.minPrice)) ? Number(record.minPrice) : null,
  maxPrice: Number.isFinite(Number(record?.maxPrice)) ? Number(record.maxPrice) : null,
  modalPrice: Number.isFinite(Number(record?.modalPrice)) ? Number(record.modalPrice) : null
});

export default function Market({ farm }) {
  const { tx } = useLanguage();
  const [savedMarketPrefs] = useState(() => getSavedModulePrefs("market"));
  const initialCommodity = hasExplicitActiveCrop(farm)
    ? formatCropDisplay(getActiveCropName(farm)).replace(/\s*\(.*?\)/g, "").trim()
    : (savedMarketPrefs?.commodity ?? "");
  const initialFilters = {
    ...EMPTY_MARKET_FILTERS,
    state: savedMarketPrefs?.state || farm?.state || "Karnataka",
    district: savedMarketPrefs?.district !== undefined ? savedMarketPrefs.district : (farm?.district || ""),
    market: savedMarketPrefs?.market || "",
    commodity: initialCommodity
  };
  const [draftFilters, setDraftFilters] = useState(() => initialFilters);
  const [activeFilters, setActiveFilters] = useState(() => initialFilters);
  const [initialPrefSnapshot] = useState(() => JSON.stringify({
    state: initialFilters.state,
    district: initialFilters.district,
    market: initialFilters.market,
    commodity: initialFilters.commodity
  }));
  const [states, setStates] = useState(["Karnataka", "Maharashtra", "Uttar Pradesh", "Punjab", "Madhya Pradesh"]);
  const [districts, setDistricts] = useState([]);
  const [markets, setMarkets] = useState([]);
  const [optionsLoading, setOptionsLoading] = useState(true);
  const [records, setRecords] = useState([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [fetchedAt, setFetchedAt] = useState("");
  const [cacheWarning, setCacheWarning] = useState("");
  const [marketSource, setMarketSource] = useState("live_api");
  const [historyRecords, setHistoryRecords] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [historyWarning, setHistoryWarning] = useState("");

  const loadPrices = useCallback(async (filters) => {
    setLoading(true);
    setError("");
    setCacheWarning("");
    try {
      const response = await api.get("/market/prices", { params: filters });
      const payload = response?.data;
      const safeRecords = (Array.isArray(payload?.records) ? payload.records : []).map(normalizeMarketRecord);
      setRecords(safeRecords);
      setTotal(Number.isSafeInteger(Number(payload?.total)) ? Number(payload.total) : safeRecords.length);
      setFetchedAt(typeof payload?.fetchedAt === "string" ? payload.fetchedAt : "");
      setCacheWarning(typeof payload?.cacheWarning === "string" ? payload.cacheWarning : "");
      setMarketSource(payload?.source || (payload?.usedFallback || payload?.stale ? "fallback" : "live_api"));
      setOffset(0);
    } catch (requestError) {
      setRecords([]);
      setTotal(0);
      setError(requestError.response?.data?.message || "Could not load mandi prices.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    api.get("/market/options", { params: { state: draftFilters.state || "Karnataka" } })
      .then((res) => {
        if (cancelled) return;
        if (Array.isArray(res.data?.districts)) setDistricts(res.data.districts);
        if (Array.isArray(res.data?.markets)) setMarkets(res.data.markets);
      })
      .catch(() => {})
      .finally(() => { if (!cancelled) setOptionsLoading(false); });

    api.get("/market/options")
      .then((res) => {
        if (!cancelled && Array.isArray(res.data?.states) && res.data.states.length) setStates(res.data.states);
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [draftFilters.state]);

  // Automatically fetch live mandi prices on mount using farm state, district, and active crop
  useEffect(() => {
    if (activeFilters.state || activeFilters.commodity) {
      loadPrices(activeFilters);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    persistModuleChanges("market", {
      state: activeFilters.state,
      district: activeFilters.district,
      market: activeFilters.market,
      commodity: activeFilters.commodity
    }, initialPrefSnapshot);
  }, [activeFilters.state, activeFilters.district, activeFilters.market, activeFilters.commodity, initialPrefSnapshot]);

  useEffect(() => {
    let cancelled = false;
    if (!activeFilters.commodity) {
      setHistoryRecords([]);
      setHistoryError("");
      setHistoryWarning("");
      return undefined;
    }
    if (activeFilters.district && !activeFilters.market) {
      setHistoryRecords([]);
      setHistoryError("Select a mandi to view a district-specific price trend.");
      return undefined;
    }
    setHistoryLoading(true);
    setHistoryError("");
    api.get("/market/prices/history", {
      params: {
        state: activeFilters.state || "Karnataka",
        commodity: activeFilters.commodity,
        district: activeFilters.district,
        market: activeFilters.market
      }
    })
      .then((res) => {
        if (cancelled) return;
        setHistoryRecords((Array.isArray(res.data?.records) ? res.data.records : []).map(normalizeMarketRecord));
        setHistoryWarning(typeof res.data?.cacheWarning === "string" ? res.data.cacheWarning : "");
      })
      .catch((err) => {
        if (!cancelled) setHistoryError(err.response?.data?.message || "Historical trends unavailable.");
      })
      .finally(() => { if (!cancelled) setHistoryLoading(false); });
    return () => { cancelled = true; };
  }, [activeFilters]);

  const updateFilter = (event) => {
    const { name, value } = event.target;
    setDraftFilters((current) => (
      name === "state"
        ? { ...current, state: value, district: "", market: "" }
        : name === "district"
          ? { ...current, district: value, market: "" }
          : { ...current, [name]: value }
    ));
  };

  const applyFilters = async (event) => {
    event.preventDefault();
    const nextFilters = Object.fromEntries(
      Object.entries(draftFilters).map(([k, v]) => [k, String(v).trim()]).filter(([, v]) => v)
    );
    if (!nextFilters.state && !nextFilters.commodity) {
      setError("Enter a crop or select a state before searching.");
      return;
    }
    if (!nextFilters.state && (nextFilters.district || nextFilters.market)) nextFilters.state = "Karnataka";
    setActiveFilters(nextFilters);
    await loadPrices(nextFilters);
  };

  const clearFilters = () => {
    setDraftFilters(EMPTY_MARKET_FILTERS);
    setActiveFilters(EMPTY_MARKET_FILTERS);
    setRecords([]);
    setTotal(0);
    setError("");
    setCacheWarning("");
  };

  const filteredMarkets = useMemo(() => (
    draftFilters.district ? markets.filter((m) => m.district === draftFilters.district) : markets
  ), [draftFilters.district, markets]);

  const visibleRecords = records.slice(offset, offset + MARKET_PAGE_SIZE);
  const rankedMarkets = useMemo(() => (
    records.filter((r) => Number.isFinite(r.modalPrice) && r.market).slice().sort((a, b) => b.modalPrice - a.modalPrice)
  ), [records]);
  const chartRecords = rankedMarkets.slice(0, 10);
  const trendData = useMemo(() => {
    const byDate = new Map();
    historyRecords.forEach((r) => {
      const d = dateForChart(r.arrivalDate);
      if (!d || !Number.isFinite(r.modalPrice)) return;
      const cur = byDate.get(d) || { date: d, total: 0, count: 0 };
      cur.total += r.modalPrice;
      cur.count += 1;
      byDate.set(d, cur);
    });
    return Array.from(byDate.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((p) => ({ date: p.date, modalPrice: Math.round((p.total / p.count) * 100) / 100 }));
  }, [historyRecords]);

  return (
    <ModuleLayout
      title="Market Intelligence"
      subtitle="Compare live APMC mandi rates against Government MSP and view 28-day trends."
      icon={TrendingUp}
    >
      <div className="market-dashboard">
        <MarketTickerBar initialDistrict={farm?.district || "Raichur"} />

        <form className="panel market-filter-panel" onSubmit={applyFilters}>
          <div className="market-panel-heading">
            <div>
              <h3>{tx("Search mandi prices", "ಮಂಡಿ ಬೆಲೆಗಳನ್ನು ಹುಡುಕಿ", "मंडी भाव खोजें")}</h3>
              <p>{tx("Live Mandi Price API with verified local dataset fallback.", "ಅಧಿಕೃತ ಬ್ಯಾಕಪ್ ದತ್ತಾಂಶದೊಂದಿಗೆ ಲೈವ್ ಮಂಡಿ ದರಗಳು.", "लाइव मंडी भाव और सत्यापित बैकअप डेटा।")}</p>
            </div>
            <SourceBadge source={marketSource} />
          </div>
          <div className="market-filter-grid">
            <label>{tx("State", "ರಾಜ್ಯ", "राज्य")}
              <select name="state" value={draftFilters.state} onChange={updateFilter}>
                <option value="">{tx("All supported states", "ಎಲ್ಲಾ ರಾಜ್ಯಗಳು", "सभी राज्य")}</option>
                {states.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </label>
            <label>{tx("District", "ಜಿಲ್ಲೆ", "जिला")}
              <select name="district" value={draftFilters.district} onChange={updateFilter} disabled={optionsLoading}>
                <option value="">{tx("All districts", "ಎಲ್ಲಾ ಜಿಲ್ಲೆಗಳು", "सभी जिले")}</option>
                {districts.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
            </label>
            <label>{tx("Crop / commodity", "ಬೆಳೆ / ಉತ್ಪನ್ನ", "फसल / उत्पाद")}
              <input name="commodity" value={draftFilters.commodity} onChange={updateFilter} placeholder="e.g. Rice, Cotton, Maize" />
            </label>
            <label>{tx("Mandi", "ಮಂಡಿ", "मंडी")}
              <select name="market" value={draftFilters.market} onChange={updateFilter} disabled={optionsLoading}>
                <option value="">{tx("All mandis", "ಎಲ್ಲಾ ಮಂಡಿಗಳು", "सभी मंडियां")}</option>
                {filteredMarkets.map((m) => <option key={`${m.market}-${m.district}`} value={m.market}>{m.market}</option>)}
              </select>
            </label>
            <label>{tx("Arrival date", "ಆಗಮನ ದಿನಾಂಕ", "आवक तिथि")}<input name="date" type="date" value={draftFilters.date} onChange={updateFilter} /></label>
          </div>
          <div className="market-filter-actions">
            <button className="primary-button" type="submit" disabled={loading}>{loading ? tx("Loading...", "ಲೋಡ್ ಆಗುತ್ತಿದೆ...", "लोड हो रहा है...") : tx("Search prices", "ಬೆಲೆ ಹುಡುಕಿ", "भाव खोजें")}</button>
            <button className="secondary-button" type="button" onClick={clearFilters} disabled={loading}>{tx("Clear filters", "ಫಿಲ್ಟರ್ ತೆರವುಗೊಳಿಸಿ", "फ़िल्टर साफ़ करें")}</button>
          </div>
        </form>

        {(cacheWarning || marketSource === "fallback") && records.length > 0 && (
          <div role="status" style={{ background: "#fefce8", border: "1px solid #fde047", color: "#854d0e", padding: "8px 12px", borderRadius: "8px", fontSize: "12px", fontWeight: 600, marginBottom: "12px" }}>
            {cacheWarning || `Showing cached/dataset prices (${records[0]?.arrivalDate || fetchedAt?.slice(0, 10) || "latest snapshot"})`}
          </div>
        )}

        {error && (
          <div className="risk-box market-error" role="alert">
            <ShieldAlert size={18} aria-hidden="true" />
            <div><strong>Market data unavailable</strong><p>{error}</p></div>
          </div>
        )}

        <MarketChartsSection
          chartRecords={chartRecords}
          rankedMarkets={rankedMarkets}
          trendData={trendData}
          historyLoading={historyLoading}
          historyError={historyError}
          historyWarning={historyWarning}
          hasCommodityFilter={Boolean(activeFilters.commodity)}
          hasStateFilter={Boolean(activeFilters.state)}
        />

        <section className="panel market-table-panel">
          <div className="market-panel-heading">
            <div>
              <h3>{tx("Current mandi prices", "ಪ್ರಸ್ತುತ ಮಂಡಿ ಬೆಲೆಗಳು", "वर्तमान मंडी भाव")}</h3>
              <p>{total.toLocaleString("en-IN")} {tx("matching records", "ದಾಖಲೆಗಳು", "रिकॉर्ड")}</p>
            </div>
            <SourceBadge source={marketSource} />
          </div>
          {visibleRecords.length ? (
            <>
              <div className="market-table-scroll">
                <table className="market-table">
                  <thead>
                    <tr>
                      <th>{tx("Commodity", "ಬೆಳೆ", "उत्पाद")}</th><th>{tx("State", "ರಾಜ್ಯ", "राज्य")}</th><th>{tx("District", "ಜಿಲ್ಲೆ", "जिला")}</th><th>{tx("Market", "ಮಂಡಿ", "मंडी")}</th><th>{tx("Min", "ಕನಿಷ್ಠ", "न्यूनतम")}</th><th>{tx("Max", "ಗರಿಷ್ಠ", "अधिकतम")}</th><th>{tx("Modal", "ಸಾಮಾನ್ಯ", "मॉडल")}</th><th>{tx("Date", "ದಿನಾಂಕ", "तिथि")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleRecords.map((r, i) => (
                      <tr key={`${r.market}-${r.commodity}-${i}`}>
                        <td><strong>{r.commodity}</strong>{r.variety && <small>{r.variety}</small>}</td>
                        <td>{r.state}</td><td>{r.district}</td><td>{r.market}</td>
                        <td>{formatMandiPrice(r.minPrice)}</td><td>{formatMandiPrice(r.maxPrice)}</td>
                        <td className="market-modal-price">{formatMandiPrice(r.modalPrice)}</td>
                        <td>{r.arrivalDate || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="market-pagination">
                <span>{offset + 1}–{Math.min(offset + visibleRecords.length, total)} of {total}</span>
                <div>
                  <button className="secondary-button" type="button" onClick={() => setOffset(Math.max(0, offset - MARKET_PAGE_SIZE))} disabled={offset === 0}>Previous</button>
                  <button className="secondary-button" type="button" onClick={() => setOffset(offset + MARKET_PAGE_SIZE)} disabled={offset + MARKET_PAGE_SIZE >= total}>Next</button>
                </div>
              </div>
            </>
          ) : (
            <p className="market-empty-note">Select a state or enter a crop to search mandi prices.</p>
          )}
        </section>
      </div>
    </ModuleLayout>
  );
}
