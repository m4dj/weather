/**
 * Cartographic Weather Layers Engine for Leaflet
 * Supports: Temperature, Precipitation, Cloud Coverage, Wind Speed & Direction,
 * Snowfall, and Atmospheric Pressure (real Marching Squares isobars).
 */

export const THERMAL_PALETTES = [
  {
    id: 'blue_red',
    label: 'Blue–Red',
    swatch: 'linear-gradient(90deg, #1d4ed8, #38bdf8, #fbbf24, #dc2626)',
    opacity: 0.28,
    stops: [
      [-18, [30, 58, 138]],
      [-6, [29, 78, 216]],
      [4, [59, 130, 246]],
      [11, [56, 189, 248]],
      [16, [226, 232, 240]],
      [21, [251, 191, 36]],
      [28, [249, 115, 22]],
      [36, [220, 38, 38]],
    ],
  },
  {
    id: 'classic',
    label: 'Spectrum',
    swatch: 'linear-gradient(90deg, #3b82f6, #10b981, #f59e0b, #ef4444)',
    opacity: 0.28,
    stops: [
      [-20, [59, 45, 168]],
      [-10, [45, 108, 223]],
      [0, [34, 184, 232]],
      [8, [32, 201, 151]],
      [16, [132, 204, 22]],
      [23, [245, 158, 11]],
      [30, [239, 68, 68]],
      [38, [190, 18, 60]],
    ],
  },
  {
    id: 'none',
    label: 'Labels only',
    swatch: 'linear-gradient(90deg, rgba(148,163,184,0.2), rgba(148,163,184,0.2))',
    opacity: 0,
    stops: [
      [-18, [59, 130, 246]],
      [4, [56, 189, 248]],
      [16, [251, 191, 36]],
      [28, [239, 68, 68]],
    ],
  },
];

export function getThermalPalette(paletteId) {
  return THERMAL_PALETTES.find((p) => p.id === paletteId) || THERMAL_PALETTES[0];
}

export const LAYER_DEFINITIONS = [
  {
    id: 'temperature',
    name: 'Temperature',
    unit: '°C',
    swatch: THERMAL_PALETTES[0].swatch,
    legendMin: '-15°C',
    legendMid: '12°C',
    legendMax: '35°C',
    defaultEnabled: true,
  },
  {
    id: 'precipitation',
    name: 'Precipitation',
    unit: 'mm/h',
    swatch: 'linear-gradient(90deg, #0284c7 0%, #1d4ed8 26%, #6d28d9 56%, #db2777 80%, #dc2626 100%)',
    legendMin: '0.1',
    legendMid: '2.5',
    legendMax: '10+ mm',
    defaultEnabled: false,
  },
  {
    id: 'clouds',
    name: 'Cloud coverage',
    unit: '%',
    swatch: 'linear-gradient(90deg, rgba(226,232,240,0.15), rgba(226,232,240,0.85))',
    legendMin: '0%',
    legendMid: '50%',
    legendMax: '100%',
    defaultEnabled: false,
  },
  {
    id: 'wind',
    name: 'Wind speed & dir',
    unit: 'km/h',
    swatch: 'linear-gradient(90deg, #2dd4bf, #f59e0b, #ef4444)',
    legendMin: '0',
    legendMid: '30',
    legendMax: '65+ km/h',
    defaultEnabled: false,
  },
  {
    id: 'snowfall',
    name: 'Snowfall',
    unit: 'cm/h',
    swatch: 'linear-gradient(90deg, #bae6fd, #e0f2fe, #ffffff)',
    legendMin: '0.1',
    legendMid: '1.0',
    legendMax: '4+ cm',
    defaultEnabled: false,
  },
  {
    id: 'pressure',
    name: 'Atmospheric pressure',
    unit: 'hPa',
    swatch: 'linear-gradient(90deg, #64748b, #cbd5e1, #38bdf8)',
    legendMin: '990',
    legendMid: '1013',
    legendMax: '1035 hPa',
    defaultEnabled: false,
  },
];

function interpolateColorStops(val, stops) {
  if (val <= stops[0][0]) return stops[0][1];
  const last = stops[stops.length - 1];
  if (val >= last[0]) return last[1];

  for (let i = 0; i < stops.length - 1; i++) {
    const [v0, c0] = stops[i];
    const [v1, c1] = stops[i + 1];
    if (val >= v0 && val <= v1) {
      const t = (val - v0) / (v1 - v0);
      return [
        Math.round(c0[0] + (c1[0] - c0[0]) * t),
        Math.round(c0[1] + (c1[1] - c0[1]) * t),
        Math.round(c0[2] + (c1[2] - c0[2]) * t),
      ];
    }
  }
  return last[1];
}

export function temperatureToCssColor(temp, paletteId = 'blue_red') {
  if (typeof temp !== 'number' || !Number.isFinite(temp)) return '#94a3b8';
  const palette = getThermalPalette(paletteId);
  const [r, g, b] = interpolateColorStops(temp, palette.stops);
  return `rgb(${r}, ${g}, ${b})`;
}

export function getWeatherConditionLabel(code) {
  if (code === null || code === undefined) return 'Unknown';
  if (code === 0) return 'Clear sky';
  if (code === 1) return 'Mainly clear';
  if (code === 2) return 'Partly cloudy';
  if (code === 3) return 'Overcast';
  if (code === 45 || code === 48) return 'Fog';
  if (code >= 51 && code <= 57) return 'Drizzle';
  if (code >= 61 && code <= 67) return 'Rain';
  if (code >= 71 && code <= 77) return 'Snow';
  if (code >= 80 && code <= 82) return 'Rain showers';
  if (code === 85 || code === 86) return 'Snow showers';
  if (code >= 95) return 'Thunderstorm';
  return 'Cloudy';
}

