import { useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { Map as MapIcon } from "lucide-react";
import ModuleLayout from "../../components/ModuleLayout";
import { getPathForPage } from "../../components/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Cloud,
  Droplets,
  Leaf,
  MapPin,
  Plus,
  RefreshCw,
  Ruler,
  Sprout,
  Wheat
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";
import api from "../../services/api";
import FarmLocationMap from "../../components/FarmLocationMap";
import FarmSetup from "../FarmSetup";
import { useLanguage } from "../../utils/LanguageContext";
import {
  calculatePolygonAreaSquareMeters,
  createDefaultBoundaryBox,
  geoJSONToPolygonPath,
  hasSelfIntersection,
  isDuplicatePoint,
  polygonPathToGeoJSON,
  untanglePolygonPoints
} from "../../utils/geospatial";

const CROP_STAGES = [
  "Land Preparation",
  "Sowing",
  "Germination",
  "Vegetative Growth",
  "Flowering",
  "Maturity",
  "Harvesting"
];
const SQUARE_METERS_PER_ACRE = 4046.8564224;
const SQUARE_METERS_PER_HECTARE = 10000;
const EMPTY_TWIN_DATA = {
  plots: [],
  cycles: [],
  weather: null,
  soilHistory: [],
  weatherHistory: [],
  satellite: null,
  satelliteHistory: [],
  irrigation: null,
  irrigationRecords: [],
  farmRecords: [],
  alerts: []
};

const requestError = (error, fallback) => (
  error.response?.data?.message || fallback
);

const formatNumber = (value, digits = 1) => (
  typeof value === "number" && Number.isFinite(value)
    ? new Intl.NumberFormat(undefined, { maximumFractionDigits: digits }).format(value)
    : "Unavailable"
);

const formatDate = (value) => {
  if (!value) return "Unavailable";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Unavailable" : date.toLocaleDateString();
};

function MetricCard({ icon: Icon, label, value, detail, tone = "" }) {
  return (
    <article className={`twin-metric-card${tone ? ` twin-tone-${tone}` : ""}`}>
      <div className="twin-metric-icon"><Icon size={18} /></div>
      <div className="twin-metric-copy">
        <span>{label}</span>
        <strong>{value}</strong>
        {detail && <small>{detail}</small>}
      </div>
    </article>
  );
}

function PlotEditor({ farm, plot, onCancel, onSaved }) {
  const { tx } = useLanguage();
  const [form, setForm] = useState(() => ({
    plotName: plot?.plotName || "",
    currentCrop: plot?.currentCrop || "",
    area: plot?.area == null ? "" : String(plot.area),
    areaUnit: plot?.areaUnit || farm.areaUnit || "acres",
    irrigationType: plot?.irrigationType || "Unknown",
    latitude: plot?.latitude == null ? String(farm.latitude ?? "") : String(plot.latitude),
    longitude: plot?.longitude == null ? String(farm.longitude ?? "") : String(plot.longitude)
  }));
  const [boundaryPoints, setBoundaryPoints] = useState(
    () => geoJSONToPolygonPath(plot?.boundary)
  );
  const [drawing, setDrawing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const areaSquareMeters = useMemo(
    () => calculatePolygonAreaSquareMeters(boundaryPoints),
    [boundaryPoints]
  );
  const hasCrossingLines = useMemo(
    () => hasSelfIntersection(boundaryPoints),
    [boundaryPoints]
  );

  const areaFromBoundary = (unit, pts = boundaryPoints) => {
    const sqM = pts === boundaryPoints ? areaSquareMeters : calculatePolygonAreaSquareMeters(pts);
    return sqM > 0
      ? (sqM / (unit === "hectares" ? SQUARE_METERS_PER_HECTARE : SQUARE_METERS_PER_ACRE)).toFixed(2)
      : "";
  };

  const changeCenter = ([latitude, longitude]) => {
    setForm((current) => ({
      ...current,
      latitude: latitude.toFixed(6),
      longitude: longitude.toFixed(6)
    }));
  };

  const handleMapClick = (position) => {
    if (drawing) {
      if (isDuplicatePoint(boundaryPoints, position)) return;
      setBoundaryPoints((points) => [...points, position]);
      if (!form.latitude || !form.longitude) changeCenter(position);
    } else {
      changeCenter(position);
    }
  };

  const handleVertexMove = (idx, [lat, lng]) => {
    setBoundaryPoints((points) => {
      const next = [...points];
      next[idx] = [Number(lat.toFixed(6)), Number(lng.toFixed(6))];
      return next;
    });
  };

  const handleVertexRemove = (idx) => {
    setBoundaryPoints((points) => points.filter((_, i) => i !== idx));
  };

  const handleVertexInsert = (insertIdx, pos) => {
    setBoundaryPoints((points) => {
      const next = [...points];
      next.splice(insertIdx, 0, pos);
      return next;
    });
  };

  const handleAutoFixCrossing = () => {
    if (!hasSelfIntersection(boundaryPoints)) return;
    setBoundaryPoints((points) => untanglePolygonPoints(points));
    setError("");
  };

  const handleQuickPlotBox = () => {
    const lat = form.latitude !== "" && Number.isFinite(Number(form.latitude)) ? Number(form.latitude) : 16.2076;
    const lng = form.longitude !== "" && Number.isFinite(Number(form.longitude)) ? Number(form.longitude) : 77.3463;
    const box = createDefaultBoundaryBox([lat, lng], Number(form.area) || 1);
    setBoundaryPoints(box);
    setDrawing(false);
    setError("");
    if (!form.area) {
      setForm((current) => ({ ...current, area: areaFromBoundary(current.areaUnit, box) }));
    }
  };

  const handleFinishDrawing = () => {
    if (boundaryPoints.length < 3) {
      setError("Add at least three boundary points.");
      return;
    }
    const cleanPoints = hasSelfIntersection(boundaryPoints)
      ? untanglePolygonPoints(boundaryPoints)
      : boundaryPoints;
    if (cleanPoints !== boundaryPoints) {
      setBoundaryPoints(cleanPoints);
    }
    setDrawing(false);
    setError("");
    setForm((current) => ({ ...current, area: areaFromBoundary(current.areaUnit, cleanPoints) }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    const latitude = form.latitude === "" ? null : Number(form.latitude);
    const longitude = form.longitude === "" ? null : Number(form.longitude);
    if ((latitude === null) !== (longitude === null)) {
      setError("Enter both plot coordinates or leave both blank.");
      return;
    }
    if (
      (latitude !== null && (!Number.isFinite(latitude) || latitude < -90 || latitude > 90))
      || (longitude !== null && (!Number.isFinite(longitude) || longitude < -180 || longitude > 180))
    ) {
      setError("Latitude must be between -90 and 90 and longitude between -180 and 180.");
      return;
    }

    const cleanBoundary = hasSelfIntersection(boundaryPoints)
      ? untanglePolygonPoints(boundaryPoints)
      : boundaryPoints;

    setSaving(true);
    try {
      const payload = {
        ...form,
        area: Number(form.area || areaFromBoundary(form.areaUnit, cleanBoundary)),
        latitude,
        longitude,
        boundary: polygonPathToGeoJSON(cleanBoundary)
      };
      const url = `/farms/${farm._id}/plots${plot?._id ? `/${plot._id}` : ""}`;
      const response = plot?._id
        ? await api.patch(url, payload)
        : await api.post(url, payload);
      onSaved(response.data.plot);
    } catch (saveError) {
      setError(requestError(saveError, "Could not save this plot."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="twin-editor-card" onSubmit={handleSubmit}>
      <div className="twin-section-heading">
        <div>
          <h3>{plot ? tx("Edit plot", "ಪ್ಲಾಟ್ ತಿದ್ದುಪಡಿ", "प्लॉट संपादित करें") : tx("Add a plot", "ಪ್ಲಾಟ್ ಸೇರಿಸಿ", "प्लॉट जोड़ें")}</h3>
          <p>{tx("Set a plot center or map its boundary.", "ಪ್ಲಾಟ್ ಕೇಂದ್ರವನ್ನು ಹೊಂದಿಸಿ ಅಥವಾ ಗಡಿ ಗುರುತಿಸಿ.", "प्लॉट का केंद्र सेट करें या सीमा चिह्नित करें।")}</p>
        </div>
        <button type="button" className="twin-icon-button" onClick={onCancel} aria-label="Close plot editor">×</button>
      </div>
      <div className="twin-form-grid">
        <label>{tx("Plot name", "ಪ್ಲಾಟ್ ಹೆಸರು", "प्लॉट का नाम")}<input value={form.plotName} onChange={(event) => setForm({ ...form, plotName: event.target.value })} required /></label>
        <label>{tx("Current crop", "ಪ್ರಸ್ತುತ ಬೆಳೆ", "वर्तमान फसल")}<input value={form.currentCrop} onChange={(event) => setForm({ ...form, currentCrop: event.target.value })} placeholder={tx("Optional", "ಐಚ್ಛಿಕ", "वैकल्पिक")} /></label>
        <label>{tx("Area", "ವಿಸ್ತೀರ್ಣ", "क्षेत्रफल")}<input type="number" min="0.01" step="any" value={form.area} onChange={(event) => setForm({ ...form, area: event.target.value })} required /></label>
        <label>{tx("Area unit", "ವಿಸ್ತೀರ್ಣದ ಘಟಕ", "क्षेत्रफल इकाई")}
          <select value={form.areaUnit} onChange={(event) => setForm({
            ...form,
            areaUnit: event.target.value,
            area: areaFromBoundary(event.target.value) || form.area
          })}>
            <option value="acres">{tx("Acres", "ಎಕರೆ", "एकड़")}</option><option value="hectares">{tx("Hectares", "ಹೆಕ್ಟೇರ್", "हेक्टेयर")}</option>
          </select>
        </label>
        <label>{tx("Irrigation type", "ನೀರಾವರಿ ಪ್ರಕಾರ", "सिंचाई प्रकार")}
          <select value={form.irrigationType} onChange={(event) => setForm({ ...form, irrigationType: event.target.value })}>
            {["Unknown", "Drip", "Sprinkler", "Flood", "Rainfed", "Other"].map((item) => <option key={item}>{item}</option>)}
          </select>
        </label>
        <label>{tx("Latitude", "ಅಕ್ಷಾಂಶ", "अक्षांश")}<input type="number" min="-90" max="90" step="any" value={form.latitude} onChange={(event) => setForm({ ...form, latitude: event.target.value })} /></label>
        <label>{tx("Longitude", "ರೇಖಾಂಶ", "देशांतर")}<input type="number" min="-180" max="180" step="any" value={form.longitude} onChange={(event) => setForm({ ...form, longitude: event.target.value })} /></label>
      </div>
      <FarmLocationMap
        center={form.latitude !== "" && form.longitude !== "" ? [Number(form.latitude), Number(form.longitude)] : null}
        boundaryPath={boundaryPoints}
        onCenterChange={changeCenter}
        onMapClick={handleMapClick}
        onVertexMove={handleVertexMove}
        onVertexRemove={handleVertexRemove}
        onVertexInsert={handleVertexInsert}
        onFinishDrawing={handleFinishDrawing}
        onAutoFixCrossing={handleAutoFixCrossing}
        drawingMode={drawing}
        showHint={false}
      />
      <div className="twin-editor-actions">
        <button type="button" className="secondary-button" onClick={handleQuickPlotBox}>
          {tx("Quick 4-corner box", "ತ್ವರಿತ 4-ಮೂಲೆ ಪೆಟ್ಟಿಗೆ", "त्वरित 4-कोने बॉक्स")}
        </button>
        <button type="button" className="secondary-button" onClick={() => {
          if (drawing) {
            setDrawing(false);
          } else {
            setBoundaryPoints([]);
            setDrawing(true);
          }
        }}>
          {drawing
            ? tx("Stop drawing", "ಚಿತ್ರಿಸುವುದನ್ನು ನಿಲ್ಲಿಸಿ", "ड्राइंग रोकें")
            : boundaryPoints.length
              ? tx("Redraw boundary", "ಗಡಿ ಮರುರಚಿಸಿ", "सीमा फिर से बनाएं")
              : tx("Draw boundary", "ಗಡಿ ಎಳೆಯಿರಿ", "सीमा बनाएं")}
        </button>
        {drawing && (
          <button type="button" className="secondary-button" onClick={handleFinishDrawing}>
            {tx("Finish boundary", "ಗಡಿ ಪೂರ್ಣಗೊಳಿಸಿ", "सीमा पूर्ण करें")}
          </button>
        )}
        {hasCrossingLines && (
          <button
            type="button"
            className="secondary-button"
            onClick={handleAutoFixCrossing}
            style={{ background: "#dc2626", color: "#ffffff", borderColor: "#dc2626" }}
          >
            {tx("Fix crossing lines", "ಅಡ್ಡಗೆರೆ ಸರಿಪಡಿಸಿ", "क्रॉस लाइन ठीक करें")}
          </button>
        )}
        {boundaryPoints.length > 0 && (
          <button type="button" className="secondary-button" onClick={() => setBoundaryPoints((points) => points.slice(0, -1))}>
            {tx("Undo point", "ಬಿಂದು ಹಿಂಪಡೆಯಿರಿ", "बिंदु पूर्ववत करें")}
          </button>
        )}
        <span className="twin-muted">{tx("Mapped area:", "ಗುರುತಿಸಿದ ವಿಸ್ತೀರ್ಣ:", "चिह्नित क्षेत्रफल:")} {formatNumber(areaSquareMeters / SQUARE_METERS_PER_ACRE, 2)} {tx("acres", "ಎಕರೆ", "एकड़")}</span>
      </div>
      {error && <div className="auth-error" role="alert">{error}</div>}
      <div className="twin-editor-actions">
        <button type="button" className="secondary-button" onClick={onCancel}>{tx("Cancel", "ರದ್ದುಮಾಡಿ", "रद्द करें")}</button>
        <button type="submit" className="primary-button" disabled={saving}>{saving ? tx("Saving...", "ಉಳಿಸಲಾಗುತ್ತಿದೆ...", "सहेजा जा रहा है...") : tx("Save plot", "ಪ್ಲಾಟ್ ಉಳಿಸಿ", "प्लॉट सहेजें")}</button>
      </div>
    </form>
  );
}

function CropCycleEditor({ farm, plotId, onCancel, onSaved }) {
  const { tx } = useLanguage();
  const [form, setForm] = useState({
    cropName: "",
    cropVariety: "",
    sowingDate: "",
    expectedHarvestDate: "",
    irrigationMethod: ""
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const response = await api.post(`/farms/${farm._id}/crops`, {
        ...form,
        ...(plotId ? { plotId } : {})
      });
      onSaved(response.data.cycle);
    } catch (saveError) {
      setError(requestError(saveError, "Could not save crop cycle."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="twin-editor-card" onSubmit={handleSubmit}>
      <div className="twin-section-heading">
        <div><h3>{tx("Register crop cycle", "ಬೆಳೆ ಚಕ್ರ ದಾಖಲಿಸಿ", "फसल चक्र दर्ज करें")}</h3><p>{tx("Stage estimates use these farmer-entered dates.", "ಹಂತಗಳ ಅಂದಾಜು ರೈತರು ನಮೂದಿಸಿದ ದಿನಾಂಕಗಳನ್ನು ಬಳಸುತ್ತದೆ.", "चरण का अनुमान किसान द्वारा दर्ज तारीखों पर आधारित है।")}</p></div>
        <button type="button" className="twin-icon-button" onClick={onCancel} aria-label="Close crop form">×</button>
      </div>
      <div className="twin-form-grid">
        <label>{tx("Crop name", "ಬೆಳೆಯ ಹೆಸರು", "फसल का नाम")}<input value={form.cropName} onChange={(event) => setForm({ ...form, cropName: event.target.value })} required /></label>
        <label>{tx("Variety", "ತಳಿ", "किस्म")}<input value={form.cropVariety} onChange={(event) => setForm({ ...form, cropVariety: event.target.value })} /></label>
        <label>{tx("Sowing date", "ಬಿತ್ತನೆ ದಿನಾಂಕ", "बुवाई की तारीख")}<input type="date" value={form.sowingDate} onChange={(event) => setForm({ ...form, sowingDate: event.target.value })} required /></label>
        <label>{tx("Expected harvest", "ನಿರೀಕ್ಷಿತ ಕೊಯ್ಲು", "अपेक्षित कटाई")}<input type="date" value={form.expectedHarvestDate} onChange={(event) => setForm({ ...form, expectedHarvestDate: event.target.value })} required /></label>
        <label>{tx("Irrigation method", "ನೀರಾವರಿ ವಿಧಾನ", "सिंचाई विधि")}<input value={form.irrigationMethod} onChange={(event) => setForm({ ...form, irrigationMethod: event.target.value })} placeholder={tx("Optional", "ಐಚ್ಛಿಕ", "वैकल्पिक")} /></label>
      </div>
      {error && <div className="auth-error" role="alert">{error}</div>}
      <div className="twin-editor-actions">
        <button type="button" className="secondary-button" onClick={onCancel}>{tx("Cancel", "ರದ್ದುಮಾಡಿ", "रद्द करें")}</button>
        <button type="submit" className="primary-button" disabled={saving}>{saving ? tx("Saving...", "ಉಳಿಸಲಾಗುತ್ತಿದೆ...", "सहेजा जा रहा है...") : tx("Save crop cycle", "ಬೆಳೆ ಚಕ್ರ ಉಳಿಸಿ", "फसल चक्र सहेजें")}</button>
      </div>
    </form>
  );
}

const areaLabel = (farm) => (
  farm?.area == null ? "Unavailable" : `${formatNumber(Number(farm.area), 2)} ${farm.areaUnit || "acres"}`
);

function DigitalTwinDashboard({ farm: initialFarm, onFarmUpdated, setActivePage }) {
  const { tx } = useLanguage();
  const [farms, setFarms] = useState(initialFarm ? [initialFarm] : []);
  const [selectedFarmId, setSelectedFarmId] = useState(initialFarm?._id || "");
  const [farmsLoading, setFarmsLoading] = useState(true);
  const [farmsError, setFarmsError] = useState("");
  const [selectedPlotId, setSelectedPlotId] = useState("");
  const [editor, setEditor] = useState(null);
  const [plotEditor, setPlotEditor] = useState(null);
  const [showCropEditor, setShowCropEditor] = useState(false);
  const [data, setData] = useState(EMPTY_TWIN_DATA);
  const [errors, setErrors] = useState({});
  const [dataLoading, setDataLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let active = true;
    api.get("/farms")
      .then(({ data: response }) => {
        if (!active) return;
        const farmList = Array.isArray(response.farms) ? response.farms : [];
        setFarms(farmList);
        setSelectedFarmId((current) => (
          farmList.some((item) => String(item._id) === String(current))
            ? current
            : farmList[0]?._id || ""
        ));
        setFarmsError("");
      })
      .catch((error) => {
        if (!active) return;
        setFarmsError(requestError(error, "Could not load your farms."));
        if (initialFarm) setFarms([initialFarm]);
      })
      .finally(() => {
        if (active) setFarmsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [initialFarm]);

  const selectedFarm = farms.find((item) => String(item._id) === String(selectedFarmId)) || initialFarm || null;

  useEffect(() => {
    if (!selectedFarm?._id) return undefined;
    let active = true;
    const farmId = selectedFarm._id;
    const plotParams = selectedPlotId ? { plotId: selectedPlotId } : {};
    const requests = {
      plots: api.get(`/farms/${farmId}/plots`),
      cycles: api.get(`/farms/${farmId}/crops`),
      weather: api.get("/weather", { params: { farmId } }),
      soilHistory: api.get("/soil/history", { params: { farmId, ...plotParams } }),
      weatherHistory: api.get("/weather/history", { params: { farmId } }),
      satellite: api.get(`/farms/${farmId}/satellite`, { params: plotParams }),
      satelliteHistory: api.get(`/farms/${farmId}/satellite/history`, { params: plotParams }),
      irrigation: api.get(`/farms/${farmId}/irrigation`, { params: plotParams }),
      irrigationRecords: api.get("/records", {
        params: { farmId, activityType: "Irrigation" }
      }),
      farmRecords: api.get("/records", {
        params: { farmId }
      })
    };

    Promise.all(Object.entries(requests).map(async ([key, request]) => {
      try {
        const response = await request;
        return [key, { data: response.data, error: "" }];
      } catch (error) {
        return [key, {
          data: null,
          error: requestError(error, `${key} data is unavailable.`)
        }];
      }
    })).then(async (results) => {
      if (!active) return;
      const nextData = {};
      const nextErrors = {};
      results.forEach(([key, result]) => {
        if (result.error) {
          nextErrors[key] = result.error;
          if (key === "plots" || key === "cycles") nextData[key] = [];
          else if (key === "soilHistory" || key === "weatherHistory" || key === "satelliteHistory" || key === "irrigationRecords" || key === "farmRecords") nextData[key] = [];
          else nextData[key] = null;
          return;
        }
        const keyMap = {
          plots: "plots",
          cycles: "cycles",
          weather: "weather",
          soilHistory: "history",
          weatherHistory: "history",
          satellite: "monitoring",
          satelliteHistory: "history",
          irrigation: "guidance",
          irrigationRecords: "records",
          farmRecords: "records"
        };
        nextData[key] = result.data[keyMap[key]] ?? null;
      });
      setData((current) => ({ ...current, ...nextData }));
      setErrors(nextErrors);
      if (selectedPlotId && !nextData.plots?.some((plot) => String(plot._id) === String(selectedPlotId))) {
        setSelectedPlotId("");
      }
      try {
        const response = await api.get(`/farms/${farmId}/alerts`);
        if (active) {
          setData((current) => ({ ...current, alerts: response.data.alerts || [] }));
        }
      } catch (error) {
        if (active) {
          setErrors((current) => ({
            ...current,
            alerts: requestError(error, "Farm alerts are unavailable.")
          }));
        }
      } finally {
        if (active) setDataLoading(false);
      }
    });

    return () => {
      active = false;
    };
  }, [selectedFarm?._id, selectedPlotId, refreshKey]);

  const selectedPlot = data.plots.find((plot) => String(plot._id) === String(selectedPlotId)) || null;
  const currentCropCycle = useMemo(() => {
    return data.cycles.find((cycle) => (
      !cycle.actualHarvestDate
      && (cycle.progressPercent == null || cycle.progressPercent < 100)
      && (!selectedPlotId || String(cycle.plot) === String(selectedPlotId))
    )) || data.cycles.find((cycle) => !selectedPlotId || String(cycle.plot) === String(selectedPlotId)) || null;
  }, [data.cycles, selectedPlotId]);
  const latestSoilAssessment = data.soilHistory[0] || null;
  const soilPh = latestSoilAssessment?.soilParameters?.ph?.value;
  const weather = data.weather;
  const satellite = data.satellite;
  const cropStage = currentCropCycle?.currentStage || currentCropCycle?.growthStage || null;
  const mappedPlotOverlays = data.plots.map((plot) => ({
    id: String(plot._id),
    label: plot.plotName,
    path: geoJSONToPolygonPath(plot.boundary)
  })).filter((plot) => plot.path.length >= 3);

  const weatherChartData = data.weatherHistory.map((record) => ({
    date: formatDate(record.sourceFetchedAt),
    temperature: record.weather?.current?.temperatureC ?? null,
    rainfall: record.weather?.current?.rainfallLastHourMm ?? null
  })).reverse();
  const ndviChartData = (satellite?.ndviSeries || []).map((item) => ({
    date: formatDate(item.date),
    ndvi: item.mean
  }));
  const savedNdviChartData = data.satelliteHistory
    .map((item) => ({
      date: formatDate(item.latestObservation || item.retrievedAt),
      ndvi: item.latestNDVI
    }))
    .filter((item) => Number.isFinite(item.ndvi))
    .reverse();
  const displayNdviChartData = ndviChartData.length ? ndviChartData : savedNdviChartData;
  const irrigationChartData = data.irrigationRecords
    .map((record) => ({
      date: formatDate(record.date),
      quantity: Number(record.quantity) || 0,
      unit: record.unit || ""
    }))
    .reverse();
  const alerts = data.alerts;

  const healthSummary = satellite
    ? `NDVI ${satellite.classification}; ${data.irrigation?.status || "irrigation data unavailable"}`
    : "Insufficient satellite data for an overall health summary";
  const updateFarms = async (preferredId) => {
    try {
      const response = await api.get("/farms");
      const list = Array.isArray(response.data.farms) ? response.data.farms : [];
      setFarms(list);
      if (preferredId) setSelectedFarmId(preferredId);
      setFarmsError("");
    } catch (error) {
      setFarmsError(requestError(error, "Could not refresh your farms."));
    }
  };

  const handleFarmSaved = async (savedFarm) => {
    setEditor(null);
    setDataLoading(true);
    setData(EMPTY_TWIN_DATA);
    setErrors({});
    await updateFarms(String(savedFarm._id));
    onFarmUpdated?.(savedFarm);
    setRefreshKey((key) => key + 1);
  };

  const handlePlotSaved = (savedPlot) => {
    setPlotEditor(null);
    setDataLoading(true);
    setData(EMPTY_TWIN_DATA);
    setErrors({});
    if (savedPlot?._id) setSelectedPlotId(String(savedPlot._id));
    setRefreshKey((key) => key + 1);
  };

  const handleCropSaved = () => {
    setShowCropEditor(false);
    setDataLoading(true);
    setData(EMPTY_TWIN_DATA);
    setErrors({});
    setRefreshKey((key) => key + 1);
  };

  const updateCropStage = async (cycle, growthStage) => {
    try {
      await api.patch(`/farms/${selectedFarm._id}/crops/${cycle._id}`, { growthStage });
      setDataLoading(true);
      setErrors({});
      setRefreshKey((key) => key + 1);
    } catch (error) {
      setErrors((current) => ({
        ...current,
        cycles: requestError(error, "Could not update the crop stage.")
      }));
    }
  };

  const acknowledgeAlert = async (alert) => {
    try {
      const response = await api.patch(
        `/farms/${selectedFarm._id}/alerts/${alert._id}/acknowledge`
      );
      setData((current) => ({
        ...current,
        alerts: current.alerts.map((item) => (
          String(item._id) === String(alert._id) ? response.data.alert : item
        ))
      }));
    } catch (error) {
      setErrors((current) => ({
        ...current,
        alerts: requestError(error, "Could not acknowledge this alert.")
      }));
    }
  };

  if (!selectedFarm && farmsLoading) {
    return <div className="panel twin-loading"><RefreshCw className="twin-spin" size={18} /> {tx("Loading farms...", "ಜಮೀನುಗಳನ್ನು ಲೋಡ್ ಮಾಡಲಾಗುತ್ತಿದೆ...", "खेत लोड हो रहे हैं...")}</div>;
  }
  if (!selectedFarm) {
    return (
      <div className="digital-twin">
        {farmsError && <div className="twin-error" role="alert">{farmsError}</div>}
        <div className="panel twin-empty">
          <MapPin size={28} />
          <h2>{tx("No farms are registered", "ಯಾವುದೇ ಜಮೀನುಗಳು ನೋಂದಾಯಿಸಲ್ಪಟ್ಟಿಲ್ಲ", "कोई खेत पंजीकृत नहीं है")}</h2>
          <p>{tx("Add a farm to start its location-aware Digital Twin. You may enter coordinates manually and do not have to share device location.", "ಸ್ಥಳ-ಆಧಾರಿತ ಡಿಜಿಟಲ್ ಟ್ವಿನ್ ಪ್ರಾರಂಭಿಸಲು ಜಮೀನನ್ನು ಸೇರಿಸಿ.", "स्थान-आधारित डिजिटल ट्विन शुरू करने के लिए एक खेत जोड़ें।")}</p>
          <button className="primary-button" onClick={() => setEditor({ mode: "create" })}>
            <Plus size={16} /> {tx("Add farm", "ಜಮೀನು ಸೇರಿಸಿ", "खेत जोड़ें")}
          </button>
        </div>
        {editor && (
          <div className="digital-twin-editor-overlay">
            <FarmSetup
              key="new-farm"
              embedded
              createNewFarm
              onFarmSaved={handleFarmSaved}
              onCancel={() => setEditor(null)}
            />
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="digital-twin">
      <section className="twin-toolbar panel">
        <div>
          <span className="welcome-label">{tx("FARM MONITORING", "ಜಮೀನು ಮೇಲ್ವಿಚಾರಣೆ", "खेत निगरानी")}</span>
          <h2>{tx("Your Digital Twin", "ನಿಮ್ಮ ಡಿಜಿಟಲ್ ಟ್ವಿನ್", "आपका डिजिटल ट्विन")}</h2>
          <p>{tx("External data is shown with its source; unavailable inputs stay unavailable.", "ಬಾಹ್ಯ ದತ್ತಾಂಶವನ್ನು ಅದರ ಮೂಲದೊಂದಿಗೆ ತೋರಿಸಲಾಗುತ್ತದೆ.", "बाहरी डेटा उसके स्रोत के साथ दिखाया जाता है।")}</p>
        </div>
        <div className="twin-toolbar-actions">
          <label className="twin-select-label">{tx("Farm", "ಜಮೀನು", "खेत")}
            <select value={selectedFarmId} onChange={(event) => {
              setSelectedFarmId(event.target.value);
              setSelectedPlotId("");
              setData(EMPTY_TWIN_DATA);
              setErrors({});
              setDataLoading(true);
            }}>
              {farms.map((item) => <option key={item._id} value={item._id}>{item.farmName}</option>)}
            </select>
          </label>
          <button type="button" className="secondary-button" onClick={() => setEditor({ mode: "edit", farm: selectedFarm })}>
            {tx("Edit farm", "ಜಮೀನು ತಿದ್ದುಪಡಿ", "खेत संपादित करें")}
          </button>
          <button type="button" className="primary-button" onClick={() => setEditor({ mode: "create" })}>
            <Plus size={15} /> {tx("Add farm", "ಜಮೀನು ಸೇರಿಸಿ", "खेत जोड़ें")}
          </button>
          <button
            type="button"
            className="twin-refresh-button"
            onClick={() => {
              setDataLoading(true);
              setErrors({});
              setRefreshKey((key) => key + 1);
            }}
            disabled={dataLoading}
            aria-label="Refresh farm data"
          >
            <RefreshCw size={16} className={dataLoading ? "twin-spin" : ""} />
          </button>
        </div>
      </section>

      {farmsError && <div className="twin-error" role="alert">{farmsError}</div>}

      <section className="twin-metric-grid">
        <MetricCard icon={MapPin} label={tx("Farm location", "ಜಮೀನಿನ ಸ್ಥಳ", "खेत का स्थान")} value={selectedFarm.location || tx("Unavailable", "ಲಭ್ಯವಿಲ್ಲ", "उपलब्ध नहीं")} detail={
          selectedFarm.latitude != null && selectedFarm.longitude != null
            ? `${formatNumber(Number(selectedFarm.latitude), 5)}, ${formatNumber(Number(selectedFarm.longitude), 5)}`
            : tx("No coordinates saved", "ನಿರ್ದೇಶಾಂಕಗಳು ಉಳಿಸಲಾಗಿಲ್ಲ", "कोई निर्देशांक सहेजा नहीं गया")
        } />
        <MetricCard icon={Ruler} label={tx("Total farm area", "ಒಟ್ಟು ಜಮೀನು ವಿಸ್ತೀರ್ಣ", "कुल खेत क्षेत्रफल")} value={areaLabel(selectedFarm)} detail={data.plots.length ? `${data.plots.length} ${tx("plots recorded", "ಪ್ಲಾಟ್‌ಗಳು ದಾಖಲಾಗಿವೆ", "प्लॉट दर्ज")}` : tx("Farm profile", "ಜಮೀನು ವಿವರ", "खेत प्रोफ़ाइल")} />
        <MetricCard icon={Sprout} label={tx("Current crop", "ಪ್ರಸ್ತುತ ಬೆಳೆ", "वर्तमान फसल")} value={currentCropCycle?.cropName || selectedPlot?.currentCrop || tx("Not recorded", "ದಾಖಲಾಗಿಲ್ಲ", "दर्ज नहीं")} detail={currentCropCycle?.cropVariety || selectedPlot?.plotName || tx("Add a crop cycle", "ಬೆಳೆ ಚಕ್ರ ಸೇರಿಸಿ", "फसल चक्र जोड़ें")} />
        <MetricCard icon={Cloud} label={tx("Current weather", "ಪ್ರಸ್ತುತ ಹವಾಮಾನ", "वर्तमान मौसम")} value={weather?.current?.temperatureC == null ? tx("Unavailable", "ಲಭ್ಯವಿಲ್ಲ", "उपलब्ध नहीं") : `${formatNumber(weather.current.temperatureC)}°C`} detail={weather?.current?.condition?.description || errors.weather || tx("Weather source unavailable", "ಹವಾಮಾನ ಮೂಲ ಲಭ್ಯವಿಲ್ಲ", "मौसम स्रोत अनुपलब्ध")} tone={weather ? "blue" : "muted"} />
        <MetricCard icon={Droplets} label={tx("Soil health", "ಮಣ್ಣಿನ ಆರೋಗ್ಯ", "मिट्टी का स्वास्थ्य")} value={Number.isFinite(soilPh) ? `pH ${formatNumber(soilPh, 2)}` : tx("Unavailable", "ಲಭ್ಯವಿಲ್ಲ", "उपलब्ध नहीं")} detail={latestSoilAssessment ? `${latestSoilAssessment.source === "SoilGrids" ? tx("Modelled estimate", "ಮಾದರಿ ಅಂದಾಜು", "मॉडल अनुमान") : tx("Laboratory report", "ಪ್ರಯೋಗಾಲಯ ವರದಿ", "प्रयोगशाला रिपोर्ट")} · ${formatDate(latestSoilAssessment.retrievedAt || latestSoilAssessment.createdAt)}` : errors.soilHistory || tx("No linked soil report", "ಮಣ್ಣಿನ ವರದಿ ಲಿಂಕ್ ಆಗಿಲ್ಲ", "कोई मिट्टी रिपोर्ट लिंक नहीं")} />
        <MetricCard icon={Leaf} label={tx("Vegetation health", "ಸಸ್ಯ ಆರೋಗ್ಯ", "वनस्पति स्वास्थ्य")} value={satellite ? `${formatNumber(satellite.latestNDVI, 2)} · ${satellite.classification}` : tx("Unavailable", "ಲಭ್ಯವಿಲ್ಲ", "उपलब्ध नहीं")} detail={satellite ? `Sentinel-2 · ${formatDate(satellite.latestObservation)}` : errors.satellite || tx("Satellite data unavailable", "ಉಪಗ್ರಹ ದತ್ತಾಂಶ ಲಭ್ಯವಿಲ್ಲ", "सैटेलाइट डेटा अनुपलब्ध")} tone={satellite?.classification || "muted"} />
        <MetricCard icon={Wheat} label={tx("Crop growth stage", "ಬೆಳೆ ಬೆಳವಣಿಗೆಯ ಹಂತ", "फसल विकास चरण")} value={cropStage || tx("Unavailable", "ಲಭ್ಯವಿಲ್ಲ", "उपलब्ध नहीं")} detail={currentCropCycle?.stageSource === "farmer-updated" ? tx("Farmer-updated", "ರೈತರಿಂದ ನವೀಕರಿಸಲಾಗಿದೆ", "किसान द्वारा अपडेट") : currentCropCycle ? tx("Estimated from farmer-entered dates", "ರೈತರು ನೀಡಿದ ದಿನಾಂಕಗಳಿಂದ ಅಂದಾಜು", "किसान द्वारा दर्ज तारीखों से अनुमानित") : tx("No crop cycle", "ಬೆಳೆ ಚಕ್ರ ಇಲ್ಲ", "कोई फसल चक्र नहीं")} />
        <MetricCard icon={Droplets} label={tx("Irrigation status", "ನೀರಾವರಿ ಸ್ಥಿತಿ", "सिंचाई स्थिति")} value={data.irrigation?.status || tx("Insufficient data", "ಸಾಕಷ್ಟು ದತ್ತಾಂಶವಿಲ್ಲ", "अपर्याप्त डेटा")} detail={data.irrigation?.recommendedTiming || errors.irrigation || tx("Guidance unavailable", "ಮಾರ್ಗದರ್ಶನ ಲಭ್ಯವಿಲ್ಲ", "सलाह उपलब्ध नहीं")} />
        <MetricCard icon={Sprout} label={tx("Farm health overview", "ಜಮೀನು ಆರೋಗ್ಯ ಸಾರಾಂಶ", "खेत स्वास्थ्य सारांश")} value={satellite ? tx("Monitoring available", "ಮೇಲ್ವಿಚಾರಣೆ ಲಭ್ಯವಿದೆ", "निगरानी उपलब्ध है") : tx("Data limited", "ದತ್ತಾಂಶ ಸೀಮಿತವಾಗಿದೆ", "डेटा सीमित है")} detail={healthSummary} tone={satellite?.classification || "muted"} />
      </section>

      <section className="twin-main-grid">
        <div className="panel twin-map-panel">
          <div className="twin-section-heading">
            <div><h3>{tx("Farm map", "ಜಮೀನು ನಕ್ಷೆ", "खेत का मानचित्र")}</h3><p>{selectedFarm.village || selectedFarm.location}{selectedFarm.district ? ` · ${selectedFarm.district}` : ""}{selectedFarm.state ? ` · ${selectedFarm.state}` : ""}</p></div>
            <label className="twin-select-label">{tx("Plot", "ಪ್ಲಾಟ್", "प्लॉट")}
              <select value={selectedPlotId} onChange={(event) => {
                setSelectedPlotId(event.target.value);
                setData(EMPTY_TWIN_DATA);
                setErrors({});
                setDataLoading(true);
              }}>
                <option value="">{tx("Entire farm", "ಸಂಪೂರ್ಣ ಜಮೀನು", "पूरा खेत")}</option>
                {data.plots.map((plot) => <option key={plot._id} value={plot._id}>{plot.plotName}</option>)}
              </select>
            </label>
          </div>
          <FarmLocationMap
            center={selectedPlot?.latitude != null && selectedPlot?.longitude != null
              ? [Number(selectedPlot.latitude), Number(selectedPlot.longitude)]
              : selectedFarm.latitude != null && selectedFarm.longitude != null
                ? [Number(selectedFarm.latitude), Number(selectedFarm.longitude)]
                : null}
            boundaryPath={geoJSONToPolygonPath(selectedFarm.boundary)}
            overlays={mappedPlotOverlays}
            selectedOverlayId={selectedPlotId}
            onOverlaySelect={(plotId) => {
              setSelectedPlotId(plotId);
              setData(EMPTY_TWIN_DATA);
              setErrors({});
              setDataLoading(true);
            }}
            interactive={false}
            showHint={false}
          />
          <div className="twin-map-footer">
            <span><i className="twin-map-legend farm" /> {tx("Farm boundary", "ಜಮೀನಿನ ಗಡಿ", "खेत की सीमा")}</span>
            <span><i className="twin-map-legend plot" /> {tx("Plots (select on map)", "ಪ್ಲಾಟ್‌ಗಳು (ನಕ್ಷೆಯಲ್ಲಿ ಆಯ್ಕೆಮಾಡಿ)", "प्लॉट (मानचित्र पर चुनें)")}</span>
            <button type="button" className="secondary-button" onClick={() => setPlotEditor({ mode: "create" })}>
              <Plus size={14} /> {tx("Add plot", "ಪ್ಲಾಟ್ ಸೇರಿಸಿ", "प्लॉट जोड़ें")}
            </button>
            {selectedPlot && (
              <button type="button" className="secondary-button" onClick={() => setPlotEditor({ mode: "edit", plot: selectedPlot })}>
                {tx("Edit plot", "ಪ್ಲಾಟ್ ತಿದ್ದುಪಡಿ", "प्लॉट संपादित करें")}
              </button>
            )}
          </div>
          {data.plots.length === 0 && <p className="twin-muted">{tx("No plots are recorded yet. Add a plot and optionally draw its boundary.", "ಇನ್ನೂ ಯಾವುದೇ ಪ್ಲಾಟ್‌ಗಳು ದಾಖಲಾಗಿಲ್ಲ. ಹೊಸ ಪ್ಲಾಟ್ ಸೇರಿಸಿ.", "अभी तक कोई प्लॉट दर्ज नहीं है। नया प्लॉट जोड़ें।")}</p>}
        </div>

        <div className="panel twin-vegetation-panel">
          <div className="twin-section-heading">
            <div><h3>{tx("Vegetation monitoring", "ಸಸ್ಯವರ್ಗದ ಮೇಲ್ವಿಚಾರಣೆ", "वनस्पति निगरानी")}</h3><p>Sentinel-2 L2A · {tx("NDVI estimates", "NDVI ಅಂದಾಜುಗಳು", "NDVI अनुमान")}</p></div>
            {satellite?.classification && <span className={`twin-status-pill twin-tone-${satellite.classification}`}>{satellite.classification}</span>}
          </div>
          {satellite?.imagery?.status === "available" ? (
            <figure className="twin-satellite-image">
              <img src={satellite.imagery.dataUri} alt="Colorized Sentinel-2 NDVI image for the selected farm area" />
              <figcaption>Real Sentinel-2 imagery, colorized by NDVI. Latest observation: {formatDate(satellite.latestObservation)}.</figcaption>
            </figure>
          ) : (
            <div className="twin-unavailable">
              <Leaf size={22} />
              <strong>{tx("Satellite imagery unavailable", "ಉಪಗ್ರಹ ಚಿತ್ರ ಲಭ್ಯವಿಲ್ಲ", "सैटेलाइट इमेजरी उपलब्ध नहीं है")}</strong>
              <p>{satellite?.imagery?.message || errors.satellite || tx("Configure CDSE credentials and a valid farm area to retrieve satellite data.", "ಉಪಗ್ರಹ ದತ್ತಾಂಶವನ್ನು ಪಡೆಯಲು ಮಾನ್ಯ ಜಮೀನಿನ ವಿಸ್ತೀರ್ಣವನ್ನು ಹೊಂದಿಸಿ.", "सैटेलाइट डेटा प्राप्त करने के लिए मान्य खेत क्षेत्र सेट करें।")}</p>
            </div>
          )}
          <p className="twin-data-note">{satellite?.classificationNote || tx("NDVI is a satellite-derived estimate; it is not a crop diagnosis.", "NDVI ಉಪಗ್ರಹ ಆಧಾರಿತ ಅಂದಾಜು ಮಾತ್ರ.", "NDVI केवल उपग्रह आधारित अनुमान है।")}</p>
        </div>
      </section>

      <section className="twin-chart-grid">
        <div className="panel twin-chart-panel">
          <div className="twin-section-heading"><div><h3>{tx("Weather snapshots", "ಹವಾಮಾನ ದಾಖಲೆಗಳು", "मौसम स्नैपशॉट")}</h3><p>{tx("Observed temperature and one-hour rainfall at each saved fetch time.", "ಪ್ರತಿ ಸಮಯದಲ್ಲೂ ದಾಖಲಾದ ಉಷ್ಣಾಂಶ ಮತ್ತು ಮಳೆ.", "प्रत्येक सहेजे गए समय पर दर्ज तापमान और वर्षा।")}</p></div></div>
          {weatherChartData.length ? (
            <ResponsiveContainer width="100%" height={230}>
              <LineChart data={weatherChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e9eee9" />
                <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                <YAxis yAxisId="temperature" tick={{ fontSize: 10 }} />
                <YAxis yAxisId="rainfall" orientation="right" tick={{ fontSize: 10 }} />
                <Tooltip />
                <Line yAxisId="temperature" type="monotone" dataKey="temperature" name="Temperature °C" stroke="#e49a39" connectNulls />
                <Line yAxisId="rainfall" type="monotone" dataKey="rainfall" name="Rain last hour mm" stroke="#3989c9" connectNulls />
              </LineChart>
            </ResponsiveContainer>
          ) : <p className="twin-muted">{errors.weatherHistory || "Weather history will appear after successful farm weather lookups."}</p>}
        </div>

        <div className="panel twin-chart-panel">
          <div className="twin-section-heading"><div><h3>{tx("NDVI history", "NDVI ಇತಿಹಾಸ", "NDVI इतिहास")}</h3><p>{tx("Ten-day Sentinel-2 mean series; gaps are not interpolated.", "ಹತ್ತು ದಿನಗಳ Sentinel-2 ಸರಾಸರಿ ಶ್ರೇಣಿ.", "दस-दिवसीय Sentinel-2 औसत श्रृंखला।")}</p></div></div>
          {displayNdviChartData.length ? (
            <ResponsiveContainer width="100%" height={230}>
              <AreaChart data={displayNdviChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e9eee9" />
                <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                <YAxis domain={[-1, 1]} tick={{ fontSize: 10 }} />
                <Tooltip />
                <Area type="monotone" dataKey="ndvi" name="NDVI" stroke="#2d8a4b" fill="#cfe8d2" connectNulls={false} />
              </AreaChart>
            </ResponsiveContainer>
          ) : <p className="twin-muted">{errors.satellite || "NDVI history will appear after a successful satellite lookup."}</p>}
        </div>
      </section>

      <section className="twin-detail-grid">
        <div className="panel">
          <div className="twin-section-heading">
            <div><h3>{tx("Crop lifecycle", "ಬೆಳೆ ಜೀವನ ಚಕ್ರ", "फसल जीवन चक्र")}</h3><p>{tx("Timeline estimated from farmer-entered dates unless a stage was manually updated.", "ರೈತರು ನಮೂದಿಸಿದ ದಿನಾಂಕಗಳ ಆಧಾರದ ವೇಳಾಪಟ್ಟಿ.", "किसान द्वारा दर्ज तारीखों पर आधारित समयरेखा।")}</p></div>
            <button type="button" className="secondary-button" onClick={() => setShowCropEditor(true)}><Plus size={14} /> {tx("Add crop", "ಬೆಳೆ ಸೇರಿಸಿ", "फसल जोड़ें")}</button>
          </div>
          {currentCropCycle ? (
            <div className="twin-crop-detail">
              <div><strong>{currentCropCycle.cropName}</strong>{currentCropCycle.cropVariety && <span>{currentCropCycle.cropVariety}</span>}</div>
              <p>Sown {formatDate(currentCropCycle.sowingDate)} · Expected harvest {formatDate(currentCropCycle.expectedHarvestDate)} · {currentCropCycle.durationDays} days</p>
              {currentCropCycle.progressPercent != null && (
                <>
                  <small className="twin-muted">Estimated share of expected duration elapsed</small>
                  <ResponsiveContainer width="100%" height={74}>
                    <BarChart
                      layout="vertical"
                      data={[{
                        label: "Crop timeline",
                        elapsed: currentCropCycle.progressPercent,
                        remaining: 100 - currentCropCycle.progressPercent
                      }]}
                      margin={{ top: 0, right: 12, bottom: 0, left: 0 }}
                    >
                      <XAxis type="number" domain={[0, 100]} hide />
                      <YAxis type="category" dataKey="label" width={90} tick={{ fontSize: 9 }} />
                      <Tooltip />
                      <Bar dataKey="elapsed" name="Elapsed (%)" stackId="duration" fill="#398b52" />
                      <Bar dataKey="remaining" name="Remaining (%)" stackId="duration" fill="#e5eee5" />
                    </BarChart>
                  </ResponsiveContainer>
                </>
              )}
              <div className="twin-stage-update">
                <label>{tx("Growth stage", "ಬೆಳವಣಿಗೆಯ ಹಂತ", "विकास चरण")}
                  <select
                    value={currentCropCycle.stageUpdatedManually ? currentCropCycle.growthStage : ""}
                    onChange={(event) => event.target.value && updateCropStage(currentCropCycle, event.target.value)}
                  >
                    <option value="">{tx("Estimated:", "ಅಂದಾಜು:", "अनुमानित:")} {currentCropCycle.currentStage}</option>
                    {CROP_STAGES.map((stage) => <option key={stage} value={stage}>{stage} ({tx("set manually", "ಕೈಯಾರೆ ಹೊಂದಿಸಿ", "मैनुअल सेट करें")})</option>)}
                  </select>
                </label>
                {currentCropCycle.stageUpdatedManually && <small>{tx("Farmer-updated stage", "ರೈತರಿಂದ ನವೀಕರಿಸಿದ ಹಂತ", "किसान द्वारा अपडेट चरण")}</small>}
              </div>
            </div>
          ) : (
            <div className="twin-unavailable"><Sprout size={22} /><strong>{tx("No active crop cycle", "ಯಾವುದೇ ಸಕ್ರಿಯ ಬೆಳೆ ಚಕ್ರವಿಲ್ಲ", "कोई सक्रिय फसल चक्र नहीं")}</strong><p>{tx("Register crop, sowing date, and expected harvest date to view the lifecycle.", "ಜೀವನ ಚಕ್ರವನ್ನು ನೋಡಲು ಬೆಳೆ ಮತ್ತು ಬಿತ್ತನೆ ದಿನಾಂಕವನ್ನು ದಾಖಲಿಸಿ.", "जीवन चक्र देखने के लिए फसल और बुवाई की तारीख दर्ज करें।")}</p></div>
          )}
          {data.cycles.some((cycle) => cycle._id !== currentCropCycle?._id) && (
            <div className="twin-previous-crops">
              <strong>Other recorded crop cycles</strong>
              {data.cycles
                .filter((cycle) => cycle._id !== currentCropCycle?._id)
                .slice(0, 3)
                .map((cycle) => (
                  <p key={cycle._id}>{cycle.cropName} · {formatDate(cycle.sowingDate)}–{formatDate(cycle.expectedHarvestDate)} · {cycle.currentStage || cycle.growthStage}</p>
                ))}
            </div>
          )}
          <p className="twin-data-note">The expected harvest date is farmer-entered; the timeline is a planning estimate, not sensor-measured crop growth.</p>
        </div>

        <div className="panel">
          <div className="twin-section-heading"><div><h3>{tx("Irrigation guidance", "ನೀರಾವರಿ ಮಾರ್ಗದರ್ಶನ", "सिंचाई मार्गदर्शन")}</h3><p>{tx("Forecast + crop stage + available soil context", "ಮುನ್ಸೂಚನೆ + ಬೆಳೆ ಹಂತ + ಮಣ್ಣಿನ ಮಾಹಿತಿ", "पूर्वानुमान + फसल चरण + मिट्टी संदर्भ")}</p></div></div>
          {data.irrigation ? (
            <>
              <span className={`twin-status-pill ${data.irrigation.status === "insufficient-data" ? "twin-tone-muted" : "twin-tone-info"}`}>{data.irrigation.status.replaceAll("-", " ")}</span>
              <p className="twin-irrigation-copy">{data.irrigation.recommendation}</p>
              <p><strong>{tx("Suggested timing:", "ಸೂಚಿಸಿದ ಸಮಯ:", "सुझाया गया समय:")}</strong> {data.irrigation.recommendedTiming}</p>
              {data.irrigation.missingInputs?.length > 0 && (
                <p className="twin-muted"><strong>{tx("Missing:", "ಕಾಣೆಯಾಗಿದೆ:", "अनुपलब्ध:")}</strong> {data.irrigation.missingInputs.join(", ")}</p>
              )}
              <p className="twin-data-note">{data.irrigation.notes?.join(" ")}</p>
            </>
          ) : <p className="twin-muted">{errors.irrigation || tx("Irrigation guidance unavailable.", "ನೀರಾವರಿ ಮಾರ್ಗದರ್ಶನ ಲಭ್ಯವಿಲ್ಲ.", "सिंचाई सलाह उपलब्ध नहीं है।")}</p>}
          {irrigationChartData.length > 0 && (
            <div className="twin-irrigation-history">
              <strong>Recorded irrigation activities</strong>
              <ResponsiveContainer width="100%" height={150}>
                <BarChart data={irrigationChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e9eee9" />
                  <XAxis dataKey="date" tick={{ fontSize: 9 }} />
                  <YAxis tick={{ fontSize: 9 }} />
                  <Tooltip />
                  <Bar dataKey="quantity" name="Recorded quantity" fill="#4a9b70" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
              <small>Only farmer-recorded quantities are graphed; units may differ.</small>
            </div>
          )}
        </div>

        <div className="panel">
          <div className="twin-section-heading">
            <div><h3>{tx("Soil report", "ಮಣ್ಣಿನ ವರದಿ", "मिट्टी रिपोर्ट")}</h3><p>{tx("SoilGrids values are modelled; lab results remain separate.", "SoilGrids ಮೌಲ್ಯಗಳು ಮಾದರಿ ಅಂದಾಜುಗಳಾಗಿವೆ.", "SoilGrids मान मॉडल अनुमान हैं।")}</p></div>
            {setActivePage && <button type="button" className="secondary-button" onClick={() => setActivePage("Fertilizer & Soil")}>{tx("Open soil module", "ಮಣ್ಣಿನ ವಿಭಾಗ ತೆರೆಯಿರಿ", "मिट्टी मॉड्यूल खोलें")}</button>}
          </div>
          {latestSoilAssessment ? (
            <>
              <p className="twin-soil-source">{latestSoilAssessment.source === "SoilGrids" ? "Modeled SoilGrids estimates" : "Laboratory test"} · {formatDate(latestSoilAssessment.retrievedAt || latestSoilAssessment.createdAt)}</p>
              <div className="twin-soil-values">
                {[
                  ["pH", "ph"], ["Nitrogen", "nitrogen"], ["Organic carbon", "organicCarbon"],
                  ["Clay", "clay"], ["Sand", "sand"], ["Silt", "silt"], ["CEC", "cec"]
                ].map(([label, key]) => {
                  const parameter = latestSoilAssessment.soilParameters?.[key];
                  return (
                    <div key={key}>
                      <span>{label}</span>
                      <strong>{parameter?.value == null ? "Unavailable" : `${formatNumber(parameter.value, 2)} ${parameter.unit || ""}`}</strong>
                      {parameter?.modelled && <small>Modeled</small>}
                    </div>
                  );
                })}
              </div>
              {data.soilHistory.length > 1 && (
                <div className="twin-previous-crops">
                  <strong>Previous soil reports</strong>
                  {data.soilHistory.slice(1, 4).map((report) => (
                    <p key={report._id}>
                      {formatDate(report.retrievedAt || report.createdAt)} · {report.source === "SoilGrids" ? "Modelled" : "Laboratory"} · pH {formatNumber(report.soilParameters?.ph?.value, 2)}
                    </p>
                  ))}
                </div>
              )}
            </>
          ) : <p className="twin-muted">{errors.soilHistory || "No soil report is linked to this farm."}</p>}
        </div>

        <div className="panel twin-weather-detail">
          <div className="twin-section-heading"><div><h3>{tx("Weather & 5-day outlook", "ಹವಾಮಾನ ಮತ್ತು 5-ದಿನದ ಮುನ್ಸೂಚನೆ", "मौसम और 5-दिन का पूर्वानुमान")}</h3><p>{tx("OpenWeather · forecast, not an official warning", "OpenWeather · ಮುನ್ಸೂಚನೆ ಮಾತ್ರ", "OpenWeather · केवल पूर्वानुमान")}</p></div></div>
          {weather ? (
            <>
              <div className="twin-weather-facts">
                <span>{tx("Humidity", "ಆರ್ದ್ರತೆ", "नमी")} <strong>{weather.current.humidityPercent == null ? tx("Unavailable", "ಲಭ್ಯವಿಲ್ಲ", "उपलब्ध नहीं") : `${weather.current.humidityPercent}%`}</strong></span>
                <span>{tx("Rain last hour", "ಕಳೆದ ಗಂಟೆಯ ಮಳೆ", "पिछले घंटे की बारिश")} <strong>{weather.current.rainfallLastHourMm == null ? tx("Unavailable", "ಲಭ್ಯವಿಲ್ಲ", "उपलब्ध नहीं") : `${formatNumber(weather.current.rainfallLastHourMm, 1)} mm`}</strong></span>
                <span>{tx("Wind", "ಗಾಳಿ", "हवा")} <strong>{weather.current.windSpeedKph == null ? tx("Unavailable", "ಲಭ್ಯವಿಲ್ಲ", "उपलब्ध नहीं") : `${formatNumber(weather.current.windSpeedKph)} km/h`}</strong></span>
                <span>{tx("Condition", "ಸ್ಥಿತಿ", "स्थिति")} <strong>{weather.current.condition?.description || tx("Unavailable", "ಲಭ್ಯವಿಲ್ಲ", "उपलब्ध नहीं")}</strong></span>
              </div>
              <div className="twin-forecast-list">
                {(weather.daily || []).map((day) => (
                  <div key={day.date}>
                    <strong>{formatDate(day.date)}</strong>
                    <span>{day.condition?.description || "Unavailable"}</span>
                    <small>{day.temperatureMinC == null || day.temperatureMaxC == null
                      ? "Temperature unavailable"
                      : `${formatNumber(day.temperatureMinC)}–${formatNumber(day.temperatureMaxC)}°C`}
                    </small>
                    <small>{day.rainfallMm == null ? "Rain unavailable" : `${formatNumber(day.rainfallMm)} mm forecast`}</small>
                  </div>
                ))}
              </div>
            </>
          ) : <p className="twin-muted">{errors.weather || "Weather and forecast data unavailable."}</p>}
        </div>

        <div className="panel">
          <div className="twin-section-heading"><div><h3>{tx("Farm alerts", "ಜಮೀನು ಎಚ್ಚರಿಕೆಗಳು", "खेत अलर्ट")}</h3><p>{tx("Alerts reflect available forecasts, estimates, and farmer-entered dates.", "ಲಭ್ಯವಿರುವ ಮುನ್ಸೂಚನೆ ಮತ್ತು ಅಂದಾಜುಗಳ ಆಧಾರದ ಎಚ್ಚರಿಕೆಗಳು.", "उपलब्ध पूर्वानुमान और अनुमानों के आधार पर अलर्ट।")}</p></div></div>
          {alerts.length ? (
            <div className="twin-alert-list">
              {alerts.map((alert, index) => (
                <article className={`twin-alert twin-alert-${alert.severity || "info"}`} key={`${alert.type}-${index}`}>
                  <AlertTriangle size={17} />
                  <div>
                    <strong>{alert.title}</strong>
                    <p>{alert.message}</p>
                    <small>{alert.source} · {formatDate(alert.observedAt)}</small>
                    {alert.acknowledgedAt
                      ? <small className="twin-alert-acknowledged">{tx("Acknowledged", "ಗಮನಿಸಲಾಗಿದೆ", "स्वीकृत")}</small>
                      : <button type="button" className="twin-alert-action" onClick={() => acknowledgeAlert(alert)}>{tx("Acknowledge", "ಗಮನಿಸಿ", "स्वीकार करें")}</button>}
                  </div>
                </article>
              ))}
            </div>
          ) : <p className="twin-muted">{errors.alerts || tx("No alerts are available from recent stored data. This does not confirm the farm is risk-free.", "ಇತ್ತೀಚಿನ ದತ್ತಾಂಶದಿಂದ ಯಾವುದೇ ಎಚ್ಚರಿಕೆಗಳಿಲ್ಲ.", "हाल के डेटा से कोई अलर्ट उपलब्ध नहीं है।")}</p>}
        </div>

        <div className="panel">
          <div className="twin-section-heading">
            <div><h3>{tx("Farm History Timeline", "ಕೃಷಿ ಇತಿಹಾಸ ಕಾಲಾನುಕ್ರಮ", "खेत इतिहास समयरेखा")}</h3><p>{tx("Chronological field activities logged in Farm History.", "ಕೃಷಿ ಇತಿಹಾಸದಲ್ಲಿ ದಾಖಲಾದ ಚಟುವಟಿಕೆಗಳು.", "खेत इतिहास में दर्ज गतिविधियां।")}</p></div>
            {setActivePage && <button type="button" className="secondary-button" onClick={() => setActivePage("Farm History")}>{tx("Open Farm History", "ಕೃಷಿ ಇತಿಹಾಸ ತೆರೆಯಿರಿ", "खेत इतिहास खोलें")}</button>}
          </div>
          {Array.isArray(data.farmRecords) && data.farmRecords.length > 0 ? (
            <ol style={{ margin: 0, paddingLeft: "18px", display: "flex", flexDirection: "column", gap: "8px" }}>
              {data.farmRecords
                .slice()
                .sort((a, b) => new Date(b.date || b.createdAt).getTime() - new Date(a.date || a.createdAt).getTime())
                .slice(0, 8)
                .map((rec, idx) => (
                  <li key={rec._id || idx} style={{ fontSize: "13px", color: "#1e293b" }}>
                    <strong>{rec.activityType}</strong> — {rec.cropName}
                    {rec.quantity ? ` (${rec.quantity} ${rec.unit || ""})` : ""}
                    {rec.cost ? ` · ₹${Number(rec.cost).toLocaleString("en-IN")}` : ""}
                    <span style={{ display: "block", fontSize: "11px", color: "#64748b" }}>
                      {formatDate(rec.date || rec.createdAt)}{rec.notes ? ` · ${rec.notes}` : ""}
                    </span>
                  </li>
                ))}
            </ol>
          ) : (
            <p className="twin-muted">{errors.farmRecords || "No past farm history records recorded yet. Log activities in Farm History to build your timeline."}</p>
          )}
        </div>
      </section>

      {dataLoading && <div className="twin-loading-inline"><RefreshCw size={14} className="twin-spin" /> Refreshing connected data…</div>}

      {editor && (
        <div className="digital-twin-editor-overlay">
          <FarmSetup
            key={editor.mode === "edit" ? String(editor.farm._id) : "new-farm"}
            embedded
            existingFarm={editor.farm || null}
            createNewFarm={editor.mode === "create"}
            onFarmSaved={handleFarmSaved}
            onCancel={() => setEditor(null)}
          />
        </div>
      )}
      {plotEditor && (
        <div className="digital-twin-editor-overlay">
          <PlotEditor
            key={plotEditor.mode === "edit" ? String(plotEditor.plot._id) : "new-plot"}
            farm={selectedFarm}
            plot={plotEditor.plot || null}
            onCancel={() => setPlotEditor(null)}
            onSaved={handlePlotSaved}
          />
        </div>
      )}
      {showCropEditor && (
        <div className="digital-twin-editor-overlay">
          <CropCycleEditor
            farm={selectedFarm}
            plotId={selectedPlotId}
            onCancel={() => setShowCropEditor(false)}
            onSaved={handleCropSaved}
          />
        </div>
      )}
    </div>
  );
}

export default function DigitalTwin({ farm, onFarmUpdated }) {
  const navigate = useNavigate();

  const handleNavigatePage = useCallback((pageName) => {
    navigate(getPathForPage(pageName));
  }, [navigate]);

  return (
    <ModuleLayout
      title="Farm Digital Twin"
      subtitle="Monitor mapped plots, crop phenology, SoilGrids layers, NDVI trends, and farm history timeline."
      icon={MapIcon}
    >
      <div className="digital-twin-module">
        <DigitalTwinDashboard
          farm={farm}
          setActivePage={handleNavigatePage}
          onFarmUpdated={onFarmUpdated}
        />
      </div>
    </ModuleLayout>
  );
}
