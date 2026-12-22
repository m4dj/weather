/**
 * Open-Meteo Geocoding, Model Availability Probing, and Grid Forecast API Client
 */

const FORECAST_BASE = 'https://api.open-meteo.com/v1/forecast';
const GEOCODING_BASE = 'https://geocoding-api.open-meteo.com/v1/search';

export const MODEL_CATALOG = [
  {
    id: 'icon_seamless',
    label: 'ICON',
    shortLabel: 'ICON',
    description: 'DWD blend · 2.2 km Alps (D2→EU)',
    resolution: '2–11 km',
  },
  {
    id: 'ecmwf_ifs',
    label: 'ECMWF IFS',
    shortLabel: 'ECMWF IFS',
    description: 'European global physics model',
    resolution: '9 km',
  },
  {
    id: 'icon_d2',
    label: 'ICON-D2',
    shortLabel: 'ICON-D2',
    description: 'Ultra high-res Alps & passes (48h)',
    resolution: '2.2 km',
  },
  {
    id: 'icon_eu',
    label: 'ICON-EU',
    shortLabel: 'ICON-EU',
    description: 'DWD high-res Europe (4 days)',
    resolution: '7 km',
  },
  {
    id: 'arpege_europe',
    label: 'ARPEGE EU',
    shortLabel: 'ARPEGE',
    description: 'Météo-France Europe',
    resolution: '10 km',
  },
  {
    id: 'best_match',
    label: 'Best Match',
    shortLabel: 'Best Match',
    description: 'Open-Meteo automatic blend',
    resolution: 'Auto',
  },
  {
    id: 'ecmwf_aifs025_single',
    label: 'ECMWF AIFS',
    shortLabel: 'ECMWF AIFS',
    description: 'ECMWF AI forecasting system',
    resolution: '25 km',
  },
  {
    id: 'gfs_seamless',
    label: 'GFS',
    shortLabel: 'GFS',
    description: 'NOAA global seamless',
    resolution: '13 km',
  },
];

const CACHE_TTL_MS = 20 * 60 * 1000;
const PROBE_TTL_MS = 30 * 60 * 1000;
const MAX_FORECAST_CACHE = 24;

const forecastCache = new Map();
const modelProbeCache = new Map();

function pruneCacheIfNeeded() {
  if (forecastCache.size <= MAX_FORECAST_CACHE) return;
  const oldestKey = forecastCache.keys().next().value;
  if (oldestKey !== undefined) {
    forecastCache.delete(oldestKey);
  }
}

/**
 * Search cities, towns, and geographical places via Open-Meteo Geocoding API.
 */
export async function searchLocations(query, signal, lang = 'sl') {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  const url = new URL(GEOCODING_BASE);
  url.searchParams.set('name', trimmed);
  url.searchParams.set('count', '6');
  url.searchParams.set('language', lang === 'en' ? 'en' : 'sl');
  url.searchParams.set('format', 'json');

  const response = await fetch(url.toString(), { signal });
  if (!response.ok) {
    throw new Error(`Geocoding failed (${response.status})`);
  }
  const data = await response.json();
  return Array.isArray(data.results) ? data.results : [];
}

/**
 * Empirically verifies which weather models are supported by Open-Meteo
 * for the given geographic coordinates and returns per-day availability (days 0..3).
 */
export async function probeAvailableModels(lat, lon, signal) {
  const regionKey = `${Math.round(lat)},${Math.round(lon)}`;
  const cached = modelProbeCache.get(regionKey);
  if (cached && Date.now() - cached.timestamp < PROBE_TTL_MS) {
    return cached.models;
  }

  const candidateIds = MODEL_CATALOG.map((m) => m.id).join(',');
  const url = new URL(FORECAST_BASE);
  url.searchParams.set('latitude', lat.toFixed(3));
  url.searchParams.set('longitude', lon.toFixed(3));
  url.searchParams.set('hourly', 'temperature_2m');
  url.searchParams.set('forecast_days', '4');
  url.searchParams.set('timezone', 'auto');
  url.searchParams.set('models', candidateIds);

  const response = await fetch(url.toString(), { signal });
  if (!response.ok) {
    throw new Error(`Model availability check failed (${response.status})`);
  }

  const data = await response.json();
  const hourly = data.hourly || {};
  const available = [];

  for (const model of MODEL_CATALOG) {
    const key = `temperature_2m_${model.id}`;
    const series = hourly[key];
    if (!Array.isArray(series)) continue;

    // Check which of the 4 days (0..3) actually contain valid forecast points
    const supportedDays = [0, 1, 2, 3].map((dayIdx) => {
      const start = dayIdx * 24;
      const slice = series.slice(start, start + 24);
      const validCount = slice.filter((v) => typeof v === 'number' && Number.isFinite(v)).length;
      return validCount >= 6;
    });

    if (supportedDays.some(Boolean)) {
      available.push({
        ...model,
        supportedDays,
      });
    }
  }

  // Fallback if API returned single unsuffixed series
  if (available.length === 0 && Array.isArray(hourly.temperature_2m)) {
    available.push({
      ...MODEL_CATALOG[0],
      supportedDays: [true, true, true, true],
    });
  }

  modelProbeCache.set(regionKey, {
    timestamp: Date.now(),
    models: available,
  });

  return available;
}

