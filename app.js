/**
 * WEATHER by m4dj
 * Minimalist interactive geographical weather map application.
 */

import {
  MODEL_CATALOG,
  fetchGridForecast,
  probeAvailableModels,
  reverseGeocodeNearby,
  searchLocations,
} from './js/api.js';
import {
  boundsForRadiusKm,
  buildInterpolatedGridSnapshot,
  buildSamplingGrid,
  computeCenterHourlyStrip,
  computeDailyWeatherAlerts,
  computeFourDayOutlook,
  computeVisibleAreaMinMax,
  sampleSnapshotAt,
  shouldRefreshGrid,
} from './js/grid.js';
import {
  DEFAULT_LANG,
  getMapStyleLabel,
  normalizeLang,
  t,
} from './js/i18n.js';
import { LAYER_DEFINITIONS, WeatherLayersController } from './js/layers.js';
import {
  formatHourParts,
  getDayLabels,
  getMapStyleMeta,
  renderDayTabs,
  renderForecastSummaryModal,
  renderHourlyWeatherStrip,
  renderLayersMenu,
  renderLegends,
  renderMapStyleOptions,
  renderModelOptions,
  renderPaletteSelector,
  renderPointInspection,
  renderSearchResults,
  renderWeatherAlertsModal,
  setActiveHourlyStripHour,
  updateAreaMinMaxDisplay,
  updateFeelsLikeDisplay,
  updateSunArcDisplay,
} from './js/ui.js';

const APP_VERSION = 'v2.0';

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

const LANG_STORAGE_KEY = 'weather_m4dj_lang_v1';
const FAVORITES_STORAGE_KEY = 'weather_m4dj_favorites_v1';
const TIMELINE_EXPANDED_KEY = 'weather_m4dj_timeline_expanded_v1';
const MAX_FAVORITES = 5;

function loadFavorites() {
  try {
    const raw = localStorage.getItem(FAVORITES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item) =>
          item &&
          typeof item.name === 'string' &&
          item.name.trim().length > 0 &&
          typeof item.latitude === 'number' &&
          Number.isFinite(item.latitude) &&
          typeof item.longitude === 'number' &&
          Number.isFinite(item.longitude)
      )
      .slice(0, MAX_FAVORITES);
  } catch {
    return [];
  }
}

function saveFavorites(list) {
  try {
    localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage quota errors
  }
}

function locationKey(loc) {
  return `${loc.latitude.toFixed(3)},${loc.longitude.toFixed(3)}`;
}

