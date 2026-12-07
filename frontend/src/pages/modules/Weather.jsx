import { useEffect, useState } from "react";
import { CheckCircle2, CloudRain, CloudSun, Droplets, MapPin, RotateCcw, Search, ShieldAlert, ShieldCheck } from "lucide-react";
import api from "../../services/api";
import useWeather from "../../hooks/useWeather";
import formatWeatherTime from "../../utils/formatWeatherTime";
import ModuleLayout from "../../components/ModuleLayout";
import SourceBadge from "../../components/SourceBadge";
import VoiceInputButton from "../../components/VoiceInputButton";
import { useLanguage } from "../../utils/LanguageContext";

const KARNATAKA_QUICK_DISTRICTS = [
  "Raichur", "Bengaluru", "Mysuru", "Hubballi", "Dharwad",
  "Belagavi", "Kalaburagi", "Ballari", "Mandya", "Vijayapura", "Shivamogga", "Mangaluru"
];

export default function Weather({ farm }) {
  const { tx } = useLanguage();
  const [searchQuery, setSearchQuery] = useState("");
  const [activeLocation, setActiveLocation] = useState(farm?.location || farm?.district || "Raichur");
  const [isCustomSearch, setIsCustomSearch] = useState(false);
  const [rainfallData, setRainfallData] = useState(null);
  const [rainfallLoading, setRainfallLoading] = useState(false);

  const targetLocation = isCustomSearch ? activeLocation : (farm?.location || "Raichur");
  const targetLat = isCustomSearch ? null : farm?.latitude;
  const targetLon = isCustomSearch ? null : farm?.longitude;
  const targetFarmId = isCustomSearch ? null : farm?._id;

  const { weather, loading, error, retry } = useWeather(targetLocation, "Karnataka", targetLat, targetLon, targetFarmId);

  const location = weather?.location;
  const current = weather?.current;
  const timezoneOffsetSeconds = location?.timezoneOffsetSeconds || 0;
  const hasFarmLocation = Boolean(isCustomSearch || farm?.location?.trim() || (farm?.latitude && farm?.longitude));

  useEffect(() => {
    let isMounted = true;
    setRainfallLoading(true);
    const queryDistrict = isCustomSearch ? activeLocation : (farm?.district || farm?.location || "Raichur");
    api.get(`/datasets/rainfall?district=${encodeURIComponent(queryDistrict)}&limit=5`)
      .then((res) => {
        if (isMounted && res.data?.success && res.data.data?.length > 0) setRainfallData(res.data.data[0]);
      })
      .catch(() => {})
      .finally(() => {
        if (isMounted) setRainfallLoading(false);
      });
    return () => { isMounted = false; };
  }, [activeLocation, isCustomSearch, farm?.district, farm?.location]);

  const handleSearch = (e) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    setActiveLocation(searchQuery.trim());
    setIsCustomSearch(true);
  };

  const handleDistrictSelect = (dist) => {
    setSearchQuery(dist);
    setActiveLocation(dist);
    setIsCustomSearch(true);
  };

  const handleResetLocation = () => {
    setSearchQuery("");
    setActiveLocation(farm?.location || farm?.district || "Raichur");
    setIsCustomSearch(false);
  };

  const formatTime = (date) => formatWeatherTime(date, timezoneOffsetSeconds, { hour: "2-digit", minute: "2-digit" });
  const formatDay = (date) => formatWeatherTime(date, timezoneOffsetSeconds, { weekday: "short", month: "short", day: "numeric" });

  return (
    <ModuleLayout
      title="Weather Intelligence"
      subtitle="Live agro-meteorological forecasts paired with IMD & KSNDMC rainfall normals."
      icon={CloudSun}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
        <div className="panel" style={{ background: "linear-gradient(135deg, #f0fdf4 0%, #ecfdf5 100%)", border: "1px solid #bbf7d0" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px", flexWrap: "wrap", gap: "10px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
              <MapPin size={18} color="#16a34a" aria-hidden="true" />
              <h3 style={{ margin: 0, fontSize: "16px", color: "#166534" }}>{tx("Change Location & Agro-Climatic Intelligence", "ಸ್ಥಳ ಬದಲಿಸಿ ಮತ್ತು ಕೃಷಿ-ಹವಾಮಾನ ಮಾಹಿತಿ", "स्थान बदलें और कृषि-मौसम जानकारी")}</h3>
              <SourceBadge source={weather?.cacheHit ? "fallback" : "live_api"} />
            </div>
            {isCustomSearch && (
              <button type="button" onClick={handleResetLocation} className="secondary-button">
                <RotateCcw size={14} aria-hidden="true" /> {tx("Revert to Farm Location", "ಜಮೀನಿನ ಸ್ಥಳಕ್ಕೆ ಹಿಂತಿರುಗಿ", "खेत के स्थान पर लौटें")}
              </button>
            )}
          </div>

          <form onSubmit={handleSearch} style={{ display: "flex", gap: "10px", marginBottom: "12px", flexWrap: "wrap", alignItems: "center" }}>
            <label htmlFor="weather-location-search" style={{ flex: 1, minWidth: "200px", position: "relative" }}>
              <span className="sr-only">{tx("Search district or taluk", "ಜಿಲ್ಲೆ ಅಥವಾ ತಾಲೂಕು ಹುಡುಕಿ", "जिला या तालुका खोजें")}</span>
              <Search size={18} aria-hidden="true" style={{ position: "absolute", left: "12px", top: "50%", transform: "translateY(-50%)", color: "#64748b" }} />
              <input
                id="weather-location-search"
                type="text"
                placeholder={tx("Search Karnataka district or taluk...", "ಕರ್ನಾಟಕದ ಜಿಲ್ಲೆ ಅಥವಾ ತಾಲೂಕು ಹುಡುಕಿ...", "जिला या तालुका खोजें...")}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{ width: "100%", paddingLeft: "38px" }}
              />
            </label>
            <VoiceInputButton
              compact
              ariaLabel="Speak district name"
              onTranscript={(spoken) => {
                setSearchQuery(spoken);
                setActiveLocation(spoken);
                setIsCustomSearch(true);
              }}
            />
            <button type="submit" className="primary-button">{tx("Search Weather", "ಹವಾಮಾನ ಹುಡುಕಿ", "मौसम खोजें")}</button>
          </form>

          <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
            <span style={{ fontSize: "12px", fontWeight: 600, color: "#374151" }}>{tx("Quick Districts:", "ಪ್ರಮುಖ ಜಿಲ್ಲೆಗಳು:", "प्रमुख जिले:")}</span>
            {KARNATAKA_QUICK_DISTRICTS.map((dist) => (
              <button
                key={dist}
                type="button"
                onClick={() => handleDistrictSelect(dist)}
                style={{
                  background: activeLocation.toLowerCase().includes(dist.toLowerCase()) ? "#16a34a" : "#ffffff",
                  color: activeLocation.toLowerCase().includes(dist.toLowerCase()) ? "#ffffff" : "#374151",
                  border: "1px solid #d1d5db", padding: "4px 10px", borderRadius: "16px", fontSize: "11px", cursor: "pointer"
                }}
              >
                {dist}
              </button>
            ))}
          </div>
        </div>

        <div className="weather-grid" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: "1.25rem" }}>
          <div className="panel weather-preview">
            <div className="panel-header">
              <div>
                <h3>{tx("Current conditions", "ಪ್ರಸ್ತುತ ಹವಾಮಾನ ಸ್ಥಿತಿ", "वर्तमान मौसम स्थिति")}</h3>
                <p>{location ? [location.name, location.region, location.country].filter(Boolean).join(", ") : activeLocation}</p>
              </div>
              <CloudSun size={24} color="#26945d" aria-hidden="true" />
            </div>

            {!hasFarmLocation ? (
              <div className="risk-box"><ShieldAlert size={18} /><div><strong>{tx("Location required", "ಸ್ಥಳದ ಅಗತ್ಯವಿದೆ", "स्थान आवश्यक है")}</strong><p>{tx("Add a farm location to get local weather.", "ಸ್ಥಳೀಯ ಹವಾಮಾನಕ್ಕಾಗಿ ಜಮೀನಿನ ಸ್ಥಳವನ್ನು ಸೇರಿಸಿ.", "स्थानीय मौसम पाने के लिए खेत का स्थान जोड़ें।")}</p></div></div>
            ) : loading && !weather ? (
              <div className="status-pill" role="status">{tx("Loading live weather...", "ಲೈವ್ ಹವಾಮಾನ ಲೋಡ್ ಆಗುತ್ತಿದೆ...", "लाइव मौसम लोड हो रहा है...")}</div>
            ) : error && !weather ? (
              <div className="risk-box" role="alert"><ShieldAlert size={18} /><div><strong>{tx("Weather unavailable", "ಹವಾಮಾನ ಲಭ್ಯವಿಲ್ಲ", "मौसम उपलब्ध नहीं")}</strong><p>{error}</p><button type="button" className="secondary-button" onClick={retry}>{tx("Retry", "ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ", "पुनः प्रयास करें")}</button></div></div>
            ) : current ? (
              <>
                <div className="weather-main">
                  <CloudRain size={48} color="#4d9ccc" aria-hidden="true" />
                  <div>
                    <h1>{current.temperatureC == null ? "—" : Math.round(current.temperatureC)}°C</h1>
                    <span>{current.condition?.description}</span>
                  </div>
                </div>
                <div className="weather-details">
                  <div><Droplets size={18} aria-hidden="true" /><span>{tx("Humidity", "ಆರ್ದ್ರತೆ", "नमी")}</span><strong>{current.humidityPercent ?? "—"}%</strong></div>
                  <div><CloudRain size={18} aria-hidden="true" /><span>{tx("Rain (last hour)", "ಮಳೆ (ಕಳೆದ ಗಂಟೆ)", "बारिश (पिछले घंटे)")}</span><strong>{current.rainfallLastHourMm ?? "—"} mm</strong></div>
                  <div><CheckCircle2 size={18} aria-hidden="true" /><span>{tx("Feels like", "ಅನುಭವದ ತಾಪಮಾನ", "महसूस तापमान")}</span><strong>{current.feelsLikeC == null ? "—" : Math.round(current.feelsLikeC)}°C</strong></div>
                  <div><CloudRain size={18} aria-hidden="true" /><span>{tx("Wind", "ಗಾಳಿಯ ವೇಗ", "हवा की गति")}</span><strong>{current.windSpeedKph ?? "—"} km/h</strong></div>
                </div>
              </>
            ) : (
              <p>{tx("Current conditions unavailable.", "ಪ್ರಸ್ತುತ ಹವಾಮಾನ ಲಭ್ಯವಿಲ್ಲ.", "वर्तमान स्थिति उपलब्ध नहीं है।")}</p>
            )}
          </div>

          <div className="panel" style={{ borderLeft: "4px solid #0284c7" }}>
            <div className="panel-header" style={{ marginBottom: "10px" }}>
              <h3 style={{ margin: 0, color: "#0369a1", display: "flex", alignItems: "center", gap: "6px" }}>
                <ShieldCheck size={20} color="#0284c7" aria-hidden="true" /> {tx("KSNDMC Normals & Spray Protocol", "KSNDMC ಮಳೆ ಸರಾಸರಿ & ಸಿಂಪಡಣೆ ನಿಯಮ", "KSNDMC सामान्य वर्षा और छिड़काव नियम")}
              </h3>
              <SourceBadge source="synthetic_model" label="IMD/KSNDMC" />
            </div>
            {rainfallLoading ? (
              <div className="status-pill">{tx("Querying rainfall normals...", "ಮಳೆ ಸರಾಸರಿ ಪಡೆಯಲಾಗುತ್ತಿದೆ...", "वर्षा औसत लोड हो रहा है...")}</div>
            ) : (
              <div style={{ fontSize: "13px", color: "#334155", display: "grid", gap: "8px" }}>
                <div><strong>{tx("Normal Annual Rain:", "ಸಾಮಾನ್ಯ ವಾರ್ಷಿಕ ಮಳೆ:", "सामान्य वार्षिक वर्षा:")}</strong> {rainfallData?.normal_rainfall_mm || rainfallData?.rainfall_mm || "740"} mm</div>
                <div><strong>{tx("Foliar Spraying:", "ಎಲೆ ಸಿಂಪಡಣೆ:", "पत्ती छिड़काव:")}</strong> {(current?.windSpeedKph || 0) > 18 ? tx("Postpone (wind > 18 km/h)", "ಮುಂದೂಡಿ (ಗಾಳಿ > 18 km/h)", "टालें (हवा > 18 km/h)") : tx("Favorable", "ಅನುಕೂಲಕರ", "अनुकूल")}</div>
              </div>
            )}
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: "1.25rem" }}>
          <div className="panel">
            <h3>{tx("5-day forecast", "೫ ದಿನಗಳ ಮುನ್ಸೂಚನೆ", "5-दिन का पूर्वानुमान")} ({targetLocation})</h3>
            {weather?.daily?.length ? (
              <ul className="module-bullets">
                {weather.daily.map((day) => (
                  <li key={day.date}>
                    <strong>{formatDay(day.date)}:</strong> {day.condition?.description} • {Math.round(day.temperatureMaxC ?? 0)}°C / {Math.round(day.temperatureMinC ?? 0)}°C • {day.precipitationProbabilityPercent ?? "—"}% rain
                  </li>
                ))}
              </ul>
            ) : <p>{loading ? tx("Loading forecast...", "ಮುನ್ಸೂಚನೆ ಲೋಡ್ ಆಗುತ್ತಿದೆ...", "पूर्वानुमान लोड हो रहा है...") : tx("No forecast available.", "ಮುನ್ಸೂಚನೆ ಲಭ್ಯವಿಲ್ಲ.", "कोई पूर्वानुमान उपलब्ध नहीं है।")}</p>}
          </div>

          <div className="panel">
            <h3>{tx("3-hour outlook", "೩ ಗಂಟೆಗಳ ಮುನ್ಸೂಚನೆ", "3-घंटे का पूर्वानुमान")}</h3>
            {weather?.hourly?.length ? (
              <ul className="module-bullets">
                {weather.hourly.slice(0, 8).map((hour) => (
                  <li key={hour.time}>
                    <strong>{formatTime(hour.time)}:</strong> {Math.round(hour.temperatureC ?? 0)}°C • {hour.condition?.description}
                  </li>
                ))}
              </ul>
            ) : <p>{loading ? "Loading hourly outlook..." : "No hourly data available."}</p>}
          </div>
        </div>
      </div>
    </ModuleLayout>
  );
}