/**
 * Fetches hourly weather forecast data for a grid of coordinates in one batched request.
 */
export async function fetchGridForecast(gridSpec, modelId, signal) {
  const cacheKey = `${gridSpec.cacheKey}|${modelId}`;
  const cached = forecastCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
    // Refresh LRU order
    forecastCache.delete(cacheKey);
    forecastCache.set(cacheKey, cached);
    return { ...cached.payload, fromCache: true };
  }

  const lats = gridSpec.points.map((p) => p.lat.toFixed(4)).join(',');
  const lons = gridSpec.points.map((p) => p.lon.toFixed(4)).join(',');

  const url = new URL(FORECAST_BASE);
  url.searchParams.set('latitude', lats);
  url.searchParams.set('longitude', lons);
  url.searchParams.set(
    'hourly',
    [
      'temperature_2m',
      'apparent_temperature',
      'precipitation',
      'cloud_cover',
      'wind_speed_10m',
      'wind_gusts_10m',
      'wind_direction_10m',
      'snowfall',
      'pressure_msl',
      'weather_code',
    ].join(',')
  );
  url.searchParams.set('daily', 'sunrise,sunset');
  url.searchParams.set('forecast_days', '4');
  url.searchParams.set('timezone', 'auto');
  url.searchParams.set('models', modelId);

  const response = await fetch(url.toString(), { signal });
  if (!response.ok) {
    let reason = `Weather API error (${response.status})`;
    try {
      const errJson = await response.json();
      if (errJson?.reason) reason = errJson.reason;
    } catch {
      // ignore parse failure
    }
    throw new Error(reason);
  }

  const raw = await response.json();
  const list = Array.isArray(raw) ? raw : [raw];

  if (list.length !== gridSpec.points.length) {
    throw new Error('Unexpected Open-Meteo grid response size');
  }

  const firstHourly = list[0]?.hourly || {};
  const times = Array.isArray(firstHourly.time) ? firstHourly.time : [];

  const points = gridSpec.points.map((pt, idx) => {
    const item = list[idx] || {};
    const h = item.hourly || {};
    return {
      row: pt.row,
      col: pt.col,
      lat: pt.lat,
      lon: pt.lon,
      elevation: typeof item.elevation === 'number' ? item.elevation : null,
      hourly: {
        temperature_2m: h.temperature_2m || [],
        apparent_temperature: h.apparent_temperature || [],
        precipitation: h.precipitation || [],
        cloud_cover: h.cloud_cover || [],
        wind_speed_10m: h.wind_speed_10m || [],
        wind_gusts_10m: h.wind_gusts_10m || [],
        wind_direction_10m: h.wind_direction_10m || [],
        snowfall: h.snowfall || [],
        pressure_msl: h.pressure_msl || [],
        weather_code: h.weather_code || [],
      },
    };
  });

  const centerIdx = Math.min(
    list.length - 1,
    Math.floor(gridSpec.rows / 2) * gridSpec.cols + Math.floor(gridSpec.cols / 2)
  );
  const centerDaily = list[centerIdx]?.daily || list[0]?.daily || null;

  const payload = {
    modelId,
    times,
    daily: centerDaily
      ? {
          time: Array.isArray(centerDaily.time) ? centerDaily.time : [],
          sunrise: Array.isArray(centerDaily.sunrise) ? centerDaily.sunrise : [],
          sunset: Array.isArray(centerDaily.sunset) ? centerDaily.sunset : [],
        }
      : null,
    utcOffsetSeconds: list[0]?.utc_offset_seconds ?? 0,
    timezoneAbbreviation: list[0]?.timezone_abbreviation ?? '',
    rows: gridSpec.rows,
    cols: gridSpec.cols,
    minLat: gridSpec.minLat,
    maxLat: gridSpec.maxLat,
    minLon: gridSpec.minLon,
    maxLon: gridSpec.maxLon,
    boundsSignature: gridSpec.boundsSignature,
    points,
  };

  forecastCache.set(cacheKey, {
    timestamp: Date.now(),
    payload,
  });
  pruneCacheIfNeeded();

  return { ...payload, fromCache: false };
}
