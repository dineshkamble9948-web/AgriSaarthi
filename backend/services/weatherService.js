const CACHE_TTL_MS = 10 * 60 * 1000;
const MAX_CACHE_ENTRIES = 100;
const REQUEST_TIMEOUT_MS = 15000;
const weatherCache = new Map();

export class WeatherProviderError extends Error {
  constructor(message, statusCode) {
    super(message);
    this.name = "WeatherProviderError";
    this.statusCode = statusCode;
  }
}

const toIsoString = (unixSeconds) => (
  Number.isFinite(unixSeconds) ? new Date(unixSeconds * 1000).toISOString() : null
);

const conditionFrom = (weather) => ({
  main: weather?.main || "Unknown",
  description: weather?.description || "Condition unavailable",
  icon: weather?.icon || null
});

const fetchProviderJson = async (url, requestType) => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(url, { signal: controller.signal });
    const payload = await response.json();

    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        const apiName = requestType === "geocoding"
          ? "location lookup"
          : `the standard ${requestType} API`;
        const message = response.status === 401
          ? `OpenWeather rejected the API key for ${apiName}. Confirm it is active and configured correctly.`
          : `OpenWeather denied access to ${apiName}.`;
        throw new WeatherProviderError(
          message,
          502
        );
      }
      if (response.status === 429) {
        throw new WeatherProviderError("The weather provider rate limit was reached. Please retry later.", 503);
      }
      throw new WeatherProviderError("The weather provider could not complete the request.", 502);
    }

    return payload;
  } catch (error) {
    if (error instanceof WeatherProviderError) {
      throw error;
    }
    if (error.name === "AbortError") {
      throw new WeatherProviderError("The weather provider timed out. Please retry.", 504);
    }
    throw new WeatherProviderError("Could not connect to the weather provider. Please retry.", 502);
  } finally {
    clearTimeout(timeout);
  }
};