const state = {
  lang: normalizeLang(localStorage.getItem(LANG_STORAGE_KEY) || DEFAULT_LANG),
  timelineExpanded: localStorage.getItem(TIMELINE_EXPANDED_KEY) === 'true',
  favorites: loadFavorites(),
  selectedLocation: {
    name: DEFAULT_LOCATION.name,
    latitude: DEFAULT_LOCATION.lat,
    longitude: DEFAULT_LOCATION.lon,
    admin1: 'Goriška',
    country: 'Slovenia',
  },
  isFavoritesView: false,
  limitNotice: '',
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
  mapEl: document.getElementById('map'),
  controlCluster: document.getElementById('control-cluster'),
  searchInput: document.getElementById('location-search'),
  searchFavBtn: document.getElementById('search-fav-btn'),
  searchClear: document.getElementById('search-clear'),
  searchResults: document.getElementById('search-results'),
  searchWrapper: document.getElementById('search-wrapper'),
  favToast: document.getElementById('fav-toast'),
  areaMinMax: document.getElementById('area-minmax'),
  areaMinMaxLabel: document.getElementById('area-minmax-label'),
  areaMinMaxValues: document.getElementById('area-minmax-values'),
  areaFeels: document.getElementById('area-feels'),
  areaFeelsLabel: document.getElementById('area-feels-label'),
  areaFeelsValue: document.getElementById('area-feels-value'),
  loadingIndicator: document.getElementById('loading-indicator'),
  loadingText: document.getElementById('loading-text'),
  modelToggle: document.getElementById('model-toggle'),
  modelMenu: document.getElementById('model-menu'),
  modelMenuTitle: document.getElementById('model-menu-title'),
  modelRegionNote: document.getElementById('model-region-note'),
  modelOptions: document.getElementById('model-options'),
  activeModelLabel: document.getElementById('active-model-label'),
  layersToggle: document.getElementById('layers-toggle'),
  layersBtnLabel: document.getElementById('layers-btn-label'),
  layersMenu: document.getElementById('layers-menu'),
  layersMenuTitle: document.getElementById('layers-menu-title'),
  layersMenuSubtitle: document.getElementById('layers-menu-subtitle'),
  layersCloseBtn: document.getElementById('layers-close-btn'),
  layersList: document.getElementById('layers-list'),
  paletteSelector: document.getElementById('palette-selector'),
  layersCount: document.getElementById('layers-count'),
  layerLegend: document.getElementById('layer-legend'),
  floatingLegend: document.getElementById('floating-legend'),
  mapStyleToggle: document.getElementById('map-style-toggle'),
  mapStyleMenu: document.getElementById('map-style-menu'),
  mapStyleMenuTitle: document.getElementById('map-style-menu-title'),
  mapStyleMenuSubtitle: document.getElementById('map-style-menu-subtitle'),
  mapStyleOptions: document.getElementById('map-style-options'),
  mapStyleLabel: document.getElementById('map-style-label'),
  langToggle: document.getElementById('lang-toggle'),
  langLabel: document.getElementById('lang-label'),
  sunArc: document.getElementById('sun-arc'),
  pwaInstallBtn: document.getElementById('pwa-install-btn'),
  iosInstallModal: document.getElementById('ios-install-modal'),
  iosInstallTitle: document.getElementById('ios-install-title'),
  iosInstallClose: document.getElementById('ios-install-close'),
  gpsLocate: document.getElementById('gps-locate'),
  zoomIn: document.getElementById('zoom-in'),
  zoomOut: document.getElementById('zoom-out'),
  forecastSummaryBtn: document.getElementById('forecast-summary-btn'),
  forecastSummaryModal: document.getElementById('forecast-summary-modal'),
  forecastSummaryTitle: document.getElementById('forecast-summary-title'),
  forecastSummarySubtitle: document.getElementById('forecast-summary-subtitle'),
  forecastSummaryClose: document.getElementById('forecast-summary-close'),
  forecastSummaryHighlight: document.getElementById('forecast-summary-highlight'),
  forecastSummaryList: document.getElementById('forecast-summary-list'),
  forecastSummaryFooter: document.getElementById('forecast-summary-footer'),
  weatherAlertBtn: document.getElementById('weather-alert-btn'),
  weatherAlertModal: document.getElementById('weather-alert-modal'),
  weatherAlertModalIcon: document.getElementById('weather-alert-modal-icon'),
  weatherAlertTitle: document.getElementById('weather-alert-title'),
  weatherAlertSubtitle: document.getElementById('weather-alert-subtitle'),
  weatherAlertClose: document.getElementById('weather-alert-close'),
  weatherAlertBody: document.getElementById('weather-alert-body'),
  weatherAlertDisclaimer: document.getElementById('weather-alert-disclaimer'),
  timelineDock: document.querySelector('.timeline-dock'),
  timelineExpandBtn: document.getElementById('timeline-expand-btn'),
  iconExpand: document.getElementById('icon-expand'),
  iconMinimize: document.getElementById('icon-minimize'),
  dayTabs: document.getElementById('day-tabs'),
  hourlyWeatherStrip: document.getElementById('hourly-weather-strip'),
  forecastDatetime: document.getElementById('forecast-datetime'),
  speedToggle: document.getElementById('speed-toggle'),
  playPauseBtn: document.getElementById('play-pause-btn'),
  iconPlay: document.getElementById('icon-play'),
  iconPause: document.getElementById('icon-pause'),
  hourSlider: document.getElementById('hour-slider'),
  sliderTicks: document.getElementById('slider-ticks'),
  appVersion: document.getElementById('app-version'),
  sourceModelInfo: document.getElementById('source-model-info'),
  sourceMapInfo: document.getElementById('source-map-info'),
  errorBanner: document.getElementById('error-banner'),
  errorMessage: document.getElementById('error-message'),
  errorRetry: document.getElementById('error-retry'),
  pointInspect: document.getElementById('point-inspect'),
  inspectPlaces: document.getElementById('inspect-places'),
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

let favToastTimer = null;

function showFavToast(message) {
  if (!dom.favToast) return;
  dom.favToast.textContent = message;
  dom.favToast.classList.remove('hidden');
  clearTimeout(favToastTimer);
  favToastTimer = setTimeout(() => {
    dom.favToast?.classList.add('hidden');
  }, 2600);
}

function isFavorite(loc) {
  if (!loc) return false;
  const key = locationKey(loc);
  return state.favorites.some((f) => locationKey(f) === key);
}

function updateSearchFavBtn() {
  if (!dom.searchFavBtn) return;
  const activeLoc = state.selectedLocation;
  const fav = Boolean(activeLoc && isFavorite(activeLoc));
  dom.searchFavBtn.classList.toggle('is-favorite', fav);
  dom.searchFavBtn.setAttribute('aria-pressed', fav ? 'true' : 'false');
  const label = fav ? t(state.lang, 'favRemove') : t(state.lang, 'favAdd');
  dom.searchFavBtn.title = activeLoc ? `${label}: ${activeLoc.name}` : label;
  dom.searchFavBtn.setAttribute('aria-label', dom.searchFavBtn.title);

  const svg = dom.searchFavBtn.querySelector('svg');
  if (svg) {
    svg.setAttribute('fill', fav ? 'currentColor' : 'none');
  }
}

function toggleFavorite(loc, { fromDropdown = false } = {}) {
  if (!loc) return;
  const key = locationKey(loc);
  const existingIdx = state.favorites.findIndex((f) => locationKey(f) === key);
  state.limitNotice = '';

  if (existingIdx >= 0) {
    state.favorites.splice(existingIdx, 1);
    saveFavorites(state.favorites);
    updateSearchFavBtn();
    showFavToast(t(state.lang, 'favRemoved', loc.name));
    if (fromDropdown) renderCurrentSearchDropdown();
    return;
  }

  if (state.favorites.length >= MAX_FAVORITES) {
    const msg = t(state.lang, 'favLimitReached');
    state.limitNotice = msg;
    showFavToast(msg);
    if (fromDropdown) renderCurrentSearchDropdown();
    return;
  }

  state.favorites.push({
    name: loc.name,
    latitude: loc.latitude,
    longitude: loc.longitude,
    admin1: loc.admin1 || '',
    country: loc.country || '',
  });
  saveFavorites(state.favorites);
  updateSearchFavBtn();
  showFavToast(t(state.lang, 'favAdded', loc.name));
  if (fromDropdown) renderCurrentSearchDropdown();
}

function removeFavorite(loc) {
  if (!loc) return;
  const key = locationKey(loc);
  const next = state.favorites.filter((f) => locationKey(f) !== key);
  if (next.length === state.favorites.length) return;
  state.favorites = next;
  state.limitNotice = '';
  saveFavorites(state.favorites);
  updateSearchFavBtn();
  showFavToast(t(state.lang, 'favRemoved', loc.name));
  renderCurrentSearchDropdown();
}

function updateModelBadge() {
  const meta = getSelectedModelMeta();
  dom.activeModelLabel.textContent = meta.shortLabel;
  dom.sourceModelInfo.textContent = `${t(state.lang, 'dataPrefix')}: Open-Meteo · ${t(state.lang, 'modelPrefix')}: ${meta.label}`;
}

function updateMapStyleText() {
  const style = getMapStyleMeta(state.mapStyleId);
  if (dom.mapStyleLabel) {
    dom.mapStyleLabel.textContent = getMapStyleLabel(state.lang, style.id, style.label);
  }
  if (dom.sourceMapInfo) {
    dom.sourceMapInfo.textContent = `${t(state.lang, 'mapPrefix')}: ${style.attributionSuffix}`;
  }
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
    state.hourInDay,
    state.lang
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
  const range = getTimelineRange(state.dayIndex, state.gridData?.times?.length || 96);
  const startStr = String(range.startHour);
  const endStr = String(range.endHour);
  if (dom.hourSlider.min !== startStr || dom.hourSlider.max !== endStr) {
    dom.hourSlider.min = startStr;
    dom.hourSlider.max = endStr;
    updateSliderTicks(range.startHour, range.endHour);
  }
  const clampedHour = Math.min(
    range.endHour,
    Math.max(range.startHour, Math.floor(state.hourInDay))
  );
  dom.hourSlider.value = String(clampedHour);
  dom.speedToggle.textContent = PLAY_SPEEDS[state.speedIndex].label;

  dom.iconPlay.classList.toggle('hidden', state.isPlaying);
  dom.iconPause.classList.toggle('hidden', !state.isPlaying);
  dom.playPauseBtn.setAttribute(
    'aria-label',
    state.isPlaying ? t(state.lang, 'pauseAria') : t(state.lang, 'playAria')
  );
  setActiveHourlyStripHour(dom.hourlyWeatherStrip, clampedHour);
  const activeDayForSun = Math.min(3, Math.floor(globalHour / 24));
  const hourInActiveDay = globalHour % 24;
  updateSunArcDisplay(
    dom.sunArc,
    state.gridData?.daily,
    activeDayForSun,
    hourInActiveDay,
    state.lang
  );
}

function syncOpenPopoverMaxHeight() {
  const panels = [dom.layersMenu, dom.modelMenu, dom.mapStyleMenu];
  const dockTop = dom.timelineDock
    ? dom.timelineDock.getBoundingClientRect().top
    : window.innerHeight;
  for (const panel of panels) {
    if (!panel || panel.classList.contains('hidden')) continue;
    const panelTop = panel.getBoundingClientRect().top;
    const maxHeight = Math.max(140, Math.floor(dockTop - panelTop - 10));
    panel.style.maxHeight = `${maxHeight}px`;
  }
}

function syncTimelineDockOffset() {
  if (!dom.timelineDock) return;
  const rect = dom.timelineDock.getBoundingClientRect();
  if (rect.height <= 0) return;
  const offset = Math.ceil(window.innerHeight - rect.top);
  document.documentElement.style.setProperty(
    '--timeline-dock-offset',
    `${offset}px`
  );
  syncOpenPopoverMaxHeight();
}

function getTimelineRange(dayIndex, maxTotalHours = 96) {
  const safeMaxTotal = Math.max(24, maxTotalHours);
  if (dayIndex === 0) {
    const startHour = Math.min(23, Math.max(0, new Date().getHours()));
    const desiredEnd = Math.max(23, startHour + 11);
    const endHour = Math.min(Math.max(startHour, safeMaxTotal - 1), desiredEnd);
    return { startHour, endHour };
  }
  const startHour = 6;
  const remainingInDay = safeMaxTotal - dayIndex * 24 - 1;
  const endHour = Math.min(23, Math.max(startHour, remainingInDay));
  return { startHour, endHour };
}

function getTimelineStartHour(dayIndex) {
  return getTimelineRange(dayIndex, state.gridData?.times?.length || 96).startHour;
}

function updateSliderTicks(startHour, endHour = 23) {
  if (!dom.sliderTicks) return;
  const span = Math.max(0, endHour - startHour);
  const rawValues =
    span <= 1
      ? [startHour, endHour]
      : span <= 4
      ? Array.from({ length: span + 1 }, (_, i) => startHour + i)
      : [0, 0.25, 0.5, 0.75, 1].map((frac) => Math.round(startHour + span * frac));
  const unique = [...new Set(rawValues)];
  dom.sliderTicks.textContent = '';
  for (const hr of unique) {
    const spanEl = document.createElement('span');
    spanEl.textContent = `${String(hr % 24).padStart(2, '0')}:00`;
    dom.sliderTicks.appendChild(spanEl);
  }
}

function updateCenterHourlyUI() {
  const center = map.getCenter();
  const { startHour, endHour } = getTimelineRange(
    state.dayIndex,
    state.gridData?.times?.length || 96
  );
  if (state.hourInDay < startHour) {
    state.hourInDay = startHour;
  } else if (state.hourInDay > endHour) {
    state.hourInDay = endHour;
  }
  dom.hourSlider.min = String(startHour);
  dom.hourSlider.max = String(endHour);
  updateSliderTicks(startHour, endHour);

  const items = computeCenterHourlyStrip(
    state.gridData,
    center.lat,
    center.lng,
    state.dayIndex,
    startHour,
    endHour
  );
  renderHourlyWeatherStrip(
    dom.hourlyWeatherStrip,
    items,
    Math.floor(state.hourInDay),
    handleSelectHour,
    state.lang
  );
  syncTimelineDockOffset();
}

let currentDailyAlerts = { level: 'none', alerts: [] };

function updateWeatherAlertsUI(dayLabels) {
  if (!dom.weatherAlertBtn) return;
  const labels = dayLabels || getDayLabels(state.gridData?.times, state.lang);
  const result = computeDailyWeatherAlerts(
    state.gridData,
    map.getBounds(),
    state.dayIndex
  );
  currentDailyAlerts = result;

  if (result.level === 'none' || result.alerts.length === 0) {
    dom.weatherAlertBtn.classList.add('hidden');
    dom.weatherAlertBtn.classList.remove('is-moderate', 'is-high');
    dom.weatherAlertModal?.classList.add('hidden');
    return;
  }

  dom.weatherAlertBtn.classList.remove('hidden', 'is-moderate', 'is-high');
  dom.weatherAlertBtn.classList.add(`is-${result.level}`);
  dom.weatherAlertBtn.title = t(state.lang, 'alertBtnTitle');
  dom.weatherAlertBtn.setAttribute('aria-label', t(state.lang, 'alertBtnAria'));

  if (dom.weatherAlertModalIcon) {
    dom.weatherAlertModalIcon.classList.toggle('is-high', result.level === 'high');
  }
  if (dom.weatherAlertTitle) {
    dom.weatherAlertTitle.textContent = t(state.lang, 'alertModalTitle');
  }
  if (dom.weatherAlertSubtitle) {
    const locName = state.selectedLocation?.name || '';
    const dayStr = labels[state.dayIndex] || '';
    dom.weatherAlertSubtitle.textContent = [locName, dayStr].filter(Boolean).join(' · ');
  }
  if (dom.weatherAlertClose) {
    dom.weatherAlertClose.title = t(state.lang, 'close');
    dom.weatherAlertClose.setAttribute('aria-label', t(state.lang, 'close'));
  }
  if (dom.weatherAlertDisclaimer) {
    dom.weatherAlertDisclaimer.textContent = t(state.lang, 'alertDisclaimer');
  }
  renderWeatherAlertsModal(dom.weatherAlertBody, result, state.lang);
}

let summaryPlaceAbortController = null;
const summaryPlaceCache = new Map();

function approxDistanceKm(lat1, lon1, lat2, lon2) {
  const cosLat = Math.cos((((lat1 + lat2) * 0.5) * Math.PI) / 180);
  const dLatKm = (lat2 - lat1) * 111.32;
  const dLonKm = (lon2 - lon1) * 111.32 * cosLat;
  return Math.hypot(dLatKm, dLonKm);
}

function formatCenterCoords(lat, lng) {
  const latDir = lat >= 0 ? 'N' : 'S';
  const lngDir = lng >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(2)}°${latDir}, ${Math.abs(lng).toFixed(2)}°${lngDir}`;
}

function updateForecastSummarySubtitle(center, resolvePlace = false) {
  if (!dom.forecastSummarySubtitle) return;
  const sel = state.selectedLocation;
  const hasNamedSelection =
    sel &&
    typeof sel.latitude === 'number' &&
    typeof sel.longitude === 'number' &&
    sel.country !== 'GPS' &&
    Boolean(sel.name);

  if (
    hasNamedSelection &&
    approxDistanceKm(center.lat, center.lng, sel.latitude, sel.longitude) <= 5
  ) {
    if (summaryPlaceAbortController) {
      summaryPlaceAbortController.abort();
      summaryPlaceAbortController = null;
    }
    dom.forecastSummarySubtitle.textContent = sel.name;
    return;
  }

  const cacheKey = `${center.lat.toFixed(2)},${center.lng.toFixed(2)}`;
  const cached = summaryPlaceCache.get(cacheKey);
  if (cached) {
    dom.forecastSummarySubtitle.textContent = cached;
    return;
  }

  dom.forecastSummarySubtitle.textContent = formatCenterCoords(center.lat, center.lng);

  if (!resolvePlace) return;
  if (summaryPlaceAbortController) {
    summaryPlaceAbortController.abort();
  }
  const controller = new AbortController();
  summaryPlaceAbortController = controller;
  const reqLat = center.lat;
  const reqLng = center.lng;

  reverseGeocodeNearby(reqLat, reqLng, controller.signal).then((names) => {
    if (summaryPlaceAbortController !== controller || !dom.forecastSummarySubtitle) {
      return;
    }
    summaryPlaceAbortController = null;
    if (names.length > 0) {
      const label = names[0];
      if (summaryPlaceCache.size > 40) summaryPlaceCache.clear();
      summaryPlaceCache.set(cacheKey, label);
      dom.forecastSummarySubtitle.textContent = label;
    }
  });
}

function updateForecastSummaryUI(dayLabels, options = {}) {
  if (!dom.forecastSummaryBtn) return;
  const labels = dayLabels || getDayLabels(state.gridData?.times, state.lang);
  const center = map.getCenter();
  const isModalOpen = Boolean(
    dom.forecastSummaryModal && !dom.forecastSummaryModal.classList.contains('hidden')
  );

  dom.forecastSummaryBtn.title = t(state.lang, 'summaryBtnTitle');
  dom.forecastSummaryBtn.setAttribute('aria-label', t(state.lang, 'summaryBtnAria'));

  if (dom.forecastSummaryTitle) {
    dom.forecastSummaryTitle.textContent = t(state.lang, 'summaryModalTitle');
  }
  updateForecastSummarySubtitle(center, Boolean(options.resolvePlace || isModalOpen));
  if (dom.forecastSummaryClose) {
    dom.forecastSummaryClose.title = t(state.lang, 'close');
    dom.forecastSummaryClose.setAttribute('aria-label', t(state.lang, 'close'));
  }
  if (dom.forecastSummaryFooter) {
    dom.forecastSummaryFooter.textContent = t(state.lang, 'summaryFooter');
  }

  const outlook = computeFourDayOutlook(state.gridData, map.getBounds(), center);
  renderForecastSummaryModal(
    dom.forecastSummaryHighlight,
    dom.forecastSummaryList,
    outlook,
    labels,
    state.lang
  );
}

function closeForecastSummaryModal() {
  if (summaryPlaceAbortController) {
    summaryPlaceAbortController.abort();
    summaryPlaceAbortController = null;
  }
  dom.forecastSummaryModal?.classList.add('hidden');
}

function updateAreaMinMaxUI() {
  const labels = getDayLabels(state.gridData?.times, state.lang);
  const minMax = computeVisibleAreaMinMax(
    state.gridData,
    map.getBounds(),
    state.dayIndex
  );
  updateAreaMinMaxDisplay(
    dom.areaMinMaxLabel,
    dom.areaMinMaxValues,
    minMax,
    labels[state.dayIndex],
    state.lang
  );
  updateWeatherAlertsUI(labels);
  updateForecastSummaryUI(labels);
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
      sample,
      state.lang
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
        handleSelectModel,
        state.lang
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
      handleSelectDay,
      state.lang
    );
    updateModelBadge();
    updateAreaMinMaxUI();
    updateCenterHourlyUI();
    refreshInterpolatedFrame();
  } catch (err) {
    if (err.name === 'AbortError') return;
    showError(err.message || t(state.lang, 'loadError'));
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
  state.hourInDay = newDayIdx === 0 ? new Date().getHours() : 7;

  const modelSwitched = ensureCompatibleModelForDay();
  renderDayTabs(
    dom.dayTabs,
    state.gridData?.times,
    state.dayIndex,
    handleSelectDay,
    state.lang
  );
  renderModelOptions(
    dom.modelOptions,
    state.availableModels,
    state.activeModelId,
    state.dayIndex,
    handleSelectModel,
    state.lang
  );

  if (modelSwitched) {
    syncTimelineUI();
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
    handleSelectModel,
    state.lang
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
    handleToggleLayer,
    state.lang
  );
  renderLegends(
    dom.layerLegend,
    dom.floatingLegend,
    state.activeLayers,
    state.thermalPaletteId,
    state.lang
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
    handleToggleLayer,
    state.lang
  );
  renderPaletteSelector(
    dom.paletteSelector,
    state.thermalPaletteId,
    handleSelectPalette,
    state.lang
  );
  renderLegends(
    dom.layerLegend,
    dom.floatingLegend,
    state.activeLayers,
    state.thermalPaletteId,
    state.lang
  );
}

let mapLibreLoadPromise = null;
let mapStyleRequestSeq = 0;

function loadExternalStylesheet(href) {
  return new Promise((resolve, reject) => {
    if (document.querySelector(`link[href="${href}"]`)) {
      resolve();
      return;
    }
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = href;
    link.crossOrigin = 'anonymous';
    link.onload = () => resolve();
    link.onerror = () => reject(new Error(`Failed to load CSS: ${href}`));
    document.head.appendChild(link);
  });
}

function loadExternalScript(src) {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${src}"]`);
    if (existing) {
      if (existing.dataset.loaded === 'true') {
        resolve();
        return;
      }
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error(`Failed to load JS: ${src}`)), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = src;
    script.crossOrigin = 'anonymous';
    script.async = true;
    script.onload = () => {
      script.dataset.loaded = 'true';
      resolve();
    };
    script.onerror = () => reject(new Error(`Failed to load JS: ${src}`));
    document.head.appendChild(script);
  });
}

