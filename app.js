/**
 * WEATHER APP by m4dj
 * Minimalist interactive geographical weather map application.
 */

import {
  MODEL_CATALOG,
  fetchGridForecast,
  probeAvailableModels,
  searchLocations,
} from './js/api.js';
import {
  boundsForRadiusKm,
  buildInterpolatedGridSnapshot,
  buildSamplingGrid,
  computeCenterHourlyStrip,
  computeVisibleAreaMinMax,
  sampleSnapshotAt,
  shouldRefreshGrid,
} from './js/grid.js';
import { LAYER_DEFINITIONS, WeatherLayersController } from './js/layers.js';
import {
  formatHourParts,
  getDayLabels,
  getMapStyleMeta,
  renderDayTabs,
  renderHourlyWeatherStrip,
  renderLayersMenu,
  renderLegends,
  renderMapStyleOptions,
  renderModelOptions,
  renderPaletteSelector,
  renderPointInspection,
  renderSearchResults,
  setActiveHourlyStripHour,
  updateAreaMinMaxDisplay,
  updateFeelsLikeDisplay,
} from './js/ui.js';

// Default startup location: Nova Gorica, Slovenia (~15 km exploration radius)
const DEFAULT_LOCATION = {
  name: 'Nova Gorica',
  lat: 45.9560,
  lon: 13.6484,
  radiusKm: 15,
};

const PLAY_SPEEDS = [
  { label: '1×', hoursPerSecond: 1.0 },
  { label: '2×', hoursPerSecond: 2.0 },
  { label: '0.5×', hoursPerSecond: 0.5 },
];

const state = {
  dayIndex: 0, // 0 = Today, 1 = Tomorrow, 2 = Day +2, 3 = Day +3
  hourInDay: new Date().getHours(), // 0..23.99 float during smooth playback
  isPlaying: false,
  speedIndex: 0,
  activeModelId: 'icon_seamless',
  availableModels: MODEL_CATALOG.map((m) => ({
    ...m,
    supportedDays: [true, true, true, true],
  })),
  activeLayers: new Set(
    LAYER_DEFINITIONS.filter((l) => l.defaultEnabled).map((l) => l.id)
  ),
  thermalPaletteId: localStorage.getItem('weather_m4dj_palette') || 'blue_red',
  mapStyleId: localStorage.getItem('weather_m4dj_map_style_v4') || 'vivid',
  currentGridSpec: null,
  gridData: null,
  currentSnapshot: null,
  searchResults: [],
  searchActiveIndex: -1,
  inspectedPoint: null,
  isLoading: false,
  lastFrameTime: 0,
  rafId: null,
};

// DOM References
const dom = {
  searchInput: document.getElementById('location-search'),
  searchClear: document.getElementById('search-clear'),
  searchResults: document.getElementById('search-results'),
  searchWrapper: document.getElementById('search-wrapper'),
  areaMinMaxLabel: document.getElementById('area-minmax-label'),
  areaMinMaxValues: document.getElementById('area-minmax-values'),
  areaFeelsValue: document.getElementById('area-feels-value'),
  loadingIndicator: document.getElementById('loading-indicator'),
  modelToggle: document.getElementById('model-toggle'),
  modelMenu: document.getElementById('model-menu'),
  modelOptions: document.getElementById('model-options'),
  activeModelLabel: document.getElementById('active-model-label'),
  layersToggle: document.getElementById('layers-toggle'),
  layersMenu: document.getElementById('layers-menu'),
  layersList: document.getElementById('layers-list'),
  paletteSelector: document.getElementById('palette-selector'),
  layersCount: document.getElementById('layers-count'),
  layerLegend: document.getElementById('layer-legend'),
  floatingLegend: document.getElementById('floating-legend'),
  mapStyleToggle: document.getElementById('map-style-toggle'),
  mapStyleMenu: document.getElementById('map-style-menu'),
  mapStyleOptions: document.getElementById('map-style-options'),
  mapStyleLabel: document.getElementById('map-style-label'),
  pwaInstallBtn: document.getElementById('pwa-install-btn'),
  iosInstallModal: document.getElementById('ios-install-modal'),
  iosInstallClose: document.getElementById('ios-install-close'),
  gpsLocate: document.getElementById('gps-locate'),
  zoomIn: document.getElementById('zoom-in'),
  zoomOut: document.getElementById('zoom-out'),
  dayTabs: document.getElementById('day-tabs'),
  hourlyWeatherStrip: document.getElementById('hourly-weather-strip'),
  forecastDatetime: document.getElementById('forecast-datetime'),
  speedToggle: document.getElementById('speed-toggle'),
  playPauseBtn: document.getElementById('play-pause-btn'),
  iconPlay: document.getElementById('icon-play'),
  iconPause: document.getElementById('icon-pause'),
  hourSlider: document.getElementById('hour-slider'),
  sourceModelInfo: document.getElementById('source-model-info'),
  sourceMapInfo: document.getElementById('source-map-info'),
  errorBanner: document.getElementById('error-banner'),
  errorMessage: document.getElementById('error-message'),
  errorRetry: document.getElementById('error-retry'),
  pointInspect: document.getElementById('point-inspect'),
  inspectCoords: document.getElementById('inspect-coords'),
  inspectValues: document.getElementById('inspect-values'),
  inspectClose: document.getElementById('inspect-close'),
};