const normalizeWeather = (place, current, forecast) => {
  const entries = forecast.list;
  const timezoneOffsetSeconds = Number.isFinite(forecast.city?.timezone)
    ? forecast.city.timezone
    : Number.isFinite(current.timezone)
      ? current.timezone
      : 0;
  const dailyGroups = new Map();

  entries.forEach((entry) => {
    if (!Number.isFinite(entry.dt)) {
      return;
    }

    const localDate = new Date((entry.dt + timezoneOffsetSeconds) * 1000)
      .toISOString()
      .slice(0, 10);
    const dayEntries = dailyGroups.get(localDate) || [];
    dayEntries.push(entry);
    dailyGroups.set(localDate, dayEntries);
  });

  const daily = Array.from(dailyGroups.values()).slice(0, 5).map((dayEntries) => {
    const representative = dayEntries.reduce((best, entry) => (
      Number(entry.pop || 0) > Number(best.pop || 0) ? entry : best
    ), dayEntries[0]);
    const temperatures = dayEntries
      .map((entry) => entry.main?.temp)
      .filter(Number.isFinite);

    return {
      date: toIsoString(dayEntries[0].dt),
      temperatureMaxC: temperatures.length ? Math.max(...temperatures) : null,
      temperatureMinC: temperatures.length ? Math.min(...temperatures) : null,
      precipitationProbabilityPercent: Number.isFinite(representative.pop)
        ? Math.round(representative.pop * 100)
        : null,
      rainfallMm: dayEntries.reduce((total, entry) => total + (entry.rain?.["3h"] || 0), 0),
      condition: conditionFrom(representative.weather?.[0])
    };
  });

  const normalizedCurrent = {
    temperatureC: current.main?.temp ?? null,
    feelsLikeC: current.main?.feels_like ?? null,
    humidityPercent: current.main?.humidity ?? null,
    windSpeedKph: Number.isFinite(current.wind?.speed)
      ? Math.round(current.wind.speed * 3.6 * 10) / 10
      : null,
    windDirectionDegrees: current.wind?.deg ?? null,
    rainfallLastHourMm: current.rain?.["1h"] ?? 0,
    pressureHPa: current.main?.pressure ?? null,
    uvIndex: null,
    condition: conditionFrom(current.weather?.[0]),
    observedAt: toIsoString(current.dt),
    sunriseAt: toIsoString(current.sys?.sunrise),
    sunsetAt: toIsoString(current.sys?.sunset)
  };
  const hourly = entries.slice(0, 8).map((entry) => ({
    time: toIsoString(entry.dt),
    temperatureC: entry.main?.temp ?? null,
    precipitationProbabilityPercent: Number.isFinite(entry.pop)
      ? Math.round(entry.pop * 100)
      : null,
    rainfallMm: entry.rain?.["3h"] ?? 0,
    condition: conditionFrom(entry.weather?.[0])
  }));
  const alerts = [];
  const heavyRainDay = daily.find((day) => day.rainfallMm >= 25);
  if (heavyRainDay) {
    alerts.push({
      type: "heavy_rain",
      severity: "warning",
      title: "Heavy rainfall possible",
      message: `The forecast estimates ${Math.round(heavyRainDay.rainfallMm)} mm of rain on ${heavyRainDay.date.slice(0, 10)}. This is a forecast-based alert, not an official warning.`
    });
  }

  const hotDay = daily.find((day) => day.temperatureMaxC >= 35);
  if (hotDay) {
    alerts.push({
      type: "high_temperature",
      severity: "warning",
      title: "High temperature forecast",
      message: "Forecast temperatures reach 35°C or higher. Check crop-specific heat guidance and monitor the field."
    });
  }

  const forecastRainfall = hourly.reduce((total, hour) => total + hour.rainfallMm, 0);
  const forecastRainChance = Math.max(
    0,
    ...hourly.map((hour) => hour.precipitationProbabilityPercent ?? 0)
  );
  if (
    normalizedCurrent.windSpeedKph >= 15
    || normalizedCurrent.rainfallLastHourMm > 0
    || forecastRainChance >= 50
  ) {
    alerts.push({
      type: "spraying_conditions",
      severity: "caution",
      title: "Conditions may be unsuitable for spraying",
      message: "Wind, recent rain, or forecast rain may affect spray application. Check the product label and local conditions before spraying."
    });
  }

  if (hourly.length >= 4 && forecastRainfall < 2 && forecastRainChance < 30) {
    alerts.push({
      type: "possible_irrigation",
      severity: "info",
      title: "Check whether irrigation is needed",
      message: "Little rain is forecast in the next 24 hours. Check the crop and soil before irrigating; no soil-moisture sensor reading is available."
    });
  }

  return {
    source: "OpenWeather Current Weather and 5-day/3-hour Forecast",
    fetchedAt: new Date().toISOString(),
    location: {
      name: place.name,
      region: place.state || place.country || "",
      country: place.country || "",
      latitude: place.lat,
      longitude: place.lon,
      timezoneOffsetSeconds
    },
    current: normalizedCurrent,
    hourly,
    daily,
    alerts
  };
};

const getWeatherAtCoordinates = async (latitude, longitude, apiKey, place, cacheKey) => {
  const cached = weatherCache.get(cacheKey);

  if (cached && Date.now() - cached.cachedAt < CACHE_TTL_MS) {
    return { ...cached.weather, cacheHit: true };
  }

  const weatherParams = new URLSearchParams({
    lat: String(latitude),
    lon: String(longitude),
    units: "metric",
    appid: apiKey
  });
  const current = await fetchProviderJson(
    `https://api.openweathermap.org/data/2.5/weather?${weatherParams.toString()}`,
    "current weather"
  );
  const forecast = await fetchProviderJson(
    `https://api.openweathermap.org/data/2.5/forecast?${weatherParams.toString()}`,
    "5-day forecast"
  );

  if (!current?.main || !Array.isArray(current.weather)) {
    throw new WeatherProviderError("The weather provider returned incomplete current conditions.", 502);
  }
  if (!forecast?.city || !Array.isArray(forecast.list) || forecast.list.length === 0) {
    throw new WeatherProviderError("The weather provider returned incomplete forecast data.", 502);
  }

  const weather = normalizeWeather(place, current, forecast);

  if (weatherCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = weatherCache.keys().next().value;
    if (oldestKey) {
      weatherCache.delete(oldestKey);
    }
  }
  weatherCache.set(cacheKey, { weather, cachedAt: Date.now() });

  return { ...weather, cacheHit: false };
};

