/**
 * Geographical sampling grid generation, viewport change thresholds,
 * daily visible-area min/max calculations, and spatial-temporal interpolation.
 */

export function boundsForRadiusKm(lat, lon, radiusKm = 15) {
  const latDelta = radiusKm / 111.32;
  const cosLat = Math.max(0.15, Math.cos((lat * Math.PI) / 180));
  const lonDelta = radiusKm / (111.32 * cosLat);
  return [
    [lat - latDelta, lon - lonDelta],
    [lat + latDelta, lon + lonDelta],
  ];
}

function clampLat(lat) {
  return Math.max(-84, Math.min(84, lat));
}

function snapStep(value, step) {
  return Math.round(value / step) * step;
}

/**
 * Generates an evenly spaced sampling grid covering the visible map bounds
 * plus a slight margin so edge overlays stay seamless during small pans.
 */
export function buildSamplingGrid(bounds, mapSize, zoom) {
  const south = bounds.getSouth();
  const north = bounds.getNorth();
  const west = bounds.getWest();
  const east = bounds.getEast();

  const latSpan = Math.max(0.02, north - south);
  const lonSpan = Math.max(0.02, east - west);

  // Adapt grid shape to viewport aspect ratio while keeping batch size <= 30 points
  const aspect = mapSize.x / Math.max(1, mapSize.y);
  let cols = 6;
  let rows = 5;
  if (aspect < 0.85) {
    cols = 4;
    rows = 6;
  } else if (aspect > 1.6) {
    cols = 7;
    rows = 4;
  }

  // Pad by 10% on each side to allow smooth edge interpolation and minor pans
  const padLat = latSpan * 0.1;
  const padLon = lonSpan * 0.1;

  // Quantize bounds slightly for cache hit reuse on tiny viewport shifts
  const latQuant = Math.max(0.002, latSpan / 18);
  const lonQuant = Math.max(0.002, lonSpan / 18);

  const minLat = clampLat(snapStep(south - padLat, latQuant));
  const maxLat = clampLat(snapStep(north + padLat, latQuant));
  const minLon = snapStep(west - padLon, lonQuant);
  const maxLon = snapStep(east + padLon, lonQuant);

  const points = [];
  for (let r = 0; r < rows; r++) {
    const tLat = rows === 1 ? 0.5 : r / (rows - 1);
    const lat = minLat + tLat * (maxLat - minLat);
    for (let c = 0; c < cols; c++) {
      const tLon = cols === 1 ? 0.5 : c / (cols - 1);
      const lon = minLon + tLon * (maxLon - minLon);
      points.push({ row: r, col: c, lat, lon });
    }
  }

  const cacheKey = [
    rows,
    cols,
    minLat.toFixed(3),
    maxLat.toFixed(3),
    minLon.toFixed(3),
    maxLon.toFixed(3),
  ].join(':');

  return {
    rows,
    cols,
    minLat,
    maxLat,
    minLon,
    maxLon,
    zoom,
    boundsSignature: { south, north, west, east, zoom },
    cacheKey,
    points,
  };
}

/**
 * Determines whether the map moved/zoomed enough to warrant fetching a new grid.
 */
export function shouldRefreshGrid(currentGrid, bounds, zoom) {
  if (!currentGrid || !currentGrid.boundsSignature) return true;
  const prev = currentGrid.boundsSignature;

  // Refresh if zoom shifted noticeably
  if (Math.abs(zoom - prev.zoom) >= 0.75) return true;

  const curSouth = bounds.getSouth();
  const curNorth = bounds.getNorth();
  const curWest = bounds.getWest();
  const curEast = bounds.getEast();

  // Refresh if current viewport exceeds our buffered grid coverage
  if (
    curSouth < currentGrid.minLat ||
    curNorth > currentGrid.maxLat ||
    curWest < currentGrid.minLon ||
    curEast > currentGrid.maxLon
  ) {
    return true;
  }

  const prevLatSpan = Math.max(0.01, prev.north - prev.south);
  const prevLonSpan = Math.max(0.01, prev.east - prev.west);
  const dLat = Math.abs((curSouth + curNorth) * 0.5 - (prev.south + prev.north) * 0.5);
  const dLon = Math.abs((curWest + curEast) * 0.5 - (prev.west + prev.east) * 0.5);

  return dLat > prevLatSpan * 0.25 || dLon > prevLonSpan * 0.25;
}

/**
 * Computes daily minimum and maximum temperature across all grid sample points
 * currently inside the visible map bounds for the selected forecast day.
 */