// Initialize Leaflet Map
const map = L.map('map', {
  zoomControl: false,
  attributionControl: false,
  minZoom: 4,
  maxZoom: 16,
  worldCopyJump: true,
});

let activeTileLayer = null;

// Center on Nova Gorica (~15 km exploration radius)
map.fitBounds(
  boundsForRadiusKm(
    DEFAULT_LOCATION.lat,
    DEFAULT_LOCATION.lon,
    DEFAULT_LOCATION.radiusKm
  ),
  { animate: false }
);

const layersController = new WeatherLayersController(map);

let gridAbortController = null;
let probeAbortController = null;
let searchAbortController = null;
let viewportDebounceTimer = null;
let searchDebounceTimer = null;

function setLoading(loading) {
  state.isLoading = loading;
  dom.loadingIndicator.classList.toggle('hidden', !loading);
}

function showError(message) {
  dom.errorMessage.textContent = message;
  dom.errorBanner.classList.remove('hidden');
}

function hideError() {
  dom.errorBanner.classList.add('hidden');
}

function getSelectedModelMeta() {
  return (
    state.availableModels.find((m) => m.id === state.activeModelId) ||
    MODEL_CATALOG.find((m) => m.id === state.activeModelId) ||
    MODEL_CATALOG[0]
  );
}

function updateModelBadge() {
  const meta = getSelectedModelMeta();
  dom.activeModelLabel.textContent = meta.shortLabel;
  dom.sourceModelInfo.textContent = `Data: Open-Meteo · Model: ${meta.label}`;
}

function ensureCompatibleModelForDay() {
  const compatible = state.availableModels.filter(
    (m) => m.supportedDays?.[state.dayIndex]
  );
  if (compatible.length === 0) return false;

  const isCurrentValid = compatible.some((m) => m.id === state.activeModelId);
  if (!isCurrentValid) {
    state.activeModelId = compatible[0].id;
    updateModelBadge();
    return true; // model changed
  }
  return false;
}

function syncTimelineUI() {
  const globalHour = state.dayIndex * 24 + state.hourInDay;
  const discreteIdx = Math.min(
    Math.max(0, Math.floor(globalHour)),
    (state.gridData?.times?.length || 96) - 1
  );
  const isoStr = state.gridData?.times?.[discreteIdx];
  const dayDateStr = isoStr ? isoStr.slice(0, 10) : null;

  const { dateLabel, timeLabel } = formatHourParts(
    dayDateStr,
    state.hourInDay
  );
  dom.forecastDatetime.textContent = '';
  if (dateLabel) {
    const dateSpan = document.createElement('span');
    dateSpan.className = 'forecast-date';
    dateSpan.textContent = `${dateLabel} · `;
    dom.forecastDatetime.appendChild(dateSpan);
  }
  const timeSpan = document.createElement('span');
  timeSpan.className = 'forecast-time';
  timeSpan.textContent = timeLabel;
  dom.forecastDatetime.appendChild(timeSpan);
  dom.hourSlider.value = String(Math.floor(state.hourInDay));
  dom.speedToggle.textContent = PLAY_SPEEDS[state.speedIndex].label;

  dom.iconPlay.classList.toggle('hidden', state.isPlaying);
  dom.iconPause.classList.toggle('hidden', !state.isPlaying);
  dom.playPauseBtn.setAttribute(
    'aria-label',
    state.isPlaying ? 'Pause forecast animation' : 'Play forecast animation'
  );
  setActiveHourlyStripHour(
    dom.hourlyWeatherStrip,
    Math.floor(state.hourInDay)
  );
}

