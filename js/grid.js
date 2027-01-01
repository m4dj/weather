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
 * Computes an hourly forecast strip (startHour..endHour, inclusive) at the
 * visible area center for the selected forecast day, using bilinear
 * interpolation for temperature and precipitation/snowfall, and the nearest
 * grid point's WMO weather_code. Hours >= 24 seamlessly roll into the next day.
 */
export function computeCenterHourlyStrip(
  gridData,
  centerLat,
  centerLon,
  dayIndex,
  startHour = 0,
  endHour = 23
) {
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
  const safeStart = Math.max(0, Math.min(23, Math.floor(startHour)));
  const maxOffsetHour = maxLen > baseIdx ? maxLen - baseIdx - 1 : Math.floor(endHour);
  const safeEnd = Math.max(safeStart, Math.min(maxOffsetHour, Math.floor(endHour)));

  const bilerpHourly = (field, idx) => {
    const a = lerp(p00.hourly[field]?.[idx], p10.hourly[field]?.[idx], tx);
    const b = lerp(p01.hourly[field]?.[idx], p11.hourly[field]?.[idx], tx);
    const val = lerp(a, b, ty);
    return typeof val === 'number' && Number.isFinite(val) ? val : null;
  };

  for (let h = safeStart; h <= safeEnd; h++) {
    const idx = baseIdx + h;
    const displayHour = h % 24;
    const dayOffset = Math.floor(h / 24);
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
      displayHour,
      dayOffset,
      isNextDay: dayOffset > 0,
      label: String(displayHour).padStart(2, '0'),
      temp,
      precip,
      snow,
      weatherCode,
      isDay: displayHour >= 6 && displayHour <= 18,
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

function formatAlertHourRanges(hours) {
  if (!hours || hours.length === 0) return '';
  const sorted = [...new Set(hours)].sort((a, b) => a - b);
  const ranges = [];
  let start = sorted[0];
  let end = sorted[0];

  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] === end + 1) {
      end = sorted[i];
    } else {
      ranges.push(
        start === end
          ? `${String(start).padStart(2, '0')}:00`
          : `${String(start).padStart(2, '0')}:00–${String(end).padStart(2, '0')}:00`
      );
      start = sorted[i];
      end = sorted[i];
    }
  }
  ranges.push(
    start === end
      ? `${String(start).padStart(2, '0')}:00`
      : `${String(start).padStart(2, '0')}:00–${String(end).padStart(2, '0')}:00`
  );
  return ranges.join(', ');
}

/**
 * Scans visible grid points over the full selected day (00–23h) for severe weather risks:
 * hail (WMO 96/99), thunderstorm (95), strong wind gusts, heavy rain, and heavy snow.
 */