export function computeVisibleAreaMinMax(gridData, bounds, dayIndex) {
  if (!gridData || !gridData.points?.length) {
    return { min: null, max: null, sampleCount: 0 };
  }

  const startIdx = dayIndex * 24;
  const endIdx = startIdx + 24;

  const visiblePoints = gridData.points.filter((pt) =>
    bounds.contains([pt.lat, pt.lon])
  );
  const targetPoints = visiblePoints.length > 0 ? visiblePoints : gridData.points;

  let min = Infinity;
  let max = -Infinity;

  for (const pt of targetPoints) {
    const temps = pt.hourly.temperature_2m;
    for (let h = startIdx; h < endIdx && h < temps.length; h++) {
      const val = temps[h];
      if (typeof val === 'number' && Number.isFinite(val)) {
        if (val < min) min = val;
        if (val > max) max = val;
      }
    }
  }

  if (!Number.isFinite(min) || !Number.isFinite(max)) {
    return { min: null, max: null, sampleCount: 0 };
  }

  return {
    min,
    max,
    sampleCount: targetPoints.length,
  };
}

/**
 * Computes a 24-hour forecast strip (00..23) at the visible area center
 * for the selected forecast day, using bilinear interpolation for temperature
 * and precipitation/snowfall, and the nearest grid point's WMO weather_code.
 */
export function computeCenterHourlyStrip(gridData, centerLat, centerLon, dayIndex) {
  if (!gridData || !gridData.points?.length) return [];

  const { rows, cols, minLat, maxLat, minLon, maxLon, points } = gridData;
  const u = Math.max(0, Math.min(1, (centerLon - minLon) / Math.max(1e-6, maxLon - minLon)));
  const v = Math.max(0, Math.min(1, (centerLat - minLat) / Math.max(1e-6, maxLat - minLat)));

  const fx = u * (cols - 1);
  const fy = v * (rows - 1);

  const c0 = Math.floor(fx);
  const r0 = Math.floor(fy);
  const c1 = Math.min(cols - 1, c0 + 1);
  const r1 = Math.min(rows - 1, r0 + 1);

  const tx = fx - c0;
  const ty = fy - r0;

  const p00 = points[r0 * cols + c0];
  const p10 = points[r0 * cols + c1];
  const p01 = points[r1 * cols + c0];
  const p11 = points[r1 * cols + c1];

  const nearR = Math.min(rows - 1, Math.round(fy));
  const nearC = Math.min(cols - 1, Math.round(fx));
  const nearestPt = points[nearR * cols + nearC];

  const baseIdx = dayIndex * 24;
  const maxLen = nearestPt?.hourly?.temperature_2m?.length || 0;
  const items = [];

  const bilerpHourly = (field, idx) => {
    const a = lerp(p00.hourly[field]?.[idx], p10.hourly[field]?.[idx], tx);
    const b = lerp(p01.hourly[field]?.[idx], p11.hourly[field]?.[idx], tx);
    const val = lerp(a, b, ty);
    return typeof val === 'number' && Number.isFinite(val) ? val : null;
  };

  for (let h = 0; h < 24; h++) {
    const idx = baseIdx + h;
    let temp = null;
    let precip = 0;
    let snow = 0;
    let weatherCode = null;

    if (idx < maxLen) {
      temp = bilerpHourly('temperature_2m', idx);
      precip = Math.max(0, bilerpHourly('precipitation', idx) ?? 0);
      snow = Math.max(0, bilerpHourly('snowfall', idx) ?? 0);
      weatherCode = nearestPt.hourly.weather_code?.[idx] ?? null;
    }

    items.push({
      hour: h,
      label: String(h).padStart(2, '0'),
      temp,
      precip,
      snow,
      weatherCode,
      isDay: h >= 6 && h <= 18,
    });
  }

  return items;
}

function lerp(a, b, t) {
  if (a === null || a === undefined) return b;
  if (b === null || b === undefined) return a;
  return a + (b - a) * t;
}

function lerpAngleDeg(degA, degB, t) {
  if (degA === null || degA === undefined) return degB ?? 0;
  if (degB === null || degB === undefined) return degA ?? 0;
  const radA = (degA * Math.PI) / 180;
  const radB = (degB * Math.PI) / 180;
  const x = Math.cos(radA) * (1 - t) + Math.cos(radB) * t;
  const y = Math.sin(radA) * (1 - t) + Math.sin(radB) * t;
  let deg = (Math.atan2(y, x) * 180) / Math.PI;
  if (deg < 0) deg += 360;
  return deg;
}

/**
 * Computes a temporally interpolated weather snapshot for all grid points at fractional hourFloat.
 */