function updateCenterHourlyUI() {
  const center = map.getCenter();
  const items = computeCenterHourlyStrip(
    state.gridData,
    center.lat,
    center.lng,
    state.dayIndex
  );
  renderHourlyWeatherStrip(
    dom.hourlyWeatherStrip,
    items,
    Math.floor(state.hourInDay),
    handleSelectHour
  );
}

function updateAreaMinMaxUI() {
  const labels = getDayLabels(state.gridData?.times);
  const minMax = computeVisibleAreaMinMax(
    state.gridData,
    map.getBounds(),
    state.dayIndex
  );
  updateAreaMinMaxDisplay(
    dom.areaMinMaxLabel,
    dom.areaMinMaxValues,
    minMax,
    labels[state.dayIndex]
  );
}

function refreshInterpolatedFrame() {
  if (!state.gridData) return;
  const globalHourFloat = state.dayIndex * 24 + state.hourInDay;
  const snapshot = buildInterpolatedGridSnapshot(
    state.gridData,
    globalHourFloat
  );
  state.currentSnapshot = snapshot;
  layersController.setSnapshot(snapshot);
  syncTimelineUI();

  const center = map.getCenter();
  const centerSample = sampleSnapshotAt(snapshot, center.lat, center.lng);
  updateFeelsLikeDisplay(dom.areaFeelsValue, centerSample?.apparentTemp);

  if (state.inspectedPoint) {
    const sample = sampleSnapshotAt(
      snapshot,
      state.inspectedPoint.lat,
      state.inspectedPoint.lon
    );
    renderPointInspection(
      dom.inspectCoords,
      dom.inspectValues,
      state.inspectedPoint.lat,
      state.inspectedPoint.lon,
      sample
    );
  }
}

async function refreshRegionalModels(center) {
  if (probeAbortController) probeAbortController.abort();
  probeAbortController = new AbortController();

  try {
    const verified = await probeAvailableModels(
      center.lat,
      center.lng,
      probeAbortController.signal
    );
    if (verified.length > 0) {
      state.availableModels = verified;
      const modelSwitched = ensureCompatibleModelForDay();
      renderModelOptions(
        dom.modelOptions,
        state.availableModels,
        state.activeModelId,
        state.dayIndex,
        handleSelectModel
      );
      updateModelBadge();
      if (modelSwitched) {
        await loadWeatherForViewport(true);
      }
    }
  } catch (err) {
    if (err.name === 'AbortError') return;
    // Keep existing verified list silently if probe fails
  }
}

async function loadWeatherForViewport(force = false) {
  const bounds = map.getBounds();
  const zoom = map.getZoom();

  if (!force && !shouldRefreshGrid(state.currentGridSpec, bounds, zoom)) {
    updateAreaMinMaxUI();
    updateCenterHourlyUI();
    if (state.currentSnapshot) {
      const center = map.getCenter();
      const centerSample = sampleSnapshotAt(
        state.currentSnapshot,
        center.lat,
        center.lng
      );
      updateFeelsLikeDisplay(dom.areaFeelsValue, centerSample?.apparentTemp);
    }
    return;
  }

  const gridSpec = buildSamplingGrid(bounds, map.getSize(), zoom);
  state.currentGridSpec = gridSpec;

  if (gridAbortController) gridAbortController.abort();
  gridAbortController = new AbortController();

  setLoading(true);
  hideError();

  try {
    const data = await fetchGridForecast(
      gridSpec,
      state.activeModelId,
      gridAbortController.signal
    );
    state.gridData = data;

    renderDayTabs(
      dom.dayTabs,
      data.times,
      state.dayIndex,
      handleSelectDay
    );
    updateModelBadge();
    updateAreaMinMaxUI();
    updateCenterHourlyUI();
    refreshInterpolatedFrame();
  } catch (err) {
    if (err.name === 'AbortError') return;
    showError(err.message || 'Failed to load Open-Meteo weather data.');
  } finally {
    setLoading(false);
  }
}

