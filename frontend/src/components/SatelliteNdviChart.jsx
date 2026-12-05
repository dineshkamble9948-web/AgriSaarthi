import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";

export default function SatelliteNdviChart({ data = [] }) {
  if (!data.length) {
    return <p className="twin-muted">No NDVI time-series points available for this observation window.</p>;
  }

  return (
    <div style={{ width: "100%", height: 260 }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
          <XAxis dataKey="date" tick={{ fontSize: 12 }} />
          <YAxis domain={[0, 1]} tick={{ fontSize: 12 }} />
          <Tooltip />
          <Area type="monotone" dataKey="ndvi" name="NDVI" stroke="#16a34a" fill="#dcfce7" strokeWidth={2} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