function ensureMapLibreLoaded() {
  if (window.maplibregl && typeof L.maplibreGL === 'function') {
    return Promise.resolve();
  }
  if (mapLibreLoadPromise) return mapLibreLoadPromise;

  mapLibreLoadPromise = Promise.all([
    loadExternalStylesheet('https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css'),
    loadExternalScript('https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js'),
  ])
    .then(() =>
      loadExternalScript(
        'https://unpkg.com/@maplibre/maplibre-gl-leaflet@0.0.22/leaflet-maplibre-gl.js'
      )
    )
    .catch((err) => {
      mapLibreLoadPromise = null;
      throw err;
    });

  return mapLibreLoadPromise;
}

function applyMapStyle(styleId) {
  const reqId = ++mapStyleRequestSeq;
  const style = getMapStyleMeta(styleId);
  state.mapStyleId = style.id;
  document.body.dataset.mapStyle = style.id;
  document.body.classList.toggle('map-light', style.isLight);
  updateMapStyleText();

  renderMapStyleOptions(
    dom.mapStyleOptions,
    state.mapStyleId,
    handleSelectMapStyle,
    state.lang
  );
  localStorage.setItem('weather_m4dj_map_style_v4', style.id);

  if (style.type === 'vector') {
    ensureMapLibreLoaded()
      .then(() => {
        if (reqId !== mapStyleRequestSeq) return;
        if (activeTileLayer) {
          map.removeLayer(activeTileLayer);
          activeTileLayer = null;
        }
        const glLayer = L.maplibreGL({
          style: style.styleUrl,
          pane: 'tilePane',
          interactive: false,
          attributionControl: false,
          maxZoom: 19,
        });
        activeTileLayer = glLayer.addTo(map);
        layersController.render();
      })
      .catch(() => {
        if (reqId !== mapStyleRequestSeq) return;
        applyMapStyle('vivid');
      });
    return;
  }

  if (activeTileLayer) {
    map.removeLayer(activeTileLayer);
    activeTileLayer = null;
  }
  if (style.overlayUrl) {
    const baseLayer = L.tileLayer(style.url, { ...style.options, zIndex: 1 });
    const refLayer = L.tileLayer(style.overlayUrl, { ...style.options, zIndex: 2 });
    activeTileLayer = L.layerGroup([baseLayer, refLayer]).addTo(map);
  } else {
    activeTileLayer = L.tileLayer(style.url, style.options).addTo(map);
    activeTileLayer.bringToBack();
  }

  layersController.render();
}