function handleSelectHour(hour) {
  if (state.isPlaying) {
    state.isPlaying = false;
    if (state.rafId) {
      cancelAnimationFrame(state.rafId);
      state.rafId = null;
    }
  }
  state.hourInDay = hour;
  refreshInterpolatedFrame();
}

function handleSelectDay(newDayIdx) {
  if (newDayIdx === state.dayIndex) return;
  state.dayIndex = newDayIdx;

  const modelSwitched = ensureCompatibleModelForDay();
  renderDayTabs(
    dom.dayTabs,
    state.gridData?.times,
    state.dayIndex,
    handleSelectDay
  );
  renderModelOptions(
    dom.modelOptions,
    state.availableModels,
    state.activeModelId,
    state.dayIndex,
    handleSelectModel
  );

  if (modelSwitched) {
    loadWeatherForViewport(true);
  } else {
    updateAreaMinMaxUI();
    updateCenterHourlyUI();
    refreshInterpolatedFrame();
  }
}

function handleSelectModel(modelId) {
  if (modelId === state.activeModelId) {
    closePopovers();
    return;
  }
  state.activeModelId = modelId;
  updateModelBadge();
  renderModelOptions(
    dom.modelOptions,
    state.availableModels,
    state.activeModelId,
    state.dayIndex,
    handleSelectModel
  );
  closePopovers();
  loadWeatherForViewport(true);
}

function handleToggleLayer(layerId) {
  if (state.activeLayers.has(layerId)) {
    state.activeLayers.delete(layerId);
  } else {
    state.activeLayers.add(layerId);
  }

  layersController.setActiveLayers(state.activeLayers);
  dom.layersCount.textContent = String(state.activeLayers.size);
  renderLayersMenu(
    dom.layersList,
    state.activeLayers,
    state.thermalPaletteId,
    handleToggleLayer
  );
  renderLegends(
    dom.layerLegend,
    dom.floatingLegend,
    state.activeLayers,
    state.thermalPaletteId
  );
}

function handleSelectPalette(paletteId) {
  state.thermalPaletteId = paletteId;
  localStorage.setItem('weather_m4dj_palette', paletteId);
  layersController.setThermalPalette(paletteId);
  renderLayersMenu(
    dom.layersList,
    state.activeLayers,
    state.thermalPaletteId,
    handleToggleLayer
  );
  renderPaletteSelector(
    dom.paletteSelector,
    state.thermalPaletteId,
    handleSelectPalette
  );
  renderLegends(
    dom.layerLegend,
    dom.floatingLegend,
    state.activeLayers,
    state.thermalPaletteId
  );
}

function applyMapStyle(styleId) {
  const style = getMapStyleMeta(styleId);
  state.mapStyleId = style.id;
  document.body.dataset.mapStyle = style.id;
  document.body.classList.toggle('map-light', style.isLight);
  if (dom.mapStyleLabel) {
    dom.mapStyleLabel.textContent = style.label;
  }
  if (dom.sourceMapInfo) {
    dom.sourceMapInfo.textContent = style.attribution;
  }

  if (activeTileLayer) {
    map.removeLayer(activeTileLayer);
  }
  if (style.overlayUrl) {
    const baseLayer = L.tileLayer(style.url, { ...style.options, zIndex: 1 });
    const refLayer = L.tileLayer(style.overlayUrl, { ...style.options, zIndex: 2 });
    activeTileLayer = L.layerGroup([baseLayer, refLayer]).addTo(map);
  } else {
    activeTileLayer = L.tileLayer(style.url, style.options).addTo(map);
    activeTileLayer.bringToBack();
  }

  renderMapStyleOptions(
    dom.mapStyleOptions,
    state.mapStyleId,
    handleSelectMapStyle
  );
  localStorage.setItem('weather_m4dj_map_style_v4', style.id);
}

function handleSelectMapStyle(styleId) {
  closePopovers();
  if (styleId === state.mapStyleId) return;
  applyMapStyle(styleId);
}

function setPlaying(playing) {
  state.isPlaying = playing;
  syncTimelineUI();

  if (playing) {
    state.lastFrameTime = performance.now();
    if (!state.rafId) {
      state.rafId = requestAnimationFrame(animationTick);
    }
  } else {
    if (state.rafId) {
      cancelAnimationFrame(state.rafId);
      state.rafId = null;
    }
    // Snap cleanly to current discrete hour when paused
    state.hourInDay = Math.floor(state.hourInDay);
    refreshInterpolatedFrame();
  }
}

