import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";

const formatMandiPrice = (value) => (
  typeof value === "number" && Number.isFinite(value)
    ? `₹${value.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`
    : "—"
);

const displayMandiDate = (value) => {
  if (!value) return "—";
  const mandiDate = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(value));
  if (mandiDate) return value;
  const parts = String(value).slice(0, 10).split("-");
  return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : String(value);
};

export default function MarketChartsSection({
  chartRecords = [],
  rankedMarkets = [],
  trendData = [],
  historyLoading = false,
  historyError = "",
  historyWarning = "",
  hasCommodityFilter = false,
  hasStateFilter = false
}) {
  return (
    <>
      <section className="panel market-chart-panel">
        <div className="market-panel-heading">
          <div>
            <h3>Price comparison by mandi</h3>
            <p>Top matching mandis by modal price (₹ / quintal).</p>
          </div>
          <span className="market-source-badge">₹ / quintal</span>
        </div>
        {chartRecords.length ? (
          <div className="market-chart">
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={chartRecords} margin={{ top: 8, right: 16, bottom: 16, left: 8 }}>
                <CartesianGrid stroke="#e8eee8" strokeDasharray="3 3" />
                <XAxis dataKey="market" tick={{ fontSize: 11 }} interval={0} angle={-15} textAnchor="end" height={54} />
                <YAxis width={72} tickFormatter={(v) => formatMandiPrice(v)} tick={{ fontSize: 11 }} />
                <Tooltip formatter={(val, label) => [`${formatMandiPrice(Number(val))} / Q`, label]} />
                <Legend />
                <Bar dataKey="minPrice" name="Minimum" fill="#82b591" radius={[4, 4, 0, 0]} />
                <Bar dataKey="modalPrice" name="Modal" fill="#27864b" radius={[4, 4, 0, 0]} />
                <Bar dataKey="maxPrice" name="Maximum" fill="#e49a39" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <p className="market-empty-note">Search for a crop or district to compare mandi prices.</p>
        )}
      </section>

      <div className="market-insights-grid">
        <section className="panel market-ranking-panel">
          <div className="market-panel-heading">
            <div>
              <h3>Compare markets</h3>
              <p>Highest modal prices in matching results.</p>
            </div>
          </div>
          {rankedMarkets.length ? (
            <ol className="market-ranking-list">
              {rankedMarkets.slice(0, 5).map((record, index) => (
                <li key={`${record.market}-${record.commodity}-${index}`}>
                  <span className="market-rank">{index + 1}</span>
                  <div>
                    <strong>{record.market}</strong>
                    <small>{[record.district, record.state, displayMandiDate(record.arrivalDate)].filter(Boolean).join(" · ")}</small>
                  </div>
                  <strong>{formatMandiPrice(record.modalPrice)}</strong>
                </li>
              ))}
            </ol>
          ) : (
            <p className="market-empty-note">Filter by commodity to compare across markets.</p>
          )}
        </section>

        <section className="panel market-trend-panel">
          <div className="market-panel-heading">
            <div>
              <h3>Commodity price trend</h3>
              <p>Historical daily modal price trajectory.</p>
            </div>
          </div>
          {historyLoading ? (
            <div className="status-pill" role="status">Loading historical prices...</div>
          ) : historyError ? (
            <p className="market-empty-note" role="status">{historyError}</p>
          ) : !hasCommodityFilter && !hasStateFilter ? (
            <p className="market-empty-note">Choose a state and crop to view historical trends.</p>
          ) : trendData.length > 1 ? (
            <div className="market-chart">
              <ResponsiveContainer width="100%" height={260}>
                <LineChart data={trendData} margin={{ top: 8, right: 12, bottom: 4, left: 8 }}>
                  <CartesianGrid stroke="#e8eee8" strokeDasharray="3 3" />
                  <XAxis dataKey="date" tickFormatter={displayMandiDate} tick={{ fontSize: 10 }} />
                  <YAxis width={72} tickFormatter={(v) => formatMandiPrice(v)} tick={{ fontSize: 10 }} />
                  <Tooltip labelFormatter={displayMandiDate} formatter={(v) => [`${formatMandiPrice(Number(v))} / Q`, "Modal price"]} />
                  <Line type="monotone" dataKey="modalPrice" name="Average modal price" stroke="#27864b" strokeWidth={2} dot={{ r: 3 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="market-empty-note">No historical price trend available for this search yet.</p>
          )}
          {historyWarning && <p className="market-empty-note" role="status">{historyWarning}</p>}
        </section>
      </div>
    </>
  );
}