function applyLanguage(lang) {
  const nextLang = normalizeLang(lang);
  state.lang = nextLang;
  localStorage.setItem(LANG_STORAGE_KEY, nextLang);
  document.documentElement.lang = nextLang;

  if (dom.langLabel) dom.langLabel.textContent = t(nextLang, 'langBadge');
  if (dom.langToggle) {
    dom.langToggle.title = t(nextLang, 'langToggleTitle');
    dom.langToggle.setAttribute('aria-label', t(nextLang, 'langToggleTitle'));
  }

  dom.mapEl?.setAttribute('aria-label', t(nextLang, 'mapAriaLabel'));
  dom.controlCluster?.setAttribute('aria-label', t(nextLang, 'controlsAriaLabel'));

  dom.modelToggle.title = t(nextLang, 'modelTitle');
  dom.modelMenu.setAttribute('aria-label', t(nextLang, 'modelMenuTitle'));
  if (dom.modelMenuTitle) dom.modelMenuTitle.textContent = t(nextLang, 'modelMenuTitle');
  if (dom.modelRegionNote) dom.modelRegionNote.textContent = t(nextLang, 'modelRegionNote');

  dom.layersToggle.title = t(nextLang, 'layersTitle');
  if (dom.layersBtnLabel) dom.layersBtnLabel.textContent = t(nextLang, 'layersLabel');
  dom.layersMenu.setAttribute('aria-label', t(nextLang, 'layersMenuTitle'));
  if (dom.layersMenuTitle) dom.layersMenuTitle.textContent = t(nextLang, 'layersMenuTitle');
  if (dom.layersMenuSubtitle) dom.layersMenuSubtitle.textContent = t(nextLang, 'layersSubtitle');
  if (dom.layersCloseBtn) {
    dom.layersCloseBtn.setAttribute('aria-label', t(nextLang, 'close'));
    dom.layersCloseBtn.title = t(nextLang, 'close');
  }

  dom.mapStyleToggle.title = t(nextLang, 'mapStyleTitle');
  dom.mapStyleMenu.setAttribute('aria-label', t(nextLang, 'mapStyleMenuTitle'));
  if (dom.mapStyleMenuTitle) dom.mapStyleMenuTitle.textContent = t(nextLang, 'mapStyleMenuTitle');
  if (dom.mapStyleMenuSubtitle) dom.mapStyleMenuSubtitle.textContent = t(nextLang, 'mapStyleSubtitle');

  if (dom.pwaInstallBtn) {
    dom.pwaInstallBtn.title = t(nextLang, 'installTitle');
    dom.pwaInstallBtn.setAttribute('aria-label', t(nextLang, 'installAria'));
  }
  if (dom.iosInstallTitle) dom.iosInstallTitle.textContent = t(nextLang, 'installModalTitle');
  if (dom.iosInstallClose) dom.iosInstallClose.textContent = t(nextLang, 'close');

  dom.searchInput.placeholder = t(nextLang, 'searchPlaceholder');
  dom.searchInput.setAttribute('aria-label', t(nextLang, 'searchAria'));
  dom.searchClear.title = t(nextLang, 'clearSearch');
  dom.searchClear.setAttribute('aria-label', t(nextLang, 'clearSearch'));

  if (dom.areaFeelsLabel) dom.areaFeelsLabel.textContent = t(nextLang, 'feelsLike');
  if (dom.areaFeels) dom.areaFeels.title = t(nextLang, 'feelsLikeTitle');
  if (dom.loadingText) dom.loadingText.textContent = t(nextLang, 'updatingGrid');

  dom.gpsLocate.title = t(nextLang, 'gpsTitle');
  dom.gpsLocate.setAttribute('aria-label', t(nextLang, 'gpsAria'));
  dom.zoomIn.title = t(nextLang, 'zoomInTitle');
  dom.zoomIn.setAttribute('aria-label', t(nextLang, 'zoomInTitle'));
  dom.zoomOut.title = t(nextLang, 'zoomOutTitle');
  dom.zoomOut.setAttribute('aria-label', t(nextLang, 'zoomOutTitle'));

  dom.playPauseBtn.title = t(nextLang, 'playPauseTitle');
  dom.speedToggle.title = t(nextLang, 'speedTitle');
  dom.speedToggle.setAttribute('aria-label', t(nextLang, 'speedAria'));
  dom.hourSlider.setAttribute('aria-label', t(nextLang, 'hourSliderAria'));
  dom.hourlyWeatherStrip?.setAttribute('aria-label', t(nextLang, 'hourlyStripAria'));
  dom.dayTabs?.setAttribute('aria-label', t(nextLang, 'dayTabsAria'));
  dom.errorRetry.textContent = t(nextLang, 'retry');
  dom.inspectClose.setAttribute('aria-label', t(nextLang, 'closeInspectAria'));
  applyTimelineExpanded(state.timelineExpanded);

  updateMapStyleText();
  updateModelBadge();
  updateSearchFavBtn();
  renderDayTabs(
    dom.dayTabs,
    state.gridData?.times,
    state.dayIndex,
    handleSelectDay,
    nextLang
  );
  renderLayersMenu(
    dom.layersList,
    state.activeLayers,
    state.thermalPaletteId,
    handleToggleLayer,
    nextLang
  );
  renderPaletteSelector(
    dom.paletteSelector,
    state.thermalPaletteId,
    handleSelectPalette,
    nextLang
  );
  renderLegends(
    dom.layerLegend,
    dom.floatingLegend,
    state.activeLayers,
    state.thermalPaletteId,
    nextLang
  );
  renderModelOptions(
    dom.modelOptions,
    state.availableModels,
    state.activeModelId,
    state.dayIndex,
    handleSelectModel,
    nextLang
  );
  renderMapStyleOptions(
    dom.mapStyleOptions,
    state.mapStyleId,
    handleSelectMapStyle,
    nextLang
  );
  updateAreaMinMaxUI();
  updateCenterHourlyUI();
  syncTimelineUI();

  if (state.inspectedPoint && state.currentSnapshot) {
    const sample = sampleSnapshotAt(
      state.currentSnapshot,
      state.inspectedPoint.lat,
      state.inspectedPoint.lon
    );
    renderPointInspection(
      dom.inspectCoords,
      dom.inspectValues,
      state.inspectedPoint.lat,
      state.inspectedPoint.lon,
      sample,
      nextLang
    );
  }

  if (!dom.searchResults.classList.contains('hidden')) {
    renderCurrentSearchDropdown();
  }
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

  const activeRange = getTimelineRange(
    state.dayIndex,
    state.gridData?.times?.length || 96
  );
  if (state.hourInDay >= activeRange.endHour + 1) {
    const activeModel = getSelectedModelMeta();
    const maxSupportedDay = [3, 2, 1, 0].find(
      (d) => activeModel.supportedDays?.[d] !== false
    ) ?? 3;
    const prevDay = state.dayIndex;
    const nextDay = prevDay + 1 > maxSupportedDay ? 0 : prevDay + 1;
    const nextStart =
      prevDay === 0 && activeRange.endHour > 23 && nextDay === 1
        ? Math.min(23, Math.max(getTimelineStartHour(1), activeRange.endHour + 1 - 24))
        : getTimelineStartHour(nextDay);
    state.hourInDay = nextStart;
    if (nextDay !== prevDay) {
      state.dayIndex = nextDay;
      renderDayTabs(
        dom.dayTabs,
        state.gridData?.times,
        state.dayIndex,
        handleSelectDay,
        state.lang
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
    syncOpenPopoverMaxHeight();
  }
});

dom.layersToggle.addEventListener('click', (e) => {
  e.stopPropagation();
  const willOpen = dom.layersMenu.classList.contains('hidden');
  closePopovers();
  if (willOpen) {
    dom.layersMenu.classList.remove('hidden');
    dom.layersToggle.setAttribute('aria-expanded', 'true');
    syncOpenPopoverMaxHeight();
  }
});

dom.mapStyleToggle?.addEventListener('click', (e) => {
  e.stopPropagation();
  const willOpen = dom.mapStyleMenu.classList.contains('hidden');
  closePopovers();
  if (willOpen) {
    dom.mapStyleMenu.classList.remove('hidden');
    dom.mapStyleToggle.setAttribute('aria-expanded', 'true');
    syncOpenPopoverMaxHeight();
  }
});

dom.langToggle?.addEventListener('click', (e) => {
  e.stopPropagation();
  closePopovers();
  applyLanguage(state.lang === 'sl' ? 'en' : 'sl');
});

dom.layersMenu.addEventListener('click', (e) => {
  e.stopPropagation();
});

dom.layersCloseBtn?.addEventListener('click', (e) => {
  e.stopPropagation();
  closePopovers();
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

dom.forecastSummaryBtn?.addEventListener('click', (e) => {
  e.stopPropagation();
  closePopovers();
  dom.weatherAlertModal?.classList.add('hidden');
  updateForecastSummaryUI(null, { resolvePlace: true });
  dom.forecastSummaryModal?.classList.remove('hidden');
});

dom.forecastSummaryClose?.addEventListener('click', () => {
  closeForecastSummaryModal();
});

dom.forecastSummaryModal?.addEventListener('click', (e) => {
  if (e.target === dom.forecastSummaryModal) {
    closeForecastSummaryModal();
  }
});

dom.weatherAlertBtn?.addEventListener('click', (e) => {
  e.stopPropagation();
  if (currentDailyAlerts.level === 'none') return;
  closePopovers();
  closeForecastSummaryModal();
  dom.weatherAlertModal?.classList.remove('hidden');
});

dom.weatherAlertClose?.addEventListener('click', () => {
  dom.weatherAlertModal?.classList.add('hidden');
});

dom.weatherAlertModal?.addEventListener('click', (e) => {
  if (e.target === dom.weatherAlertModal) {
    dom.weatherAlertModal.classList.add('hidden');
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    closePopovers();
    dom.weatherAlertModal?.classList.add('hidden');
    closeForecastSummaryModal();
  }
});

// GPS Current Location Button
let gpsMarker = null;

function dismissGpsHintPulse() {
  dom.gpsLocate?.classList.remove('gps-hint-pulse');
}

function handleLocateUser() {
  dismissGpsHintPulse();
  if (!('geolocation' in navigator)) {
    showError(t(state.lang, 'geoUnsupported'));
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
      state.selectedLocation = {
        name: `${latitude.toFixed(3)}, ${longitude.toFixed(3)}`,
        latitude,
        longitude,
        admin1: '',
        country: 'GPS',
      };
      updateSearchFavBtn();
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
        showError(t(state.lang, 'geoDenied'));
      } else {
        showError(t(state.lang, 'geoError'));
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

function applyTimelineExpanded(expanded) {
  state.timelineExpanded = Boolean(expanded);
  dom.timelineDock?.classList.toggle('is-expanded', state.timelineExpanded);
  document.body.classList.toggle('timeline-expanded', state.timelineExpanded);
  dom.iconExpand?.classList.toggle('hidden', state.timelineExpanded);
  dom.iconMinimize?.classList.toggle('hidden', !state.timelineExpanded);
  if (dom.timelineExpandBtn) {
    const label = t(
      state.lang,
      state.timelineExpanded ? 'minimizeTimeline' : 'expandTimeline'
    );
    dom.timelineExpandBtn.title = label;
    dom.timelineExpandBtn.setAttribute('aria-label', label);
    dom.timelineExpandBtn.setAttribute(
      'aria-pressed',
      state.timelineExpanded ? 'true' : 'false'
    );
  }
  syncTimelineDockOffset();
  requestAnimationFrame(syncTimelineDockOffset);
}

if (dom.timelineDock && typeof ResizeObserver !== 'undefined') {
  const dockObserver = new ResizeObserver(syncTimelineDockOffset);
  dockObserver.observe(dom.timelineDock);
}
let orientationFixTimers = [];

function handleViewportResize() {
  syncTimelineDockOffset();
  orientationFixTimers.forEach((id) => clearTimeout(id));
  orientationFixTimers = [80, 280].map((delay) =>
    setTimeout(() => {
      map.invalidateSize({ animate: false, pan: false });
      layersController.render();
      syncTimelineDockOffset();
      loadWeatherForViewport(false);
    }, delay)
  );
}

window.addEventListener('resize', handleViewportResize);
window.addEventListener('orientationchange', handleViewportResize);
window.visualViewport?.addEventListener('resize', syncTimelineDockOffset);

// Softly request portrait lock when supported (e.g., installed standalone PWA)
try {
  window.screen?.orientation?.lock?.('portrait')?.catch?.(() => {});
} catch {
  // Ignore on browsers that disallow orientation lock outside fullscreen/PWA
}

dom.speedToggle.addEventListener('click', () => {
  state.speedIndex = (state.speedIndex + 1) % PLAY_SPEEDS.length;
  syncTimelineUI();
});

dom.timelineExpandBtn?.addEventListener('click', () => {
  const next = !state.timelineExpanded;
  localStorage.setItem(TIMELINE_EXPANDED_KEY, String(next));
  applyTimelineExpanded(next);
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

let inspectMarker = null;
let inspectPlaceAbortController = null;

const INSPECT_TARGET_HTML =
  '<div class="inspect-target-pin">' +
  '<svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">' +
  '<circle cx="14" cy="14" r="8" stroke="#0f172a" stroke-width="3.6" opacity="0.55" />' +
  '<circle cx="14" cy="14" r="8" />' +
  '<line x1="14" y1="2" x2="14" y2="7" />' +
  '<line x1="14" y1="21" x2="14" y2="26" />' +
  '<line x1="2" y1="14" x2="7" y2="14" />' +
  '<line x1="21" y1="14" x2="26" y2="14" />' +
  '<circle cx="14" cy="14" r="2.4" fill="#ffffff" stroke="#0284c7" stroke-width="1.3" />' +
  '</svg>' +
  '</div>';

function showInspectTargetMarker(lat, lng) {
  if (inspectMarker) {
    map.removeLayer(inspectMarker);
    inspectMarker = null;
  }
  const icon = L.divIcon({
    className: 'inspect-target-icon',
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    html: INSPECT_TARGET_HTML,
  });
  inspectMarker = L.marker([lat, lng], {
    icon,
    interactive: false,
    keyboard: false,
    zIndexOffset: 600,
  }).addTo(map);
}

function clearInspectTargetMarker() {
  if (inspectMarker) {
    map.removeLayer(inspectMarker);
    inspectMarker = null;
  }
}

// Map click inspection
map.on('click', (e) => {
  if (!state.currentSnapshot) return;
  const { lat, lng } = e.latlng;
  state.inspectedPoint = { lat, lon: lng };
  showInspectTargetMarker(lat, lng);

  const sample = sampleSnapshotAt(state.currentSnapshot, lat, lng);
  renderPointInspection(
    dom.inspectCoords,
    dom.inspectValues,
    lat,
    lng,
    sample,
    state.lang
  );

  if (inspectPlaceAbortController) {
    inspectPlaceAbortController.abort();
  }
  inspectPlaceAbortController = new AbortController();
  if (dom.inspectPlaces) {
    dom.inspectPlaces.textContent = '';
    dom.inspectPlaces.classList.add('hidden');
  }

  dom.pointInspect.classList.remove('hidden');

  const requestLat = lat;
  const requestLng = lng;
  reverseGeocodeNearby(lat, lng, inspectPlaceAbortController.signal).then(
    (names) => {
      if (
        !state.inspectedPoint ||
        state.inspectedPoint.lat !== requestLat ||
        state.inspectedPoint.lon !== requestLng ||
        !dom.inspectPlaces
      ) {
        return;
      }
      if (names.length > 0) {
        dom.inspectPlaces.textContent = names.join(', ');
        dom.inspectPlaces.classList.remove('hidden');
      } else {
        dom.inspectPlaces.textContent = '';
        dom.inspectPlaces.classList.add('hidden');
      }
    }
  );
});

function closePointInspection() {
  if (inspectPlaceAbortController) {
    inspectPlaceAbortController.abort();
    inspectPlaceAbortController = null;
  }
  state.inspectedPoint = null;
  clearInspectTargetMarker();
  if (dom.inspectPlaces) {
    dom.inspectPlaces.textContent = '';
    dom.inspectPlaces.classList.add('hidden');
  }
  dom.pointInspect.classList.add('hidden');
}

dom.inspectClose.addEventListener('click', closePointInspection);

map.on('dragstart', () => {
  if (state.inspectedPoint) {
    closePointInspection();
  }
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

// Geocoding Search & Favorites Dropdown
function hideSearchDropdown() {
  dom.searchResults.classList.add('hidden');
  dom.searchInput.setAttribute('aria-expanded', 'false');
  state.searchActiveIndex = -1;
  state.limitNotice = '';
}

function renderCurrentSearchDropdown() {
  renderSearchResults(dom.searchResults, {
    results: state.searchResults,
    activeIndex: state.searchActiveIndex,
    favorites: state.favorites,
    isFavoriteFn: isFavorite,
    isFavoritesView: state.isFavoritesView,
    maxFavorites: MAX_FAVORITES,
    lang: state.lang,
    limitNotice: state.limitNotice,
    onSelect: selectSearchLocation,
    onToggleFavorite: (loc) => toggleFavorite(loc, { fromDropdown: true }),
    onRemoveFavorite: removeFavorite,
  });
  dom.searchInput.setAttribute('aria-expanded', 'true');
}

function showFavoritesDropdown() {
  state.isFavoritesView = true;
  state.limitNotice = '';
  state.searchActiveIndex = state.favorites.length > 0 ? 0 : -1;
  renderCurrentSearchDropdown();
}

function selectSearchLocation(loc) {
  dismissGpsHintPulse();
  state.selectedLocation = {
    name: loc.name,
    latitude: loc.latitude,
    longitude: loc.longitude,
    admin1: loc.admin1 || '',
    country: loc.country || '',
  };
  dom.searchInput.value = loc.name;
  dom.searchClear.classList.remove('hidden');
  updateSearchFavBtn();
  hideSearchDropdown();

  forceNextViewportLoad = true;
  const targetBounds = boundsForRadiusKm(loc.latitude, loc.longitude, 15);
  map.fitBounds(targetBounds, { animate: true, duration: 0.45 });
}

async function performSearch(query) {
  if (searchAbortController) searchAbortController.abort();
  searchAbortController = new AbortController();

  try {
    const results = await searchLocations(
      query,
      searchAbortController.signal,
      state.lang
    );
    state.isFavoritesView = false;
    state.limitNotice = '';
    state.searchResults = results;
    state.searchActiveIndex = results.length > 0 ? 0 : -1;
    renderCurrentSearchDropdown();
  } catch (err) {
    if (err.name === 'AbortError') return;
    state.isFavoritesView = false;
    state.searchResults = [];
    state.searchActiveIndex = -1;
    renderCurrentSearchDropdown();
  }
}

dom.searchFavBtn?.addEventListener('click', (e) => {
  e.stopPropagation();
  toggleFavorite(state.selectedLocation, {
    fromDropdown: !dom.searchResults.classList.contains('hidden'),
  });
});

dom.searchInput.addEventListener('focus', () => {
  const val = dom.searchInput.value.trim();
  if (val.length < 2) {
    showFavoritesDropdown();
  } else if (state.searchResults.length > 0) {
    state.isFavoritesView = false;
    renderCurrentSearchDropdown();
  }
});

dom.searchInput.addEventListener('input', (e) => {
  const val = e.target.value;
  dom.searchClear.classList.toggle('hidden', val.length === 0);

  clearTimeout(searchDebounceTimer);
  if (val.trim().length < 2) {
    showFavoritesDropdown();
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

  const activeList = state.isFavoritesView
    ? state.favorites
    : state.searchResults;

  if (e.key === 'ArrowDown' && activeList.length > 0) {
    e.preventDefault();
    state.searchActiveIndex = (state.searchActiveIndex + 1) % activeList.length;
    renderCurrentSearchDropdown();
  } else if (e.key === 'ArrowUp' && activeList.length > 0) {
    e.preventDefault();
    state.searchActiveIndex =
      (state.searchActiveIndex - 1 + activeList.length) % activeList.length;
    renderCurrentSearchDropdown();
  } else if (e.key === 'Enter') {
    e.preventDefault();
    if (activeList.length > 0 && state.searchActiveIndex >= 0) {
      selectSearchLocation(activeList[state.searchActiveIndex]);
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
  state.limitNotice = '';
  showFavoritesDropdown();
  dom.searchInput.focus();
});

// Initial UI Render & Startup Fetch
if (dom.appVersion) dom.appVersion.textContent = APP_VERSION;
applyMapStyle(state.mapStyleId);
layersController.setThermalPalette(state.thermalPaletteId);
applyLanguage(state.lang);

// Start initial data load for Nova Gorica, Slovenia
refreshRegionalModels(map.getCenter());
loadWeatherForViewport(true);

// PWA Service Worker & In-App Install Prompt
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    const hadController = Boolean(navigator.serviceWorker.controller);
    let refreshing = false;

    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || refreshing) return;
      refreshing = true;
      window.location.reload();
    });

    navigator.serviceWorker
      .register('./sw.js', { scope: './', updateViaCache: 'none' })
      .then((reg) => {
        reg.update().catch(() => {});
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') {
            reg.update().catch(() => {});
          }
        });
      })
      .catch(() => {});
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
        ? t(state.lang, 'installGuideIOS')
        : t(state.lang, 'installGuideOther');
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