let lastRenderClock = 0;

function animationTick(now) {
  if (!state.isPlaying) {
    state.rafId = null;
    return;
  }

  const dtSec = Math.min(0.1, (now - state.lastFrameTime) / 1000);
  state.lastFrameTime = now;

  const speed = PLAY_SPEEDS[state.speedIndex].hoursPerSecond;
  state.hourInDay += dtSec * speed;

  if (state.hourInDay >= 24) {
    state.hourInDay -= 24;
    const activeModel = getSelectedModelMeta();
    const maxSupportedDay = [3, 2, 1, 0].find(
      (d) => activeModel.supportedDays?.[d] !== false
    ) ?? 3;
    const nextDay = state.dayIndex + 1 > maxSupportedDay ? 0 : state.dayIndex + 1;
    if (nextDay !== state.dayIndex) {
      state.dayIndex = nextDay;
      renderDayTabs(
        dom.dayTabs,
        state.gridData?.times,
        state.dayIndex,
        handleSelectDay
      );
      updateAreaMinMaxUI();
      updateCenterHourlyUI();
    }
  }

  // Throttle canvas redraw to ~24 fps for smooth transitions with low CPU
  if (now - lastRenderClock >= 42) {
    lastRenderClock = now;
    refreshInterpolatedFrame();
  }

  state.rafId = requestAnimationFrame(animationTick);
}

// Popover management
function closePopovers() {
  dom.modelMenu.classList.add('hidden');
  dom.layersMenu.classList.add('hidden');
  dom.mapStyleMenu?.classList.add('hidden');
  dom.modelToggle.setAttribute('aria-expanded', 'false');
  dom.layersToggle.setAttribute('aria-expanded', 'false');
  dom.mapStyleToggle?.setAttribute('aria-expanded', 'false');
}

dom.modelToggle.addEventListener('click', (e) => {
  e.stopPropagation();
  const willOpen = dom.modelMenu.classList.contains('hidden');
  closePopovers();
  if (willOpen) {
    dom.modelMenu.classList.remove('hidden');
    dom.modelToggle.setAttribute('aria-expanded', 'true');
  }
});

dom.layersToggle.addEventListener('click', (e) => {
  e.stopPropagation();
  const willOpen = dom.layersMenu.classList.contains('hidden');
  closePopovers();
  if (willOpen) {
    dom.layersMenu.classList.remove('hidden');
    dom.layersToggle.setAttribute('aria-expanded', 'true');
  }
});

dom.mapStyleToggle?.addEventListener('click', (e) => {
  e.stopPropagation();
  const willOpen = dom.mapStyleMenu.classList.contains('hidden');
  closePopovers();
  if (willOpen) {
    dom.mapStyleMenu.classList.remove('hidden');
    dom.mapStyleToggle.setAttribute('aria-expanded', 'true');
  }
});

document.addEventListener('click', (e) => {
  if (
    !dom.modelMenu.contains(e.target) &&
    !dom.modelToggle.contains(e.target) &&
    !dom.layersMenu.contains(e.target) &&
    !dom.layersToggle.contains(e.target) &&
    !dom.mapStyleMenu?.contains(e.target) &&
    !dom.mapStyleToggle?.contains(e.target)
  ) {
    closePopovers();
  }
  if (!dom.searchWrapper.contains(e.target)) {
    hideSearchDropdown();
  }
});

// GPS Current Location Button
let gpsMarker = null;

function handleLocateUser() {
  if (!('geolocation' in navigator)) {
    showError('Geolocation is not supported by your browser.');
    return;
  }

  dom.gpsLocate.classList.add('locating');
  dom.gpsLocate.disabled = true;
  hideError();

  navigator.geolocation.getCurrentPosition(
    (pos) => {
      dom.gpsLocate.classList.remove('locating');
      dom.gpsLocate.disabled = false;

      const { latitude, longitude } = pos.coords;
      if (gpsMarker) {
        gpsMarker.setLatLng([latitude, longitude]);
      } else {
        const icon = L.divIcon({
          className: 'gps-user-icon',
          iconSize: [0, 0],
          html: '<div class="gps-user-dot"></div>',
        });
        gpsMarker = L.marker([latitude, longitude], {
          icon,
          interactive: false,
          keyboard: false,
        }).addTo(map);
      }

      forceNextViewportLoad = true;
      map.fitBounds(boundsForRadiusKm(latitude, longitude, 15), {
        animate: true,
        duration: 0.45,
      });
    },
    (err) => {
      dom.gpsLocate.classList.remove('locating');
      dom.gpsLocate.disabled = false;
      if (err.code === err.PERMISSION_DENIED) {
        showError('Location access denied. Enable GPS/location permission or use search.');
      } else {
        showError('Unable to determine your current GPS position.');
      }
    },
    {
      enableHighAccuracy: true,
      timeout: 10000,
      maximumAge: 60000,
    }
  );
}