export const getWeatherForCoordinates = async (latitude, longitude, apiKey, placeName = "Farm location") => {
  if (
    !Number.isFinite(Number(latitude))
    || Number(latitude) < -90
    || Number(latitude) > 90
    || !Number.isFinite(Number(longitude))
    || Number(longitude) < -180
    || Number(longitude) > 180
  ) {
    throw new WeatherProviderError("Latitude must be between -90 and 90 and longitude between -180 and 180.", 400);
  }

  const lat = Number(latitude);
  const lon = Number(longitude);
  const place = {
    name: String(placeName || "Farm location"),
    state: "",
    country: "",
    lat,
    lon
  };
  const cacheKey = `coordinates:${lat.toFixed(4)},${lon.toFixed(4)}`;
  return getWeatherAtCoordinates(lat, lon, apiKey, place, cacheKey);
};

const KARNATAKA_DISTRICT_COORDS = {
  "raichur": { lat: 16.205, lon: 77.355, name: "Raichur", state: "Karnataka" },
  "kalaburagi": { lat: 17.329, lon: 76.820, name: "Kalaburagi", state: "Karnataka" },
  "gulbarga": { lat: 17.329, lon: 76.820, name: "Kalaburagi", state: "Karnataka" },
  "ballari": { lat: 15.148, lon: 76.927, name: "Ballari", state: "Karnataka" },
  "bellary": { lat: 15.148, lon: 76.927, name: "Ballari", state: "Karnataka" },
  "vijayapura": { lat: 16.830, lon: 75.715, name: "Vijayapura", state: "Karnataka" },
  "bijapur": { lat: 16.830, lon: 75.715, name: "Vijayapura", state: "Karnataka" },
  "haveri": { lat: 14.796, lon: 75.398, name: "Haveri", state: "Karnataka" },
  "gadag": { lat: 15.432, lon: 75.629, name: "Gadag", state: "Karnataka" },
  "dharwad": { lat: 15.457, lon: 75.012, name: "Dharwad", state: "Karnataka" },
  "hubballi": { lat: 15.364, lon: 75.124, name: "Hubballi", state: "Karnataka" },
  "belagavi": { lat: 15.849, lon: 74.498, name: "Belagavi", state: "Karnataka" },
  "belgaum": { lat: 15.849, lon: 74.498, name: "Belagavi", state: "Karnataka" },
  "bagalkote": { lat: 16.182, lon: 75.699, name: "Bagalkote", state: "Karnataka" },
  "koppal": { lat: 15.350, lon: 76.154, name: "Koppal", state: "Karnataka" },
  "chitradurga": { lat: 14.230, lon: 76.396, name: "Chitradurga", state: "Karnataka" },
  "davanagere": { lat: 14.467, lon: 75.918, name: "Davanagere", state: "Karnataka" },
  "shivamogga": { lat: 13.930, lon: 75.564, name: "Shivamogga", state: "Karnataka" },
  "shimoga": { lat: 13.930, lon: 75.564, name: "Shivamogga", state: "Karnataka" },
  "chikkamagaluru": { lat: 13.316, lon: 75.780, name: "Chikkamagaluru", state: "Karnataka" },
  "tumakuru": { lat: 13.341, lon: 77.102, name: "Tumakuru", state: "Karnataka" },
  "tumkur": { lat: 13.341, lon: 77.102, name: "Tumakuru", state: "Karnataka" },
  "hassan": { lat: 13.003, lon: 76.100, name: "Hassan", state: "Karnataka" },
  "mysuru": { lat: 12.295, lon: 76.644, name: "Mysuru", state: "Karnataka" },
  "mysore": { lat: 12.295, lon: 76.644, name: "Mysuru", state: "Karnataka" },
  "mandya": { lat: 12.523, lon: 76.896, name: "Mandya", state: "Karnataka" },
  "chamarajanagara": { lat: 11.924, lon: 76.944, name: "Chamarajanagara", state: "Karnataka" },
  "kodagu": { lat: 12.420, lon: 75.738, name: "Kodagu", state: "Karnataka" },
  "madikeri": { lat: 12.420, lon: 75.738, name: "Madikeri", state: "Karnataka" },
  "dakshina kannada": { lat: 12.835, lon: 75.142, name: "Dakshina Kannada", state: "Karnataka" },
  "mangaluru": { lat: 12.914, lon: 74.856, name: "Mangaluru", state: "Karnataka" },
  "mangalore": { lat: 12.914, lon: 74.856, name: "Mangaluru", state: "Karnataka" },
  "udupi": { lat: 13.341, lon: 74.743, name: "Udupi", state: "Karnataka" },
  "uttara kannada": { lat: 14.780, lon: 74.608, name: "Uttara Kannada", state: "Karnataka" },
  "karwar": { lat: 14.813, lon: 74.129, name: "Karwar", state: "Karnataka" },
  "bengaluru": { lat: 12.971, lon: 77.595, name: "Bengaluru", state: "Karnataka" },
  "bangalore": { lat: 12.971, lon: 77.595, name: "Bengaluru", state: "Karnataka" },
  "bengaluru urban": { lat: 12.971, lon: 77.595, name: "Bengaluru Urban", state: "Karnataka" },
  "bengaluru rural": { lat: 13.213, lon: 77.577, name: "Bengaluru Rural", state: "Karnataka" },
  "ramanagara": { lat: 12.722, lon: 77.279, name: "Ramanagara", state: "Karnataka" },
  "kolar": { lat: 13.136, lon: 78.129, name: "Kolar", state: "Karnataka" },
  "chikkaballapura": { lat: 13.429, lon: 77.726, name: "Chikkaballapura", state: "Karnataka" },
  "yadgir": { lat: 16.771, lon: 77.139, name: "Yadgir", state: "Karnataka" },
  "vijayanagara": { lat: 15.147, lon: 76.925, name: "Vijayanagara", state: "Karnataka" }
};