export function computeDailyWeatherAlerts(gridData, bounds, dayIndex) {
  if (!gridData || !gridData.points?.length) {
    return { level: 'none', alerts: [] };
  }

  let targetPoints = gridData.points;
  if (bounds && typeof bounds.getSouth === 'function') {
    const south = bounds.getSouth();
    const north = bounds.getNorth();
    const west = bounds.getWest();
    const east = bounds.getEast();
    const inside = gridData.points.filter(
      (p) => p.lat >= south && p.lat <= north && p.lon >= west && p.lon <= east
    );
    if (inside.length > 0) targetPoints = inside;
  }

  const totalPoints = targetPoints.length;
  const maxTimeIdx = (gridData.times?.length || 96) - 1;
  const dayStart = Math.max(0, dayIndex * 24);
  const dayEnd = Math.min(maxTimeIdx, dayStart + 23);

  const trackers = {
    hail: {
      active: false,
      severity: 'high',
      hours: new Set(),
      points: new Set(),
      peakCode: 0,
    },
    thunderstorm: {
      active: false,
      severity: 'moderate',
      hours: new Set(),
      points: new Set(),
      peakPrecip: 0,
    },
    wind_gusts: {
      active: false,
      severity: 'moderate',
      hours: new Set(),
      points: new Set(),
      peakGust: 0,
      peakSpeed: 0,
      hasGustData: false,
    },
    heavy_rain: {
      active: false,
      severity: 'moderate',
      hours: new Set(),
      points: new Set(),
      peakPrecip: 0,
    },
    heavy_snow: {
      active: false,
      severity: 'moderate',
      hours: new Set(),
      points: new Set(),
      peakSnow: 0,
    },
  };

  for (let pIdx = 0; pIdx < targetPoints.length; pIdx++) {
    const h = targetPoints[pIdx].hourly;
    if (!h) continue;

    for (let tIdx = dayStart; tIdx <= dayEnd; tIdx++) {
      const hour = tIdx - dayStart;
      const code = h.weather_code?.[tIdx];
      const precip = Number(h.precipitation?.[tIdx] ?? 0);
      const snow = Number(h.snowfall?.[tIdx] ?? 0);
      const windSpeed = Number(h.wind_speed_10m?.[tIdx] ?? 0);
      const rawGust = h.wind_gusts_10m?.[tIdx];
      const hasGust = typeof rawGust === 'number' && Number.isFinite(rawGust);
      const windGust = hasGust ? rawGust : 0;

      if (code === 96 || code === 99) {
        trackers.hail.active = true;
        trackers.hail.hours.add(hour);
        trackers.hail.points.add(pIdx);
        if (code > trackers.hail.peakCode) trackers.hail.peakCode = code;
      } else if (code === 95) {
        trackers.thunderstorm.active = true;
        trackers.thunderstorm.hours.add(hour);
        trackers.thunderstorm.points.add(pIdx);
        if (precip > trackers.thunderstorm.peakPrecip) {
          trackers.thunderstorm.peakPrecip = precip;
        }
      }

      if (hasGust) {
        trackers.wind_gusts.hasGustData = true;
        if (windGust >= 60) {
          trackers.wind_gusts.active = true;
          trackers.wind_gusts.hours.add(hour);
          trackers.wind_gusts.points.add(pIdx);
          if (windGust > trackers.wind_gusts.peakGust) {
            trackers.wind_gusts.peakGust = windGust;
          }
          if (windSpeed > trackers.wind_gusts.peakSpeed) {
            trackers.wind_gusts.peakSpeed = windSpeed;
          }
          if (windGust >= 85) trackers.wind_gusts.severity = 'high';
        }
      } else if (windSpeed >= 45) {
        trackers.wind_gusts.active = true;
        trackers.wind_gusts.hours.add(hour);
        trackers.wind_gusts.points.add(pIdx);
        if (windSpeed > trackers.wind_gusts.peakSpeed) {
          trackers.wind_gusts.peakSpeed = windSpeed;
        }
        if (windSpeed >= 65) trackers.wind_gusts.severity = 'high';
      }

      if (precip >= 8 || code === 65 || code === 82) {
        trackers.heavy_rain.active = true;
        trackers.heavy_rain.hours.add(hour);
        trackers.heavy_rain.points.add(pIdx);
        if (precip > trackers.heavy_rain.peakPrecip) {
          trackers.heavy_rain.peakPrecip = precip;
        }
        if (precip >= 15) trackers.heavy_rain.severity = 'high';
      }

      if (snow >= 4 || code === 75 || code === 86) {
        trackers.heavy_snow.active = true;
        trackers.heavy_snow.hours.add(hour);
        trackers.heavy_snow.points.add(pIdx);
        if (snow > trackers.heavy_snow.peakSnow) {
          trackers.heavy_snow.peakSnow = snow;
        }
        if (snow >= 8) trackers.heavy_snow.severity = 'high';
      }
    }
  }

  const order = ['hail', 'thunderstorm', 'wind_gusts', 'heavy_rain', 'heavy_snow'];
  const alerts = [];
  for (const id of order) {
    const tr = trackers[id];
    if (!tr.active) continue;
    const ratio = tr.points.size / Math.max(1, totalPoints);
    const scope = ratio >= 0.45 ? 'widespread' : 'localized';
    alerts.push({
      id,
      severity: tr.severity,
      timeText: formatAlertHourRanges([...tr.hours]),
      scope,
      peakCode: tr.peakCode || 0,
      peakGust: tr.peakGust || 0,
      peakSpeed: tr.peakSpeed || 0,
      peakPrecip: tr.peakPrecip || 0,
      peakSnow: tr.peakSnow || 0,
      hasGustData: Boolean(tr.hasGustData),
    });
  }

  alerts.sort((a, b) => {
    if (a.severity !== b.severity) return a.severity === 'high' ? -1 : 1;
    return order.indexOf(a.id) - order.indexOf(b.id);
  });

  const level = alerts.some((a) => a.severity === 'high')
    ? 'high'
    : alerts.length > 0
      ? 'moderate'
      : 'none';

  return { level, alerts };
}