dom.gpsLocate.addEventListener('click', handleLocateUser);

// Zoom controls
dom.zoomIn.addEventListener('click', () => map.zoomIn());
dom.zoomOut.addEventListener('click', () => map.zoomOut());

// Timeline controls
dom.playPauseBtn.addEventListener('click', () => {
  setPlaying(!state.isPlaying);
});

dom.speedToggle.addEventListener('click', () => {
  state.speedIndex = (state.speedIndex + 1) % PLAY_SPEEDS.length;
  syncTimelineUI();
});

dom.hourSlider.addEventListener('input', (e) => {
  if (state.isPlaying) {
    state.isPlaying = false;
    if (state.rafId) {
      cancelAnimationFrame(state.rafId);
      state.rafId = null;
    }
  }
  state.hourInDay = Number(e.target.value);
  refreshInterpolatedFrame();
});

dom.errorRetry.addEventListener('click', () => {
  loadWeatherForViewport(true);
});

// Map click inspection
map.on('click', (e) => {
  if (!state.currentSnapshot) return;
  const { lat, lng } = e.latlng;
  state.inspectedPoint = { lat, lon: lng };
  const sample = sampleSnapshotAt(state.currentSnapshot, lat, lng);
  renderPointInspection(dom.inspectCoords, dom.inspectValues, lat, lng, sample);
  dom.pointInspect.classList.remove('hidden');
});

dom.inspectClose.addEventListener('click', () => {
  state.inspectedPoint = null;
  dom.pointInspect.classList.add('hidden');
});

let forceNextViewportLoad = false;

// Map movement / zoom updates
map.on('moveend zoomend', () => {
  clearTimeout(viewportDebounceTimer);
  const delay = forceNextViewportLoad ? 30 : 240;
  viewportDebounceTimer = setTimeout(() => {
    const force = forceNextViewportLoad;
    forceNextViewportLoad = false;
    refreshRegionalModels(map.getCenter());
    loadWeatherForViewport(force);
  }, delay);
});

// Geocoding Search
function hideSearchDropdown() {
  dom.searchResults.classList.add('hidden');
  dom.searchInput.setAttribute('aria-expanded', 'false');
  state.searchActiveIndex = -1;
}

function selectSearchLocation(loc) {
  dom.searchInput.value = loc.name;
  dom.searchClear.classList.remove('hidden');
  hideSearchDropdown();

  forceNextViewportLoad = true;
  const targetBounds = boundsForRadiusKm(loc.latitude, loc.longitude, 15);
  map.fitBounds(targetBounds, { animate: true, duration: 0.45 });
}

async function performSearch(query) {
  if (searchAbortController) searchAbortController.abort();
  searchAbortController = new AbortController();

  try {
    const results = await searchLocations(query, searchAbortController.signal);
    state.searchResults = results;
    state.searchActiveIndex = results.length > 0 ? 0 : -1;
    renderSearchResults(
      dom.searchResults,
      results,
      state.searchActiveIndex,
      selectSearchLocation
    );
    dom.searchInput.setAttribute('aria-expanded', 'true');
  } catch (err) {
    if (err.name === 'AbortError') return;
    state.searchResults = [];
    renderSearchResults(dom.searchResults, [], -1, selectSearchLocation);
  }
}

dom.searchInput.addEventListener('input', (e) => {
  const val = e.target.value;
  dom.searchClear.classList.toggle('hidden', val.length === 0);

  clearTimeout(searchDebounceTimer);
  if (val.trim().length < 2) {
    hideSearchDropdown();
    return;
  }

  searchDebounceTimer = setTimeout(() => performSearch(val), 240);
});