export function getWeatherIconSvg(code, isDay = true) {
  // Vibrant, high-contrast vector weather icons readable on both light and dark maps
  if (code === 0) {
    return isDay
      ? `<svg viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="4.6" fill="#facc15" stroke="#d97706" stroke-width="1.4"/><path d="M12 2.2v2.4M12 19.4v2.4M4.9 4.9l1.7 1.7M17.4 17.4l1.7 1.7M2.2 12h2.4M19.4 12h2.4M4.9 19.1l1.7-1.7M17.4 6.6l1.7-1.7" stroke="#ea580c" stroke-width="2.1" stroke-linecap="round"/></svg>`
      : `<svg viewBox="0 0 24 24" fill="none"><path d="M19.8 14.8A8.5 8.5 0 0 1 9.2 4.2a8.5 8.5 0 1 0 10.6 10.6z" fill="#fbbf24" stroke="#b45309" stroke-width="1.3" stroke-linejoin="round"/><circle cx="17.5" cy="6.5" r="1.3" fill="#38bdf8"/></svg>`;
  }
  if (code === 1 || code === 2) {
    return isDay
      ? `<svg viewBox="0 0 24 24" fill="none"><circle cx="15.8" cy="8.2" r="4" fill="#facc15" stroke="#ea580c" stroke-width="1.3"/><path d="M6.8 18.5h10a3.4 3.4 0 0 0 .35-6.78 4.6 4.6 0 0 0-8.9-1.1A3.4 3.4 0 0 0 6.8 18.5z" fill="#e0f2fe" stroke="#0284c7" stroke-width="1.6" stroke-linejoin="round"/></svg>`
      : `<svg viewBox="0 0 24 24" fill="none"><path d="M18.6 11.4a4.2 4.2 0 0 1-5-5 4.2 4.2 0 1 0 5 5z" fill="#fbbf24" stroke="#b45309" stroke-width="1.2"/><path d="M6.5 18.5h9.5a3.2 3.2 0 0 0 .35-6.38 4.4 4.4 0 0 0-8.55-1.02A3.2 3.2 0 0 0 6.5 18.5z" fill="#dbeafe" stroke="#1d4ed8" stroke-width="1.5" stroke-linejoin="round"/></svg>`;
  }
  if (code === 45 || code === 48) {
    return `<svg viewBox="0 0 24 24" fill="none" stroke-width="2.4" stroke-linecap="round"><path d="M3.5 8.5h17" stroke="#0284c7"/><path d="M5.5 13h13" stroke="#0ea5e9"/><path d="M4 17.5h15" stroke="#334155"/></svg>`;
  }
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) {
    return `<svg viewBox="0 0 24 24" fill="none"><path d="M6.5 14.5h10.8a3.3 3.3 0 0 0 .35-6.58 4.6 4.6 0 0 0-8.95-1.08A3.4 3.4 0 0 0 6.5 14.5z" fill="#dbeafe" stroke="#1d4ed8" stroke-width="1.6" stroke-linejoin="round"/><path d="M8.5 17.5l-1.2 3.2M12.5 17.5l-1.2 3.2M16.5 17.5l-1.2 3.2" stroke="#0284c7" stroke-width="2.3" stroke-linecap="round"/></svg>`;
  }
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
    return `<svg viewBox="0 0 24 24" fill="none"><path d="M6.5 12.6h10.8a3.1 3.1 0 0 0 .35-6.18 4.3 4.3 0 0 0-8.65-1A3.1 3.1 0 0 0 6.5 12.6z" fill="#f8fafc" stroke="#0284c7" stroke-width="1.5" stroke-linejoin="round"/><g stroke="#0369a1" stroke-width="2.9" stroke-linecap="round"><path d="M8 14.3v5.4M5.66 15.65l4.68 2.7M5.66 18.35l4.68-2.7"/><path d="M15.8 16v5.2M13.55 17.3l4.5 2.6M13.55 19.9l4.5-2.6"/></g><g stroke="#ffffff" stroke-width="1.5" stroke-linecap="round"><path d="M8 14.3v5.4M5.66 15.65l4.68 2.7M5.66 18.35l4.68-2.7"/><path d="M15.8 16v5.2M13.55 17.3l4.5 2.6M13.55 19.9l4.5-2.6"/></g></svg>`;
  }
  if (code >= 95) {
    return `<svg viewBox="0 0 24 24" fill="none"><path d="M6.5 14h10.8a3.3 3.3 0 0 0 .35-6.58 4.6 4.6 0 0 0-8.95-1.08A3.4 3.4 0 0 0 6.5 14z" fill="#64748b" stroke="#1e293b" stroke-width="1.6" stroke-linejoin="round"/><path d="M13 13.5l-2.6 4.2h2.9L11.3 22" stroke="#f59e0b" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><path d="M13 13.5l-2.6 4.2h2.9L11.3 22" stroke="#fde047" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  }
  // Overcast / default dual-tone cloud (code 3 or fallback)
  return `<svg viewBox="0 0 24 24" fill="none"><path d="M9.5 14.5h8.2a2.7 2.7 0 0 0 .3-5.38 3.8 3.8 0 0 0-7.4-.9 2.8 2.8 0 0 0-1.1 6.28z" fill="#60a5fa" stroke="#1e40af" stroke-width="1.3"/><path d="M6.2 17.5h10.8a3.3 3.3 0 0 0 .35-6.58 4.6 4.6 0 0 0-8.95-1.08A3.4 3.4 0 0 0 6.2 17.5z" fill="#e0f2fe" stroke="#0284c7" stroke-width="1.6" stroke-linejoin="round"/></svg>`;
}

const PRECIP_STOPS = [
  [0.05, [2, 132, 199]],   // vivid sky blue (light rain)
  [0.6, [29, 78, 216]],    // deep cobalt (steady light)
  [2.0, [109, 40, 217]],   // intense violet (moderate)
  [5.0, [219, 39, 119]],   // magenta (heavy)
  [10.0, [220, 38, 38]],   // crimson red (downpour)
];

const PRECIP_STREAK_LIGHT_MAP = [
  [0.05, [3, 105, 161]],
  [0.6, [30, 64, 175]],
  [2.0, [91, 33, 182]],
  [5.0, [190, 24, 93]],
  [10.0, [185, 28, 28]],
];

const PRECIP_STREAK_DARK_MAP = [
  [0.05, [125, 211, 252]],
  [0.6, [96, 165, 250]],
  [2.0, [192, 132, 252]],
  [5.0, [244, 114, 182]],
  [10.0, [252, 165, 165]],
];

const WIND_STOPS = [
  [5, [45, 212, 191]],
  [25, [56, 189, 248]],
  [45, [245, 158, 11]],
  [75, [239, 68, 68]],
];

const SNOW_STOPS = [
  [0.05, [125, 211, 252]],
  [0.6, [186, 230, 253]],
  [2.5, [240, 249, 255]],
];

export class WeatherLayersController {
  constructor(map) {
    this.map = map;
    this.snapshot = null;
    this.activeLayers = new Set(['temperature']);
    this.thermalPaletteId = 'blue_red';

    // Create canvas inside Leaflet overlayPane
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'weather-canvas-layer';
    this.ctx = this.canvas.getContext('2d');

    // Dedicated overlay canvas for animated rain/snow direction & intensity streaks
    this.animCanvas = document.createElement('canvas');
    this.animCanvas.className = 'weather-canvas-layer weather-anim-layer';
    this.animCtx = this.animCanvas.getContext('2d');

    this.offscreen = document.createElement('canvas');
    this.offCtx = this.offscreen.getContext('2d');

    const overlayPane = this.map.getPanes().overlayPane;
    overlayPane.appendChild(this.canvas);
    overlayPane.appendChild(this.animCanvas);

    // Marker groups for temperature & wind labels
    this.tempLayerGroup = L.layerGroup().addTo(this.map);
    this.windLayerGroup = L.layerGroup().addTo(this.map);

    // Cached marker pool keyed by grid index
    this.tempMarkers = new Map();
    this.windMarkers = new Map();
    this.lastSize = { x: 0, y: 0 };

    // Animation state (runs only while precip/snow layer is active with wet points)
    this.animRafId = null;
    this.animLastTime = 0;
    this.particles = [];
    this.wetPoints = [];
    this.prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    // Bind Leaflet view events
    this.onReset = () => this.render();
    this.map.on('moveend zoomend resize viewreset', this.onReset);
    this.map.on('move', () => this.syncCanvasTransform());
  }

  setActiveLayers(layerSet) {
    this.activeLayers = new Set(layerSet);
    this.render();
  }

  setThermalPalette(paletteId) {
    this.thermalPaletteId = paletteId;
    this.render();
  }

  setSnapshot(snapshot) {
    this.snapshot = snapshot;
    this.render();
  }

  syncCanvasTransform() {
    const size = this.map.getSize();
    if (!size || size.x <= 0 || size.y <= 0) return false;
    const topLeft = this.map.containerPointToLayerPoint([0, 0]);
    L.DomUtil.setPosition(this.canvas, topLeft);
    L.DomUtil.setPosition(this.animCanvas, topLeft);
    if (this.canvas.width !== size.x || this.canvas.height !== size.y) {
      this.canvas.width = size.x;
      this.canvas.height = size.y;
    }
    if (this.animCanvas.width !== size.x || this.animCanvas.height !== size.y) {
      this.animCanvas.width = size.x;
      this.animCanvas.height = size.y;
    }
    return true;
  }

  render() {
    if (!this.syncCanvasTransform()) return;
    const ctx = this.ctx;
    const width = this.canvas.width;
    const height = this.canvas.height;
    ctx.clearRect(0, 0, width, height);

    if (
      this.lastSize.x > 0 &&
      this.lastSize.y > 0 &&
      (Math.abs(this.lastSize.x - width) > 40 || Math.abs(this.lastSize.y - height) > 40)
    ) {
      // Rebuild marker DOM positions cleanly after major resize / orientation flips
      this.clearMarkers();
    }
    this.lastSize = { x: width, y: height };

    if (!this.snapshot || !this.snapshot.values?.length) {
      this.clearMarkers();
      this.stopPrecipAnimation();
      return;
    }

    this.renderScalarFields(width, height);

    if (this.activeLayers.has('pressure')) {
      this.renderPressureIsobars(ctx);
    }

    if (this.activeLayers.has('temperature')) {
      this.renderTemperatureLabels();
    } else {
      this.clearGroup(this.tempLayerGroup, this.tempMarkers);
    }

    if (this.activeLayers.has('wind')) {
      this.renderWindVectors();
    } else {
      this.clearGroup(this.windLayerGroup, this.windMarkers);
    }

    this.syncPrecipAnimation();
  }

  syncPrecipAnimation() {
    const wantPrecip = this.activeLayers.has('precipitation');
    const wantSnow = this.activeLayers.has('snowfall');
    if ((!wantPrecip && !wantSnow) || this.prefersReducedMotion || !this.snapshot) {
      this.stopPrecipAnimation();
      return;
    }

    // Collect wet grid points to bias particle spawns where precipitation actually exists
    const wet = [];
    for (const pt of this.snapshot.values) {
      const p = wantPrecip && Number.isFinite(pt.precip) ? pt.precip : 0;
      const s = wantSnow && Number.isFinite(pt.snow) ? pt.snow : 0;
      if (p >= 0.08 || s >= 0.06) {
        wet.push(pt);
      }
    }

    this.wetPoints = wet;
    if (wet.length === 0) {
      this.stopPrecipAnimation();
      return;
    }

    const targetCount = Math.min(240, Math.max(90, Math.round((this.animCanvas.width * this.animCanvas.height) / 5200)));
    if (this.particles.length !== targetCount) {
      this.particles = Array.from({ length: targetCount }, () => this.spawnWetParticle(true));
    }

    if (!this.animRafId) {
      this.animLastTime = performance.now();
      this.animRafId = requestAnimationFrame((now) => this.tickPrecipAnimation(now));
    }
  }

  stopPrecipAnimation() {
    if (this.animRafId) {
      cancelAnimationFrame(this.animRafId);
      this.animRafId = null;
    }
    this.wetPoints = [];
    if (this.animCtx) {
      this.animCtx.clearRect(0, 0, this.animCanvas.width, this.animCanvas.height);
    }
  }

  spawnWetParticle(randomAge = false) {
    const wet = this.wetPoints;
    const width = Math.max(1, this.animCanvas.width);
    const height = Math.max(1, this.animCanvas.height);
    const maxLife = 0.65 + Math.random() * 0.75;

    if (!wet || wet.length === 0) {
      return { x: Math.random() * width, y: Math.random() * height, life: 0, maxLife, phase: Math.random() * Math.PI * 2 };
    }

    const anchor = wet[Math.floor(Math.random() * wet.length)];
    const ptXY = this.map.latLngToContainerPoint([anchor.lat, anchor.lon]);
    // Spread across roughly one grid cell around the wet point
    const cellSpread = Math.min(180, Math.max(48, Math.min(width, height) / 4.2));
    return {
      x: ptXY.x + (Math.random() - 0.5) * cellSpread,
      y: ptXY.y + (Math.random() - 0.5) * cellSpread,
      life: randomAge ? Math.random() * maxLife : 0,
      maxLife,
      phase: Math.random() * Math.PI * 2,
    };
  }

  samplePrecipFieldAtScreen(sx, sy) {
    const snap = this.snapshot;
    if (!snap) return null;
    const { rows, cols, minLat, maxLat, minLon, maxLon, values } = snap;
    const latlng = this.map.containerPointToLatLng([sx, sy]);
    const u = (latlng.lng - minLon) / Math.max(1e-6, maxLon - minLon);
    const v = (latlng.lat - minLat) / Math.max(1e-6, maxLat - minLat);
    if (u < 0 || u > 1 || v < 0 || v > 1) return null;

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

    const w00 = (1 - tx) * (1 - ty);
    const w10 = tx * (1 - ty);
    const w01 = (1 - tx) * ty;
    const w11 = tx * ty;

    const precip =
      p00.precip * w00 + p10.precip * w10 + p01.precip * w01 + p11.precip * w11;
    const snow =
      p00.snow * w00 + p10.snow * w10 + p01.snow * w01 + p11.snow * w11;
    const windSpeed =
      p00.windSpeed * w00 + p10.windSpeed * w10 + p01.windSpeed * w01 + p11.windSpeed * w11;

    // Vector interpolation for wind direction
    const toRad = Math.PI / 180;
    const wx =
      Math.cos(p00.windDir * toRad) * w00 +
      Math.cos(p10.windDir * toRad) * w10 +
      Math.cos(p01.windDir * toRad) * w01 +
      Math.cos(p11.windDir * toRad) * w11;
    const wy =
      Math.sin(p00.windDir * toRad) * w00 +
      Math.sin(p10.windDir * toRad) * w10 +
      Math.sin(p01.windDir * toRad) * w01 +
      Math.sin(p11.windDir * toRad) * w11;
    const windDir = (Math.atan2(wy, wx) * 180) / Math.PI;

    return { precip, snow, windSpeed, windDir };
  }

  tickPrecipAnimation(now) {
    const wantPrecip = this.activeLayers.has('precipitation');
    const wantSnow = this.activeLayers.has('snowfall');
    if ((!wantPrecip && !wantSnow) || this.wetPoints.length === 0 || !this.snapshot) {
      this.stopPrecipAnimation();
      return;
    }

    const dt = Math.min(0.05, Math.max(0.008, (now - this.animLastTime) / 1000));
    this.animLastTime = now;

    const ctx = this.animCtx;
    const width = this.animCanvas.width;
    const height = this.animCanvas.height;
    ctx.clearRect(0, 0, width, height);

    const isLightMap = document.body.classList.contains('map-light');
    const streakStops = isLightMap ? PRECIP_STREAK_LIGHT_MAP : PRECIP_STREAK_DARK_MAP;
    const timeSec = now * 0.001;

    ctx.lineCap = 'round';

    for (let i = 0; i < this.particles.length; i++) {
      let p = this.particles[i];
      p.life += dt;

      if (p.life >= p.maxLife || p.x < -30 || p.x > width + 30 || p.y < -30 || p.y > height + 30) {
        this.particles[i] = this.spawnWetParticle(false);
        p = this.particles[i];
      }

      const sample = this.samplePrecipFieldAtScreen(p.x, p.y);
      if (!sample) {
        this.particles[i] = this.spawnWetParticle(false);
        continue;
      }

      const rainAmt = wantPrecip && Number.isFinite(sample.precip) ? sample.precip : 0;
      const snowAmt = wantSnow && Number.isFinite(sample.snow) ? sample.snow : 0;
      const isSnowing = snowAmt >= 0.06 && (!wantPrecip || sample.snow >= sample.precip * 0.45);

      if (rainAmt < 0.08 && snowAmt < 0.06) {
        this.particles[i] = this.spawnWetParticle(false);
        continue;
      }

      // Meteorological windDir is where wind blows FROM -> rain drifts toward windDir + 180°
      const windKmh = Number.isFinite(sample.windSpeed) ? sample.windSpeed : 0;
      let moveX;
      let moveY;
      if (windKmh >= 4) {
        const moveRad = ((sample.windDir + 180) * Math.PI) / 180;
        moveX = Math.sin(moveRad);
        moveY = -Math.cos(moveRad);
      } else {
        // Gentle downward-right drift when air is nearly calm
        moveX = 0.28;
        moveY = 0.96;
      }

      const fade = Math.sin(Math.min(1, p.life / p.maxLife) * Math.PI);

      if (isSnowing) {
        const speed = 22 + Math.min(85, windKmh * 1.45);
        const sway = Math.sin(timeSec * 2.4 + p.phase) * 14 * dt;
        p.x += moveX * speed * dt + sway;
        p.y += moveY * speed * dt + 10 * dt;

        const radius = 1.6 + Math.min(2.4, snowAmt * 1.1);
        ctx.fillStyle = isLightMap
          ? `rgba(14, 116, 144, ${(fade * 0.78).toFixed(2)})`
          : `rgba(240, 249, 255, ${(fade * 0.9).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const intensity = Math.min(1, rainAmt / 8);
        const speed = 48 + Math.min(130, windKmh * 2.1) + intensity * 65;
        const streakLen = 8 + intensity * 15 + Math.min(8, windKmh * 0.14);

        p.x += moveX * speed * dt;
        p.y += moveY * speed * dt;

        const tailX = p.x - moveX * streakLen;
        const tailY = p.y - moveY * streakLen;
        const [r, g, b] = interpolateColorStops(rainAmt, streakStops);
        const alpha = (isLightMap ? 0.52 + intensity * 0.44 : 0.48 + intensity * 0.46) * fade;
        const lineWidth = 1.25 + intensity * 1.25;

        // Subtle contrasting backdrop stroke on bright Vivid/OSM maps
        if (isLightMap) {
          ctx.strokeStyle = `rgba(255, 255, 255, ${(alpha * 0.55).toFixed(2)})`;
          ctx.lineWidth = lineWidth + 1.4;
          ctx.beginPath();
          ctx.moveTo(tailX, tailY);
          ctx.lineTo(p.x, p.y);
          ctx.stroke();
        }

        ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(2)})`;
        ctx.lineWidth = lineWidth;
        ctx.beginPath();
        ctx.moveTo(tailX, tailY);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();

        // Bright droplet head makes movement direction unmistakably readable
        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${Math.min(1, alpha * 1.15).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 0.85 + intensity * 0.85, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    this.animRafId = requestAnimationFrame((t) => this.tickPrecipAnimation(t));
  }

  clearMarkers() {
    this.clearGroup(this.tempLayerGroup, this.tempMarkers);
    this.clearGroup(this.windLayerGroup, this.windMarkers);
  }

  clearGroup(group, pool) {
    if (pool.size > 0) {
      group.clearLayers();
      pool.clear();
    }
  }

  renderScalarFields(width, height) {
    const palette = getThermalPalette(this.thermalPaletteId);
    const hasTempWash =
      this.activeLayers.has('temperature') && palette.opacity > 0;
    const hasPrecip = this.activeLayers.has('precipitation');
    const hasClouds = this.activeLayers.has('clouds');
    const hasWind = this.activeLayers.has('wind');
    const hasSnow = this.activeLayers.has('snowfall');

    if (!hasTempWash && !hasPrecip && !hasClouds && !hasWind && !hasSnow) {
      return;
    }

    const scale = 6;
    const ow = Math.max(8, Math.ceil(width / scale));
    const oh = Math.max(8, Math.ceil(height / scale));

    if (this.offscreen.width !== ow || this.offscreen.height !== oh) {
      this.offscreen.width = ow;
      this.offscreen.height = oh;
    }

    const img = this.offCtx.createImageData(ow, oh);
    const data = img.data;

    const { rows, cols, minLat, maxLat, minLon, maxLon, values } = this.snapshot;
    const lonSpan = Math.max(1e-6, maxLon - minLon);
    const latSpan = Math.max(1e-6, maxLat - minLat);

    // Precompute column and row bilinear indices using exact Leaflet projection
    const colIdx0 = new Int16Array(ow);
    const colIdx1 = new Int16Array(ow);
    const colTx = new Float32Array(ow);

    for (let x = 0; x < ow; x++) {
      const lng = this.map.containerPointToLatLng([x * scale, 0]).lng;
      const u = Math.max(0, Math.min(1, (lng - minLon) / lonSpan));
      const fx = u * (cols - 1);
      const c0 = Math.floor(fx);
      colIdx0[x] = c0;
      colIdx1[x] = Math.min(cols - 1, c0 + 1);
      colTx[x] = fx - c0;
    }

    const rowIdx0 = new Int16Array(oh);
    const rowIdx1 = new Int16Array(oh);
    const rowTy = new Float32Array(oh);

    for (let y = 0; y < oh; y++) {
      const lat = this.map.containerPointToLatLng([0, y * scale]).lat;
      const v = Math.max(0, Math.min(1, (lat - minLat) / latSpan));
      const fy = v * (rows - 1);
      const r0 = Math.floor(fy);
      rowIdx0[y] = r0;
      rowIdx1[y] = Math.min(rows - 1, r0 + 1);
      rowTy[y] = fy - r0;
    }

    for (let y = 0; y < oh; y++) {
      const r0 = rowIdx0[y];
      const r1 = rowIdx1[y];
      const ty = rowTy[y];
      const rowOffset0 = r0 * cols;
      const rowOffset1 = r1 * cols;

      for (let x = 0; x < ow; x++) {
        const c0 = colIdx0[x];
        const c1 = colIdx1[x];
        const tx = colTx[x];

        const p00 = values[rowOffset0 + c0];
        const p10 = values[rowOffset0 + c1];
        const p01 = values[rowOffset1 + c0];
        const p11 = values[rowOffset1 + c1];

        const w00 = (1 - tx) * (1 - ty);
        const w10 = tx * (1 - ty);
        const w01 = (1 - tx) * ty;
        const w11 = tx * ty;

        let outR = 0;
        let outG = 0;
        let outB = 0;
        let outA = 0;

        // Layer 1: Temperature field
        if (hasTempWash) {
          const temp =
            p00.temp * w00 + p10.temp * w10 + p01.temp * w01 + p11.temp * w11;
          if (Number.isFinite(temp)) {
            const [r, g, b] = interpolateColorStops(temp, palette.stops);
            const a = palette.opacity;
            outR = r;
            outG = g;
            outB = b;
            outA = a;
          }
        }

        // Layer 2: Cloud coverage veil
        if (hasClouds) {
          const cloud =
            p00.cloud * w00 + p10.cloud * w10 + p01.cloud * w01 + p11.cloud * w11;
          if (Number.isFinite(cloud) && cloud > 8) {
            const a = Math.min(0.54, ((cloud - 8) / 92) * 0.54);
            outR = outR * (1 - a) + 215 * a;
            outG = outG * (1 - a) + 225 * a;
            outB = outB * (1 - a) + 238 * a;
            outA = Math.min(0.75, outA + a * (1 - outA));
          }
        }

        // Layer 3: Wind speed field shading
        if (hasWind) {
          const wind =
            p00.windSpeed * w00 +
            p10.windSpeed * w10 +
            p01.windSpeed * w01 +
            p11.windSpeed * w11;
          if (Number.isFinite(wind) && wind > 8) {
            const [r, g, b] = interpolateColorStops(wind, WIND_STOPS);
            const a = Math.min(0.36, ((wind - 8) / 60) * 0.36);
            outR = outR * (1 - a) + r * a;
            outG = outG * (1 - a) + g * a;
            outB = outB * (1 - a) + b * a;
            outA = Math.min(0.78, outA + a * (1 - outA));
          }
        }

        // Layer 4: Precipitation intensity (higher contrast on bright Vivid/OSM maps)
        if (hasPrecip) {
          const precip =
            p00.precip * w00 +
            p10.precip * w10 +
            p01.precip * w01 +
            p11.precip * w11;
          if (Number.isFinite(precip) && precip >= 0.05) {
            const [r, g, b] = interpolateColorStops(precip, PRECIP_STOPS);
            const isLightMap = document.body.classList.contains('map-light');
            const norm = Math.min(1, precip / 5.5);
            const a = isLightMap
              ? Math.min(0.76, 0.28 + norm * 0.48)
              : Math.min(0.70, 0.22 + norm * 0.48);
            outR = outR * (1 - a) + r * a;
            outG = outG * (1 - a) + g * a;
            outB = outB * (1 - a) + b * a;
            outA = Math.min(0.88, outA + a * (1 - outA));
          }
        }

        // Layer 5: Snowfall intensity
        if (hasSnow) {
          const snow =
            p00.snow * w00 + p10.snow * w10 + p01.snow * w01 + p11.snow * w11;
          if (Number.isFinite(snow) && snow >= 0.03) {
            const [r, g, b] = interpolateColorStops(snow, SNOW_STOPS);
            const a = Math.min(0.72, 0.2 + Math.min(1, snow / 2.5) * 0.52);
            outR = outR * (1 - a) + r * a;
            outG = outG * (1 - a) + g * a;
            outB = outB * (1 - a) + b * a;
            outA = Math.min(0.88, outA + a * (1 - outA));
          }
        }

        const idx = (y * ow + x) * 4;
        data[idx] = Math.round(outR);
        data[idx + 1] = Math.round(outG);
        data[idx + 2] = Math.round(outB);
        data[idx + 3] = Math.round(outA * 255);
      }
    }

    this.offCtx.putImageData(img, 0, 0);
    this.ctx.save();
    this.ctx.imageSmoothingEnabled = true;
    this.ctx.imageSmoothingQuality = 'high';
    this.ctx.drawImage(this.offscreen, 0, 0, width, height);
    this.ctx.restore();
  }

  /**
   * Computes and renders real Marching Squares isobar contours for atmospheric pressure.
   */
  renderPressureIsobars(ctx) {
    const { rows, cols, values } = this.snapshot;
    if (rows < 2 || cols < 2) return;

    let minP = Infinity;
    let maxP = -Infinity;
    for (const pt of values) {
      if (Number.isFinite(pt.pressure)) {
        if (pt.pressure < minP) minP = pt.pressure;
        if (pt.pressure > maxP) maxP = pt.pressure;
      }
    }
    if (!Number.isFinite(minP) || !Number.isFinite(maxP)) return;

    const span = maxP - minP;
    const step = span < 4 ? 0.5 : span < 12 ? 1 : span < 28 ? 2 : 4;
    const firstLevel = Math.ceil(minP / step) * step;

    // Precompute screen positions of grid vertices
    const ptsXY = values.map((v) => this.map.latLngToContainerPoint([v.lat, v.lon]));

    ctx.save();
    ctx.lineWidth = 1.25;
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.7)';
    ctx.fillStyle = 'rgba(241, 245, 249, 0.92)';
    ctx.font = '500 10px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const placedLabels = [];

    for (let level = firstLevel; level <= maxP; level += step) {
      let labelPlaced = false;
      ctx.beginPath();

      for (let r = 0; r < rows - 1; r++) {
        for (let c = 0; c < cols - 1; c++) {
          const i0 = r * cols + c;
          const i1 = r * cols + (c + 1);
          const i2 = (r + 1) * cols + (c + 1);
          const i3 = (r + 1) * cols + c;

          const v0 = values[i0].pressure;
          const v1 = values[i1].pressure;
          const v2 = values[i2].pressure;
          const v3 = values[i3].pressure;

          const p0 = ptsXY[i0];
          const p1 = ptsXY[i1];
          const p2 = ptsXY[i2];
          const p3 = ptsXY[i3];

          const mask =
            (v0 >= level ? 8 : 0) |
            (v1 >= level ? 4 : 0) |
            (v2 >= level ? 2 : 0) |
            (v3 >= level ? 1 : 0);

          if (mask === 0 || mask === 15) continue;

          const interpEdge = (pa, pb, va, vb) => {
            const denom = vb - va;
            const t = Math.abs(denom) < 1e-6 ? 0.5 : (level - va) / denom;
            return {
              x: pa.x + (pb.x - pa.x) * t,
              y: pa.y + (pb.y - pa.y) * t,
            };
          };

          const top = interpEdge(p0, p1, v0, v1);
          const right = interpEdge(p1, p2, v1, v2);
          const bottom = interpEdge(p3, p2, v3, v2);
          const left = interpEdge(p0, p3, v0, v3);

          const segments = [];
          switch (mask) {
            case 1:
            case 14:
              segments.push([left, bottom]);
              break;
            case 2:
            case 13:
              segments.push([bottom, right]);
              break;
            case 3:
            case 12:
              segments.push([left, right]);
              break;
            case 4:
            case 11:
              segments.push([top, right]);
              break;
            case 5:
              segments.push([left, top], [bottom, right]);
              break;
            case 6:
            case 9:
              segments.push([top, bottom]);
              break;
            case 7:
            case 8:
              segments.push([left, top]);
              break;
            case 10:
              segments.push([top, right], [left, bottom]);
              break;
          }

          for (const [a, b] of segments) {
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);

            if (!labelPlaced) {
              const mx = (a.x + b.x) * 0.5;
              const my = (a.y + b.y) * 0.5;
              const nearEdge =
                mx < 70 ||
                mx > this.canvas.width - 70 ||
                my < 70 ||
                my > this.canvas.height - 120;
              const collides = placedLabels.some(
                (pt) => Math.hypot(pt.x - mx, pt.y - my) < 90
              );
              if (!nearEdge && !collides) {
                placedLabels.push({ x: mx, y: my, text: `${level}` });
                labelPlaced = true;
              }
            }
          }
        }
      }

      ctx.stroke();
    }

    // Draw clean haloed hPa labels along isobars
    for (const lbl of placedLabels) {
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(11, 15, 21, 0.9)';
      ctx.strokeText(`${lbl.text} hPa`, lbl.x, lbl.y);
      ctx.fillText(`${lbl.text} hPa`, lbl.x, lbl.y);
    }

    ctx.restore();
  }

  /**
   * Renders zoom-adaptive, collision-culled numerical temperature labels directly on the map.
   */
  renderTemperatureLabels() {
    const zoom = this.map.getZoom();
    const bounds = this.map.getBounds();
    const minSpacingPx = zoom >= 12 ? 64 : zoom >= 9 ? 82 : 104;
    const decimals = zoom >= 12 ? 1 : 0;

    const topMargin = Math.min(68, Math.max(46, Math.round(this.canvas.height * 0.14)));
    const bottomMargin = Math.min(120, Math.max(82, Math.round(this.canvas.height * 0.24)));

    const visibleCandidates = [];
    for (let i = 0; i < this.snapshot.values.length; i++) {
      const pt = this.snapshot.values[i];
      if (!Number.isFinite(pt.temp) || !bounds.contains([pt.lat, pt.lon])) continue;
      const screen = this.map.latLngToContainerPoint([pt.lat, pt.lon]);
      // Keep away from top HUD & bottom timeline edges
      if (screen.y < topMargin || screen.y > this.canvas.height - bottomMargin) continue;
      if (screen.x < 32 || screen.x > this.canvas.width - 32) continue;
      visibleCandidates.push({ index: i, pt, screen });
    }

    // Sort from center outward so central points always survive collision culling
    const centerX = this.canvas.width * 0.5;
    const centerY = this.canvas.height * 0.5;
    visibleCandidates.sort(
      (a, b) =>
        Math.hypot(a.screen.x - centerX, a.screen.y - centerY) -
        Math.hypot(b.screen.x - centerX, b.screen.y - centerY)
    );

    const kept = new Map();
    const acceptedScreens = [];

    for (const item of visibleCandidates) {
      const overlaps = acceptedScreens.some(
        (s) => Math.hypot(s.x - item.screen.x, s.y - item.screen.y) < minSpacingPx
      );
      if (overlaps) continue;
      acceptedScreens.push(item.screen);
      kept.set(item.index, item.pt);
    }

    // Remove markers no longer visible/kept
    for (const [idx, marker] of this.tempMarkers.entries()) {
      if (!kept.has(idx)) {
        this.tempLayerGroup.removeLayer(marker);
        this.tempMarkers.delete(idx);
      }
    }

    // Create or update kept markers in-place for flicker-free playback
    const isDay = this.snapshot.isDay ?? true;
    for (const [idx, pt] of kept.entries()) {
      const text = `${pt.temp.toFixed(decimals)}°`;
      const dotColor = temperatureToCssColor(pt.temp, this.thermalPaletteId);
      const weatherKey = `${pt.weatherCode ?? 'none'}:${isDay ? 1 : 0}`;
      const existing = this.tempMarkers.get(idx);

      if (existing) {
        existing.setLatLng([pt.lat, pt.lon]);
        const el = existing.getElement();
        if (el) {
          const valSpan = el.querySelector('.temp-label-val');
          const dotSpan = el.querySelector('.temp-label-dot');
          const iconSpan = el.querySelector('.temp-weather-icon');
          if (valSpan) valSpan.textContent = text;
          if (dotSpan) dotSpan.style.backgroundColor = dotColor;
          if (iconSpan && iconSpan.dataset.weatherKey !== weatherKey) {
            iconSpan.dataset.weatherKey = weatherKey;
            iconSpan.innerHTML = getWeatherIconSvg(pt.weatherCode, isDay);
          }
        }
      } else {
        const iconSvg = getWeatherIconSvg(pt.weatherCode, isDay);
        const icon = L.divIcon({
          className: 'temp-marker-icon',
          iconSize: [0, 0],
          html: `<div class="temp-label"><span class="temp-weather-icon" data-weather-key="${weatherKey}">${iconSvg}</span><span class="temp-label-dot" style="background:${dotColor}"></span><span class="temp-label-val">${text}</span></div>`,
        });
        const marker = L.marker([pt.lat, pt.lon], {
          icon,
          interactive: false,
          keyboard: false,
        }).addTo(this.tempLayerGroup);
        this.tempMarkers.set(idx, marker);
      }
    }
  }

  /**
   * Renders directional wind vector arrows + speed readouts.
   * Meteorological wind_direction_10m is where wind comes FROM (0°=N -> flows South 180°).
   */
  renderWindVectors() {
    const zoom = this.map.getZoom();
    const bounds = this.map.getBounds();
    const hasTemp = this.activeLayers.has('temperature');
    const minSpacingPx = zoom >= 12 ? 78 : zoom >= 9 ? 94 : 112;

    const kept = new Map();
    const acceptedScreens = [];

    const topMargin = Math.min(70, Math.max(46, Math.round(this.canvas.height * 0.14)));
    const bottomMargin = Math.min(120, Math.max(82, Math.round(this.canvas.height * 0.24)));

    for (let i = 0; i < this.snapshot.values.length; i++) {
      const pt = this.snapshot.values[i];
      if (!Number.isFinite(pt.windSpeed) || !bounds.contains([pt.lat, pt.lon])) continue;
      const screen = this.map.latLngToContainerPoint([pt.lat, pt.lon]);
      if (screen.y < topMargin || screen.y > this.canvas.height - bottomMargin) continue;
      if (screen.x < 36 || screen.x > this.canvas.width - 36) continue;

      const overlaps = acceptedScreens.some(
        (s) => Math.hypot(s.x - screen.x, s.y - screen.y) < minSpacingPx
      );
      if (overlaps) continue;
      acceptedScreens.push(screen);
      kept.set(i, pt);
    }

    for (const [idx, marker] of this.windMarkers.entries()) {
      if (!kept.has(idx)) {
        this.windLayerGroup.removeLayer(marker);
        this.windMarkers.delete(idx);
      }
    }

    for (const [idx, pt] of kept.entries()) {
      // Wind blows TOWARD (windDir + 180) deg; SVG arrow points UP (0 deg = North)
      const flowDeg = ((pt.windDir ?? 0) + 180) % 360;
      const speedText = `${Math.round(pt.windSpeed)} km/h`;
      const offsetY = hasTemp ? 'transform: translate(-50%, calc(-50% + 22px));' : '';
      const existing = this.windMarkers.get(idx);

      if (existing) {
        existing.setLatLng([pt.lat, pt.lon]);
        const el = existing.getElement();
        if (el) {
          const arrow = el.querySelector('.wind-arrow');
          const txt = el.querySelector('.wind-speed-text');
          const wrap = el.querySelector('.wind-label');
          if (arrow) arrow.style.transform = `rotate(${flowDeg.toFixed(0)}deg)`;
          if (txt) txt.textContent = speedText;
          if (wrap) wrap.style.cssText = offsetY;
        }
      } else {
        const icon = L.divIcon({
          className: 'wind-marker-icon',
          iconSize: [0, 0],
          html: `<div class="wind-label" style="${offsetY}">
            <svg class="wind-arrow" style="transform: rotate(${flowDeg.toFixed(0)}deg)" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <line x1="12" y1="19" x2="12" y2="5"></line>
              <polyline points="6 11 12 5 18 11"></polyline>
            </svg>
            <span class="wind-speed-text">${speedText}</span>
          </div>`,
        });
        const marker = L.marker([pt.lat, pt.lon], {
          icon,
          interactive: false,
          keyboard: false,
        }).addTo(this.windLayerGroup);
        this.windMarkers.set(idx, marker);
      }
    }
  }
}