/**
 * Computes a concise 4-day weather outlook for the grid point closest to
 * centerLatLng (or the current visible bounds center), enriched with daily
 * severe-weather alerts across the visible bounds.
 */
export function computeFourDayOutlook(gridData, bounds, centerLatLng = null) {
  if (!gridData || !gridData.points?.length) {
    return { days: [], bestDayIndex: -1 };
  }

  const target =
    centerLatLng &&
    typeof centerLatLng.lat === 'number' &&
    typeof centerLatLng.lng === 'number'
      ? centerLatLng
      : typeof bounds?.getCenter === 'function'
      ? bounds.getCenter()
      : null;

  let centerPt = null;
  if (target) {
    let bestDistSq = Infinity;
    const cosLat = Math.cos((target.lat * Math.PI) / 180);
    for (const pt of gridData.points) {
      if (!pt?.hourly) continue;
      const dLat = pt.lat - target.lat;
      const dLon = (pt.lon - target.lng) * cosLat;
      const distSq = dLat * dLat + dLon * dLon;
      if (distSq < bestDistSq) {
        bestDistSq = distSq;
        centerPt = pt;
      }
    }
  }
  if (!centerPt) {
    const centerIdx = Math.min(
      gridData.points.length - 1,
      Math.floor(gridData.rows / 2) * gridData.cols + Math.floor(gridData.cols / 2)
    );
    centerPt = gridData.points[centerIdx] || gridData.points[0];
  }

  const h = centerPt?.hourly;
  if (!h) return { days: [], bestDayIndex: -1 };

  const totalHours = gridData.times?.length || 96;
  const numDays = Math.min(4, Math.ceil(totalHours / 24));
  const days = [];

  for (let dayIdx = 0; dayIdx < numDays; dayIdx++) {
    const start = dayIdx * 24;
    const end = Math.min(totalHours - 1, start + 23);

    let minTemp = Infinity;
    let maxTemp = -Infinity;
    let totalPrecip = 0;
    let maxPrecip = 0;
    let totalSnow = 0;
    let maxWind = 0;
    let maxGust = 0;
    let sumCloud = 0;
    let cloudCount = 0;
    const wetParts = new Set();
    const dayCodes = [];
    const allCodes = [];

    for (let tIdx = start; tIdx <= end; tIdx++) {
      const hour = tIdx - start;
      const temp = h.temperature_2m?.[tIdx];
      if (typeof temp === 'number' && Number.isFinite(temp)) {
        if (temp < minTemp) minTemp = temp;
        if (temp > maxTemp) maxTemp = temp;
      }

      const precip = Number(h.precipitation?.[tIdx] ?? 0);
      const snow = Number(h.snowfall?.[tIdx] ?? 0);
      const wind = Number(h.wind_speed_10m?.[tIdx] ?? 0);
      const rawGust = h.wind_gusts_10m?.[tIdx];
      const gust = typeof rawGust === 'number' && Number.isFinite(rawGust) ? rawGust : 0;
      const cloud = h.cloud_cover?.[tIdx];
      const code = h.weather_code?.[tIdx];

      if (precip > 0) {
        totalPrecip += precip;
        if (precip > maxPrecip) maxPrecip = precip;
      }
      if (snow > 0) totalSnow += snow;
      if (precip >= 0.25 || snow >= 0.15) {
        if (hour >= 6 && hour <= 11) wetParts.add('morning');
        else if (hour >= 12 && hour <= 17) wetParts.add('afternoon');
        else if (hour >= 18 && hour <= 23) wetParts.add('evening');
        else wetParts.add('night');
      }

      if (wind > maxWind) maxWind = wind;
      if (gust > maxGust) maxGust = gust;
      if (typeof cloud === 'number' && Number.isFinite(cloud) && hour >= 7 && hour <= 19) {
        sumCloud += cloud;
        cloudCount++;
      }
      if (typeof code === 'number' && Number.isFinite(code)) {
        allCodes.push(code);
        if (hour >= 7 && hour <= 20) dayCodes.push(code);
      }
    }

    const chosenCodes = dayCodes.length > 0 ? dayCodes : allCodes;
    let dominantCode = 1;
    if (chosenCodes.length > 0) {
      const counts = new Map();
      for (const c of chosenCodes) counts.set(c, (counts.get(c) || 0) + 1);
      // Prefer notable weather if present for >= 2 hours, otherwise most frequent daytime code
      const maxCode = Math.max(...chosenCodes);
      if (maxCode >= 95) {
        dominantCode = maxCode;
      } else if (totalSnow >= 0.5) {
        dominantCode = chosenCodes.find((c) => (c >= 71 && c <= 77) || c === 85 || c === 86) ?? maxCode;
      } else if (totalPrecip >= 1.0) {
        dominantCode =
          chosenCodes.find((c) => (c >= 61 && c <= 67) || (c >= 80 && c <= 82)) ??
          chosenCodes.find((c) => c >= 51 && c <= 57) ??
          maxCode;
      } else {
        let bestC = chosenCodes[0];
        let bestN = 0;
        for (const [c, n] of counts.entries()) {
          if (n > bestN) {
            bestN = n;
            bestC = c;
          }
        }
        dominantCode = bestC;
      }
    }

    const avgCloud = cloudCount > 0 ? sumCloud / cloudCount : 50;
    const alertInfo = computeDailyWeatherAlerts(gridData, bounds, dayIdx);

    let precipPart = null;
    if (wetParts.size >= 3) {
      precipPart = 'allDay';
    } else if (wetParts.size === 1) {
      precipPart = [...wetParts][0];
    } else if (wetParts.size === 2) {
      const arr = [...wetParts];
      precipPart = arr.includes('afternoon')
        ? 'afternoon'
        : arr.includes('morning')
          ? 'morning'
          : arr[0];
    }

    // Simple score to highlight the best dry, mild, calm day for outdoor trips
    let score = 100;
    score -= totalPrecip * 6;
    score -= totalSnow * 10;
    score -= avgCloud * 0.25;
    if (maxGust >= 45) score -= (maxGust - 40) * 0.6;
    else if (maxWind >= 25) score -= (maxWind - 20) * 0.5;
    if (alertInfo.level === 'high') score -= 45;
    else if (alertInfo.level === 'moderate') score -= 22;

    days.push({
      dayIndex: dayIdx,
      minTemp: Number.isFinite(minTemp) ? Math.round(minTemp) : null,
      maxTemp: Number.isFinite(maxTemp) ? Math.round(maxTemp) : null,
      dominantCode,
      totalPrecip: Number(totalPrecip.toFixed(1)),
      maxPrecip: Number(maxPrecip.toFixed(1)),
      totalSnow: Number(totalSnow.toFixed(1)),
      precipPart,
      avgCloud: Math.round(avgCloud),
      maxWind: Math.round(maxWind),
      maxGust: Math.round(maxGust),
      alertLevel: alertInfo.level,
      alerts: alertInfo.alerts,
      score,
    });
  }

  let bestDayIndex = -1;
  let bestScore = -Infinity;
  for (const d of days) {
    if (d.score > bestScore) {
      bestScore = d.score;
      bestDayIndex = d.dayIndex;
    }
  }

  return { days, bestDayIndex };
}