dom.searchInput.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    hideSearchDropdown();
    dom.searchInput.blur();
    return;
  }

  if (e.key === 'ArrowDown' && state.searchResults.length > 0) {
    e.preventDefault();
    state.searchActiveIndex =
      (state.searchActiveIndex + 1) % state.searchResults.length;
    renderSearchResults(
      dom.searchResults,
      state.searchResults,
      state.searchActiveIndex,
      selectSearchLocation
    );
  } else if (e.key === 'ArrowUp' && state.searchResults.length > 0) {
    e.preventDefault();
    state.searchActiveIndex =
      (state.searchActiveIndex - 1 + state.searchResults.length) %
      state.searchResults.length;
    renderSearchResults(
      dom.searchResults,
      state.searchResults,
      state.searchActiveIndex,
      selectSearchLocation
    );
  } else if (e.key === 'Enter') {
    e.preventDefault();
    if (
      state.searchResults.length > 0 &&
      state.searchActiveIndex >= 0
    ) {
      selectSearchLocation(state.searchResults[state.searchActiveIndex]);
    } else if (dom.searchInput.value.trim().length >= 2) {
      performSearch(dom.searchInput.value).then(() => {
        if (state.searchResults.length > 0) {
          selectSearchLocation(state.searchResults[0]);
        }
      });
    }
  }
});

dom.searchClear.addEventListener('click', () => {
  dom.searchInput.value = '';
  dom.searchClear.classList.add('hidden');
  state.searchResults = [];
  hideSearchDropdown();
  dom.searchInput.focus();
});

// Initial UI Render & Startup Fetch
applyMapStyle(state.mapStyleId);
layersController.setThermalPalette(state.thermalPaletteId);
renderDayTabs(dom.dayTabs, null, state.dayIndex, handleSelectDay);
renderLayersMenu(
  dom.layersList,
  state.activeLayers,
  state.thermalPaletteId,
  handleToggleLayer
);
renderPaletteSelector(
  dom.paletteSelector,
  state.thermalPaletteId,
  handleSelectPalette
);
renderLegends(
  dom.layerLegend,
  dom.floatingLegend,
  state.activeLayers,
  state.thermalPaletteId
);
renderModelOptions(
  dom.modelOptions,
  state.availableModels,
  state.activeModelId,
  state.dayIndex,
  handleSelectModel
);
updateModelBadge();
syncTimelineUI();

// Start initial data load for Nova Gorica, Slovenia
refreshRegionalModels(map.getCenter());
loadWeatherForViewport(true);

// PWA Service Worker & In-App Install Prompt
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

let deferredInstallPrompt = null;
const isStandalone =
  window.matchMedia('(display-mode: standalone)').matches ||
  window.navigator.standalone === true;
const isIOS = /iphone|ipad|ipod/i.test(window.navigator.userAgent);
const iosInstallText = document.getElementById('ios-install-text');

if (isStandalone) {
  dom.pwaInstallBtn?.classList.add('hidden');
} else {
  dom.pwaInstallBtn?.classList.remove('hidden');

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    dom.pwaInstallBtn?.classList.remove('hidden');
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    dom.pwaInstallBtn?.classList.add('hidden');
    dom.iosInstallModal?.classList.add('hidden');
  });
}

dom.pwaInstallBtn?.addEventListener('click', async () => {
  if (deferredInstallPrompt) {
    await deferredInstallPrompt.prompt();
    const choice = await deferredInstallPrompt.userChoice;
    if (choice?.outcome === 'accepted') {
      deferredInstallPrompt = null;
      dom.pwaInstallBtn.classList.add('hidden');
    }
  } else {
    if (iosInstallText) {
      iosInstallText.innerHTML = isIOS
        ? '1. Tap the <strong>Share</strong> icon in Safari.<br />2. Scroll down and tap <strong>Add to Home Screen</strong>.'
        : '1. Open this app directly in Chrome/Edge (outside preview).<br />2. Tap browser menu (<strong>⋮</strong>) → <strong>Install app</strong> or <strong>Add to Home screen</strong>.';
    }
    dom.iosInstallModal?.classList.remove('hidden');
  }
});

dom.iosInstallClose?.addEventListener('click', () => {
  dom.iosInstallModal?.classList.add('hidden');
});

dom.iosInstallModal?.addEventListener('click', (e) => {
  if (e.target === dom.iosInstallModal) {
    dom.iosInstallModal.classList.add('hidden');
  }
});