export function buildInterpolatedGridSnapshot(gridData, hourFloat) {
  if (!gridData || !gridData.points?.length) return null;

  const maxIdx = Math.max(0, (gridData.times?.length || 96) - 1);
  const clamped = Math.max(0, Math.min(maxIdx, hourFloat));
  const h0 = Math.floor(clamped);
  const h1 = Math.min(maxIdx, h0 + 1);
  const frac = clamped - h0;

  const nearestH = Math.min(maxIdx, Math.round(clamped));
  const localHour = nearestH % 24;
  const isDay = localHour >= 6 && localHour <= 18;

  const { rows, cols, points } = gridData;
  const values = new Array(points.length);

  for (let i = 0; i < points.length; i++) {
    const h = points[i].hourly;
    values[i] = {
      lat: points[i].lat,
      lon: points[i].lon,
      elevation: points[i].elevation,
      temp: lerp(h.temperature_2m[h0], h.temperature_2m[h1], frac),
      apparentTemp: lerp(
        h.apparent_temperature?.[h0],
        h.apparent_temperature?.[h1],
        frac
      ),
      precip: lerp(h.precipitation[h0], h.precipitation[h1], frac),
      cloud: lerp(h.cloud_cover[h0], h.cloud_cover[h1], frac),
      windSpeed: lerp(h.wind_speed_10m[h0], h.wind_speed_10m[h1], frac),
      windDir: lerpAngleDeg(h.wind_direction_10m[h0], h.wind_direction_10m[h1], frac),
      snow: lerp(h.snowfall[h0], h.snowfall[h1], frac),
      pressure: lerp(h.pressure_msl[h0], h.pressure_msl[h1], frac),
      weatherCode: h.weather_code?.[nearestH] ?? null,
    };
  }

  return {
    rows,
    cols,
    minLat: gridData.minLat,
    maxLat: gridData.maxLat,
    minLon: gridData.minLon,
    maxLon: gridData.maxLon,
    isDay,
    values,
  };
}

/**
 * Bilinearly samples any meteorological field at an arbitrary (lat, lon) inside the grid.
 */
export function sampleSnapshotAt(snapshot, lat, lon) {
  if (!snapshot || !snapshot.values.length) return null;
  const { rows, cols, minLat, maxLat, minLon, maxLon, isDay, values } = snapshot;

  const u = Math.max(0, Math.min(1, (lon - minLon) / Math.max(1e-6, maxLon - minLon)));
  const v = Math.max(0, Math.min(1, (lat - minLat) / Math.max(1e-6, maxLat - minLat)));

  const fx = u * (cols - 1);
  const fy = v * (rows - 1);

  const c0 = Math.floor(fx);
  const r0 = Math.floor(fy);
  const c1 = Math.min(cols - 1, c0 + 1);
  const r1 = Math.min(rows - 1, r0 + 1);

  const tx = fx - c0;
  const ty = fy - r0;

  const p00 = values[r0 * cols + c0];
  const p10 = values[r0 * cols + c1];
  const p01 = values[r1 * cols + c0];
  const p11 = values[r1 * cols + c1];

  const bilerp = (key) => {
    const a = lerp(p00[key], p10[key], tx);
    const b = lerp(p01[key], p11[key], tx);
    return lerp(a, b, ty);
  };

  // Vector interpolation for wind direction
  const rad00 = (p00.windDir * Math.PI) / 180;
  const rad10 = (p10.windDir * Math.PI) / 180;
  const rad01 = (p01.windDir * Math.PI) / 180;
  const rad11 = (p11.windDir * Math.PI) / 180;

  const wx =
    (Math.cos(rad00) * (1 - tx) + Math.cos(rad10) * tx) * (1 - ty) +
    (Math.cos(rad01) * (1 - tx) + Math.cos(rad11) * tx) * ty;
  const wy =
    (Math.sin(rad00) * (1 - tx) + Math.sin(rad10) * tx) * (1 - ty) +
    (Math.sin(rad01) * (1 - tx) + Math.sin(rad11) * tx) * ty;
  let windDir = (Math.atan2(wy, wx) * 180) / Math.PI;
  if (windDir < 0) windDir += 360;

  const nearR = Math.min(rows - 1, Math.round(fy));
  const nearC = Math.min(cols - 1, Math.round(fx));
  const nearestPt = values[nearR * cols + nearC];

  return {
    temp: bilerp('temp'),
    apparentTemp: bilerp('apparentTemp'),
    precip: bilerp('precip'),
    cloud: bilerp('cloud'),
    windSpeed: bilerp('windSpeed'),
    windDir,
    snow: bilerp('snow'),
    pressure: bilerp('pressure'),
    weatherCode: nearestPt?.weatherCode ?? null,
    isDay: isDay ?? true,
  };
}