export const getWeatherForLocation = async (location, state, apiKey) => {
  const search = [location, state].filter(Boolean).join(", ");
  const cacheKey = `location:${search.toLocaleLowerCase()}`;
  const cached = weatherCache.get(cacheKey);

  if (cached && Date.now() - cached.cachedAt < CACHE_TTL_MS) {
    return { ...cached.weather, cacheHit: true };
  }

  let place = null;
  try {
    const geocodingParams = new URLSearchParams({
      q: search,
      limit: "1",
      appid: apiKey
    });
    const places = await fetchProviderJson(
      `https://api.openweathermap.org/geo/1.0/direct?${geocodingParams.toString()}`,
      "geocoding"
    );
    if (Array.isArray(places) && places.length > 0) {
      place = places[0];
    }
  } catch (geoErr) {
    // Check fallback Karnataka coordinates
    const norm = (location || "").toLowerCase().trim();
    if (KARNATAKA_DISTRICT_COORDS[norm]) {
      const kd = KARNATAKA_DISTRICT_COORDS[norm];
      place = { name: kd.name, state: kd.state, country: "IN", lat: kd.lat, lon: kd.lon };
    } else {
      throw geoErr;
    }
  }

  if (!place || !Number.isFinite(place.lat) || !Number.isFinite(place.lon)) {
    const norm = (location || "").toLowerCase().trim();
    if (KARNATAKA_DISTRICT_COORDS[norm]) {
      const kd = KARNATAKA_DISTRICT_COORDS[norm];
      place = { name: kd.name, state: kd.state, country: "IN", lat: kd.lat, lon: kd.lon };
    } else {
      throw new WeatherProviderError("Could not find coordinates for the farm location.", 404);
    }
  }

  return getWeatherAtCoordinates(place.lat, place.lon, apiKey, place, cacheKey);
};
