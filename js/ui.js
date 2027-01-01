/**
 * UI Controls, Menus, Legends, Search Autocomplete, Favorites, and Timeline Readouts
 */

import {
  DEFAULT_LANG,
  formatHourPartsLocalized,
  getInspectLabel,
  getLayerName,
  getLocalizedDayLabels,
  getMapStyleDesc,
  getMapStyleLabel,
  getModelDescription,
  getPaletteLabel,
  getWeatherConditionLabelLocalized,
  t,
} from './i18n.js';
import {
  LAYER_DEFINITIONS,
  THERMAL_PALETTES,
  getThermalPalette,
  getWeatherIconSvg,
} from './layers.js';

const STAR_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2.6 14.9 8.5 21.4 9.4 16.7 14 17.8 20.5 12 17.4 6.2 20.5 7.3 14 2.6 9.4 9.1 8.5 12 2.6"/></svg>`;
const STAR_FILLED_SVG = `<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2.6 14.9 8.5 21.4 9.4 16.7 14 17.8 20.5 12 17.4 6.2 20.5 7.3 14 2.6 9.4 9.1 8.5 12 2.6"/></svg>`;
const CLOSE_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12"/></svg>`;

export function formatHourParts(dayDateStr, hourFloat, lang = DEFAULT_LANG) {
  return formatHourPartsLocalized(dayDateStr, hourFloat, lang);
}

export function formatHourDisplay(dayDateStr, hourFloat, lang = DEFAULT_LANG) {
  const { dateLabel, timeLabel } = formatHourParts(dayDateStr, hourFloat, lang);
  return dateLabel ? `${dateLabel} · ${timeLabel}` : timeLabel;
}

export function getDayLabels(times, lang = DEFAULT_LANG) {
  return getLocalizedDayLabels(times, lang);
}

export function renderDayTabs(
  container,
  times,
  activeDayIndex,
  onSelectDay,
  lang = DEFAULT_LANG
) {
  const labels = getDayLabels(times, lang);
  container.innerHTML = '';

  labels.forEach((label, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.role = 'tab';
    btn.dataset.dayIndex = String(idx);
    btn.className = `day-tab${idx === activeDayIndex ? ' active' : ''}`;
    btn.setAttribute('aria-selected', idx === activeDayIndex ? 'true' : 'false');
    btn.textContent = label;
    btn.addEventListener('click', () => onSelectDay(idx));
    container.appendChild(btn);
  });

  // Auto-scroll so selecting a day (especially the penultimate day) also keeps the next day visible
  requestAnimationFrame(() => {
    scrollDayTabIntoView(container, activeDayIndex);
  });
}

function scrollDayTabIntoView(container, activeDayIndex) {
  if (!container || container.scrollWidth <= container.clientWidth) return;
  const tabs = container.querySelectorAll('.day-tab');
  const activeTab = tabs[activeDayIndex];
  if (!activeTab) return;

  // Include the next tab (e.g. reveal Day +3 completely when Day +2 is clicked)
  const targetRightTab = tabs[activeDayIndex + 1] || activeTab;
  const viewLeft = container.scrollLeft;
  const viewRight = viewLeft + container.clientWidth;

  const neededRight = targetRightTab.offsetLeft + targetRightTab.offsetWidth + 4;
  const neededLeft = Math.max(0, activeTab.offsetLeft - 4);

  if (neededRight > viewRight) {
    container.scrollTo({
      left: Math.min(neededLeft, neededRight - container.clientWidth),
      behavior: 'smooth',
    });
  } else if (neededLeft < viewLeft) {
    container.scrollTo({ left: neededLeft, behavior: 'smooth' });
  }
}

export function renderHourlyWeatherStrip(
  container,
  hourlyItems,
  activeHour,
  onSelectHour,
  lang = DEFAULT_LANG
) {
  if (!container) return;
  container.innerHTML = '';

  if (!Array.isArray(hourlyItems) || hourlyItems.length === 0) {
    container.classList.remove('has-precip');
    return;
  }

  const hasAnyPrecip = hourlyItems.some(
    (it) => (it.precip ?? 0) >= 0.1 || (it.snow ?? 0) >= 0.1
  );
  container.classList.toggle('has-precip', hasAnyPrecip);

  for (const item of hourlyItems) {
    const isAvailable =
      typeof item.temp === 'number' && Number.isFinite(item.temp);
    const isActive = item.hour === activeHour;
    const isNextDay = Boolean(item.isNextDay);
    const isNextDayStart = isNextDay && (item.displayHour ?? item.hour % 24) === 0;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.role = 'option';
    btn.dataset.hour = String(item.hour);
    btn.className = `hour-chip${isActive ? ' active' : ''}${isAvailable ? '' : ' unavailable'}${isNextDay ? ' is-next-day' : ''}${isNextDayStart ? ' is-next-day-start' : ''}`;
    btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
    btn.disabled = !isAvailable;

    const precipVal = typeof item.precip === 'number' ? item.precip : 0;
    const snowVal = typeof item.snow === 'number' ? item.snow : 0;
    const isSnow = snowVal >= 0.1;
    const hasPrecip = precipVal >= 0.1 || isSnow;

    const condLabel = getWeatherConditionLabelLocalized(item.weatherCode, lang);
    const tempStr = isAvailable ? `${Math.round(item.temp)}°` : '--';
    const dayPrefix = isNextDay ? `${t(lang, 'tomorrow')} · ` : '';

    let tooltip = isAvailable
      ? `${dayPrefix}${item.label}:00 · ${condLabel} · ${item.temp.toFixed(1)}°C`
      : `${dayPrefix}${item.label}:00 · ${t(lang, 'unavailable')}`;
    if (isAvailable && precipVal >= 0.1) {
      tooltip += ` · ${precipVal.toFixed(1)} ${t(lang, 'precipUnitShort')}`;
    }
    if (isAvailable && isSnow) {
      tooltip += ` · ${snowVal.toFixed(1)} ${t(lang, 'snowUnitShort')}`;
    }
    btn.title = tooltip;

    let precipMarkup = '';
    if (hasAnyPrecip) {
      if (isAvailable && hasPrecip) {
        const displayVal =
          precipVal >= 10 ? String(Math.round(precipVal)) : precipVal.toFixed(1);
        const snowLabel = `${snowVal.toFixed(1)}`;
        const textVal = !isSnow || precipVal >= 0.1 ? displayVal : snowLabel;
        const intensity = Math.min(1, Math.max(0.2, (isSnow ? snowVal * 2.5 : precipVal) / 4));
        const barWidthPct = Math.round(intensity * 100);
        precipMarkup = `
          <span class="hour-chip-precip${isSnow ? ' is-snow' : ''}" aria-hidden="true">
            <span class="hour-chip-precip-bar" style="width:${barWidthPct}%"></span>
            <span class="hour-chip-precip-val">${textVal}</span>
          </span>`;
      } else {
        precipMarkup = `<span class="hour-chip-precip empty" aria-hidden="true"></span>`;
      }
    }

    const isSnowIconCode =
      (item.weatherCode >= 71 && item.weatherCode <= 77) ||
      item.weatherCode === 85 ||
      item.weatherCode === 86;
    const isSnowDominant =
      isSnow && (!isAvailable || precipVal < 0.1 || snowVal >= precipVal * 0.45);
    const iconCode = isSnowDominant && !isSnowIconCode ? 73 : item.weatherCode;

    btn.innerHTML = `
      <span class="hour-chip-time">${item.label}</span>
      <span class="hour-chip-icon" aria-hidden="true">${getWeatherIconSvg(iconCode, item.isDay)}</span>
      <span class="hour-chip-temp">${tempStr}</span>
      ${precipMarkup}
    `;

    btn.addEventListener('click', () => onSelectHour(item.hour));
    container.appendChild(btn);
  }

  container.dataset.activeHour = String(activeHour);
  const activeIdx = hourlyItems.findIndex((it) => it.hour === activeHour);
  if (activeIdx <= 1) {
    container.scrollLeft = 0;
  } else {
    scrollActiveHourChipIntoView(container, activeHour, 'auto');
  }
}

function scrollActiveHourChipIntoView(container, activeHour, behavior = 'smooth') {
  const chip = container.querySelector(`.hour-chip[data-hour="${activeHour}"]`);
  if (!chip) return;
  const targetLeft =
    chip.offsetLeft - container.clientWidth * 0.5 + chip.offsetWidth * 0.5;
  const maxScroll = Math.max(0, container.scrollWidth - container.clientWidth);
  const clampedLeft = Math.max(0, Math.min(maxScroll, targetLeft));

  const viewLeft = container.scrollLeft;
  const viewRight = viewLeft + container.clientWidth;
  const chipLeft = chip.offsetLeft;
  const chipRight = chipLeft + chip.offsetWidth;
  if (chipLeft < viewLeft + 16 || chipRight > viewRight - 16) {
    container.scrollTo({ left: clampedLeft, behavior });
  }
}

export function setActiveHourlyStripHour(container, activeHour) {
  if (!container) return;
  const prevHour = Number(container.dataset.activeHour);
  if (prevHour === activeHour) return;

  container.dataset.activeHour = String(activeHour);
  const chips = container.querySelectorAll('.hour-chip');
  chips.forEach((chip) => {
    const isMatch = Number(chip.dataset.hour) === activeHour;
    chip.classList.toggle('active', isMatch);
    chip.setAttribute('aria-selected', isMatch ? 'true' : 'false');
  });

  scrollActiveHourChipIntoView(container, activeHour, 'smooth');
}

export function renderModelOptions(
  container,
  models,
  activeModelId,
  dayIndex,
  onSelectModel,
  lang = DEFAULT_LANG
) {
  container.innerHTML = '';
  const compatible = models.filter((m) => m.supportedDays?.[dayIndex]);

  if (compatible.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'search-empty';
    empty.textContent = t(lang, 'noModelsForRegion');
    container.appendChild(empty);
    return;
  }

  for (const model of compatible) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.role = 'menuitemradio';
    btn.className = `model-option-btn${model.id === activeModelId ? ' active' : ''}`;
    btn.setAttribute('aria-checked', model.id === activeModelId ? 'true' : 'false');

    const left = document.createElement('div');
    const nameEl = document.createElement('div');
    nameEl.className = 'model-option-name';
    nameEl.textContent = model.label;

    const descEl = document.createElement('div');
    descEl.className = 'model-option-desc';
    descEl.textContent = getModelDescription(lang, model.id, model.description);

    left.appendChild(nameEl);
    left.appendChild(descEl);

    const resEl = document.createElement('span');
    resEl.className = 'model-option-res';
    resEl.textContent = model.resolution;

    btn.appendChild(left);
    btn.appendChild(resEl);

    btn.addEventListener('click', () => onSelectModel(model.id));
    container.appendChild(btn);
  }
}

export const MAP_STYLES = [
  {
    id: 'vivid',
    label: 'Vivid Day',
    description: 'Bright Google-style roads & terrain',
    swatch: 'linear-gradient(135deg, #f8fafc 0%, #fde68a 48%, #93c5fd 100%)',
    isLight: true,
    attributionSuffix: '© Esri · OpenStreetMap',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
    options: { maxNativeZoom: 18, maxZoom: 19 },
  },
  {
    id: 'osm',
    label: 'OSM Standard',
    description: 'Detailed streets, trails & POIs',
    swatch: 'linear-gradient(135deg, #f1f5f9 0%, #bbf7d0 50%, #fed7aa 100%)',
    isLight: true,
    attributionSuffix: '© OpenStreetMap',
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    options: { maxZoom: 19 },
  },
  {
    id: 'topo',
    label: 'Topo Terrain',
    description: 'Contours, peaks & mountain passes',
    swatch: 'linear-gradient(135deg, #dcfce7 0%, #d97706 55%, #f5f5f4 100%)',
    isLight: true,
    attributionSuffix: '© OpenTopoMap · © OSM',
    url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
    options: { subdomains: 'abc', maxNativeZoom: 17, maxZoom: 19 },
  },
  {
    id: 'satellite',
    label: 'Satellite',
    description: 'Aerial Earth imagery',
    swatch: 'linear-gradient(135deg, #14532d 0%, #1e3a8a 55%, #0f172a 100%)',
    isLight: false,
    attributionSuffix: '© Esri · World Imagery',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    overlayUrl:
      'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
    options: { maxNativeZoom: 18, maxZoom: 19 },
  },
  {
    id: 'liberty',
    label: 'Liberty',
    description: 'Crisp vector roads, terrain & places',
    swatch: 'linear-gradient(135deg, #f7f4ec 0%, #c8e6c9 48%, #90caf9 100%)',
    isLight: true,
    type: 'vector',
    attributionSuffix: '© OpenFreeMap · © OpenMapTiles · © OSM',
    styleUrl: 'https://tiles.openfreemap.org/styles/liberty',
  },
];

export function getMapStyleMeta(styleId) {
  return MAP_STYLES.find((s) => s.id === styleId) || MAP_STYLES[0];
}

export function renderMapStyleOptions(
  container,
  activeStyleId,
  onSelectStyle,
  lang = DEFAULT_LANG
) {
  if (!container) return;
  container.innerHTML = '';

  for (const style of MAP_STYLES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.role = 'menuitemradio';
    btn.className = `model-option-btn${style.id === activeStyleId ? ' active' : ''}`;
    btn.setAttribute('aria-checked', style.id === activeStyleId ? 'true' : 'false');

    const left = document.createElement('div');
    const nameEl = document.createElement('div');
    nameEl.className = 'model-option-name';
    nameEl.textContent = getMapStyleLabel(lang, style.id, style.label);

    const descEl = document.createElement('div');
    descEl.className = 'model-option-desc';
    descEl.textContent = getMapStyleDesc(lang, style.id, style.description);

    left.appendChild(nameEl);
    left.appendChild(descEl);

    const swatch = document.createElement('span');
    swatch.className = 'map-style-swatch';
    swatch.style.background = style.swatch;
    swatch.setAttribute('aria-hidden', 'true');

    btn.appendChild(left);
    btn.appendChild(swatch);
    btn.addEventListener('click', () => onSelectStyle(style.id));
    container.appendChild(btn);
  }
}

export function renderLayersMenu(
  container,
  activeLayers,
  thermalPaletteId,
  onToggleLayer,
  lang = DEFAULT_LANG
) {
  container.innerHTML = '';
  const palette = getThermalPalette(thermalPaletteId);

  for (const layer of LAYER_DEFINITIONS) {
    const isEnabled = activeLayers.has(layer.id);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'layer-item';
    btn.setAttribute('aria-pressed', isEnabled ? 'true' : 'false');

    const left = document.createElement('div');
    left.className = 'layer-item-left';

    const swatch = document.createElement('span');
    swatch.className = 'layer-swatch';
    swatch.style.background =
      layer.id === 'temperature' ? palette.swatch : layer.swatch;

    const name = document.createElement('span');
    name.className = 'layer-name';
    name.textContent = getLayerName(lang, layer.id, layer.name);

    left.appendChild(swatch);
    left.appendChild(name);

    const toggle = document.createElement('span');
    toggle.className = 'layer-toggle-switch';
    toggle.setAttribute('aria-hidden', 'true');

    btn.appendChild(left);
    btn.appendChild(toggle);
    btn.addEventListener('click', () => onToggleLayer(layer.id));
    container.appendChild(btn);
  }
}

export function renderPaletteSelector(
  container,
  activePaletteId,
  onSelectPalette,
  lang = DEFAULT_LANG
) {
  container.innerHTML = '';

  const header = document.createElement('div');
  header.className = 'palette-header';
  header.innerHTML = `<span>${t(lang, 'tempOverlay')}</span>`;

  const options = document.createElement('div');
  options.className = 'palette-options';

  for (const pal of THERMAL_PALETTES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `palette-btn${pal.id === activePaletteId ? ' active' : ''}`;
    btn.setAttribute('aria-pressed', pal.id === activePaletteId ? 'true' : 'false');

    const sw = document.createElement('span');
    sw.className = 'palette-swatch';
    sw.style.background = pal.swatch;

    const lbl = document.createElement('span');
    lbl.textContent = getPaletteLabel(lang, pal.id, pal.label);

    btn.appendChild(sw);
    btn.appendChild(lbl);
    btn.addEventListener('click', () => onSelectPalette(pal.id));
    options.appendChild(btn);
  }

  container.appendChild(header);
  container.appendChild(options);
}

export function renderLegends(
  menuLegendEl,
  floatingLegendEl,
  activeLayers,
  thermalPaletteId = 'blue_red',
  lang = DEFAULT_LANG
) {
  const palette = getThermalPalette(thermalPaletteId);
  const activeDefs = LAYER_DEFINITIONS.filter((l) => activeLayers.has(l.id));

  const buildLegendMarkup = (defs) =>
    defs
      .map((l) => {
        const swatch = l.id === 'temperature' ? palette.swatch : l.swatch;
        const layerTitle = getLayerName(lang, l.id, l.name);
        return `
      <div class="legend-row">
        <div class="legend-title-row">
          <span>${layerTitle}</span>
          <span>${l.unit}</span>
        </div>
        <div class="legend-bar" style="background: ${swatch};"></div>
        <div class="legend-scale">
          <span>${l.legendMin}</span>
          <span>${l.legendMid}</span>
          <span>${l.legendMax}</span>
        </div>
      </div>`;
      })
      .join('');

  if (activeDefs.length === 0) {
    menuLegendEl.innerHTML = `<div class="legend-title-row"><span>${t(lang, 'noActiveLayers')}</span></div>`;
    floatingLegendEl.classList.add('hidden');
    floatingLegendEl.innerHTML = '';
    return;
  }

  menuLegendEl.innerHTML = buildLegendMarkup(activeDefs);
  floatingLegendEl.classList.remove('hidden');
  floatingLegendEl.innerHTML = buildLegendMarkup(activeDefs.slice(0, 2));
}

export function renderSearchResults(
  container,
  {
    results = [],
    activeIndex = -1,
    favorites = [],
    isFavoriteFn = () => false,
    isFavoritesView = false,
    maxFavorites = 5,
    lang = DEFAULT_LANG,
    limitNotice = '',
    onSelect = () => {},
    onToggleFavorite = () => {},
    onRemoveFavorite = () => {},
  }
) {
  container.innerHTML = '';

  if (isFavoritesView) {
    const header = document.createElement('li');
    header.className = 'search-section-header';
    header.innerHTML = `<span>${t(lang, 'favoritesHeader')}</span><span class="search-fav-count">${favorites.length}/${maxFavorites}</span>`;
    container.appendChild(header);

    if (favorites.length === 0) {
      const empty = document.createElement('li');
      empty.className = 'search-empty';
      empty.textContent = t(lang, 'favoritesEmpty');
      container.appendChild(empty);
      container.classList.remove('hidden');
      return;
    }

    favorites.forEach((loc, idx) => {
      const li = document.createElement('li');
      li.role = 'option';
      li.className = 'search-result-row';
      li.setAttribute('aria-selected', idx === activeIndex ? 'true' : 'false');

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `search-result-item${idx === activeIndex ? ' active' : ''}`;

      const name = document.createElement('span');
      name.className = 'search-result-name';
      name.textContent = loc.name;

      const metaParts = [loc.admin1, loc.country].filter(Boolean);
      const meta = document.createElement('span');
      meta.className = 'search-result-meta';
      meta.textContent = metaParts.join(' · ');

      btn.appendChild(name);
      if (metaParts.length > 0) btn.appendChild(meta);
      btn.addEventListener('click', () => onSelect(loc));

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'icon-btn search-fav-remove';
      removeBtn.title = t(lang, 'favRemove');
      removeBtn.setAttribute('aria-label', `${t(lang, 'favRemove')}: ${loc.name}`);
      removeBtn.innerHTML = CLOSE_SVG;
      removeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        onRemoveFavorite(loc);
      });

      li.appendChild(btn);
      li.appendChild(removeBtn);
      container.appendChild(li);
    });

    if (limitNotice) {
      const notice = document.createElement('li');
      notice.className = 'search-limit-notice';
      notice.textContent = limitNotice;
      container.appendChild(notice);
    }

    container.classList.remove('hidden');
    return;
  }

  if (!results || results.length === 0) {
    const li = document.createElement('li');
    li.className = 'search-empty';
    li.textContent = t(lang, 'noSearchResults');
    container.appendChild(li);
    container.classList.remove('hidden');
    return;
  }

  results.forEach((loc, idx) => {
    const li = document.createElement('li');
    li.role = 'option';
    li.className = 'search-result-row';
    li.setAttribute('aria-selected', idx === activeIndex ? 'true' : 'false');

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `search-result-item${idx === activeIndex ? ' active' : ''}`;

    const name = document.createElement('span');
    name.className = 'search-result-name';
    name.textContent = loc.name;

    const metaParts = [loc.admin1, loc.country].filter(Boolean);
    if (typeof loc.elevation === 'number') {
      metaParts.push(`${Math.round(loc.elevation)} m`);
    }

    const meta = document.createElement('span');
    meta.className = 'search-result-meta';
    meta.textContent = metaParts.join(' · ');

    btn.appendChild(name);
    btn.appendChild(meta);
    btn.addEventListener('click', () => onSelect(loc));

    const fav = Boolean(isFavoriteFn(loc));
    const starBtn = document.createElement('button');
    starBtn.type = 'button';
    starBtn.className = `icon-btn search-fav-toggle${fav ? ' is-favorite' : ''}`;
    const starLabel = fav ? t(lang, 'favRemove') : t(lang, 'favAdd');
    starBtn.title = starLabel;
    starBtn.setAttribute('aria-label', `${starLabel}: ${loc.name}`);
    starBtn.setAttribute('aria-pressed', fav ? 'true' : 'false');
    starBtn.innerHTML = fav ? STAR_FILLED_SVG : STAR_SVG;
    starBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      onToggleFavorite(loc);
    });

    li.appendChild(btn);
    li.appendChild(starBtn);
    container.appendChild(li);
  });

  if (limitNotice) {
    const notice = document.createElement('li');
    notice.className = 'search-limit-notice';
    notice.textContent = limitNotice;
    container.appendChild(notice);
  }

  container.classList.remove('hidden');
}

export function updateAreaMinMaxDisplay(
  labelEl,
  valuesEl,
  minMax,
  dayLabel,
  lang = DEFAULT_LANG
) {
  labelEl.textContent = t(lang, 'area');
  if (labelEl.parentElement && dayLabel) {
    labelEl.parentElement.title = t(lang, 'areaTitleWithDay', dayLabel);
  }
  if (minMax.min === null || minMax.max === null) {
    valuesEl.textContent = '--° / --°';
    return;
  }
  valuesEl.textContent = `${minMax.min.toFixed(1)}° / ${minMax.max.toFixed(1)}°C`;
}

export function updateFeelsLikeDisplay(valueEl, apparentTemp) {
  if (typeof apparentTemp !== 'number' || !Number.isFinite(apparentTemp)) {
    valueEl.textContent = '--°C';
    return;
  }
  valueEl.textContent = `${apparentTemp.toFixed(1)}°C`;
}

function parseIsoMinutes(isoStr) {
  if (typeof isoStr !== 'string') return null;
  const match = isoStr.match(/T(\d{2}):(\d{2})/);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

function formatDaylightDuration(mins) {
  const safe = Math.max(0, Math.round(mins));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

export function updateSunArcDisplay(
  container,
  daily,
  dayIndex,
  hourFloat,
  lang = DEFAULT_LANG
) {
  if (!container) return;
  const riseEl = container.querySelector('#sun-rise-time');
  const setEl = container.querySelector('#sun-set-time');
  const dotEl = container.querySelector('#sun-arc-dot');
  const progEl = container.querySelector('#sun-arc-progress');

  const riseIso = daily?.sunrise?.[dayIndex];
  const setIso = daily?.sunset?.[dayIndex];
  const riseMins = parseIsoMinutes(riseIso);
  const setMins = parseIsoMinutes(setIso);

  if (riseMins === null || setMins === null || setMins <= riseMins) {
    if (riseEl) riseEl.textContent = '--:--';
    if (setEl) setEl.textContent = '--:--';
    dotEl?.classList.add('hidden');
    progEl?.setAttribute('d', '');
    container.title = t(lang, 'sunArcLabel');
    container.setAttribute('aria-label', t(lang, 'sunArcLabel'));
    return;
  }

  const riseText = riseIso.slice(11, 16);
  const setText = setIso.slice(11, 16);
  const durText = formatDaylightDuration(setMins - riseMins);

  if (riseEl) riseEl.textContent = riseText;
  if (setEl) setEl.textContent = setText;

  const tooltip = t(lang, 'sunArcTooltip', riseText, setText, durText);
  container.title = tooltip;
  container.setAttribute('aria-label', tooltip);

  // Elliptical arc matching viewBox="0 0 64 20": center (32, 17), rx=23, ry=13
  const cx = 32;
  const cy = 17;
  const rx = 23;
  const ry = 13;
  const nowMins = (Number.isFinite(hourFloat) ? hourFloat : 12) * 60;
  const rawProgress = (nowMins - riseMins) / (setMins - riseMins);
  const isDaylight = rawProgress >= 0 && rawProgress <= 1;
  const progress = Math.max(0, Math.min(1, rawProgress));
  const angle = Math.PI * (1 - progress); // pi (left horizon) -> 0 (right horizon)
  const sx = cx + rx * Math.cos(angle);
  const sy = cy - ry * Math.sin(angle);

  if (dotEl) {
    dotEl.classList.remove('hidden');
    dotEl.setAttribute('cx', sx.toFixed(1));
    dotEl.setAttribute('cy', sy.toFixed(1));
    dotEl.classList.toggle('is-night', !isDaylight);
  }

  if (progEl) {
    if (progress > 0.01) {
      progEl.setAttribute(
        'd',
        `M ${cx - rx} ${cy} A ${rx} ${ry} 0 0 1 ${sx.toFixed(1)} ${sy.toFixed(1)}`
      );
      progEl.style.opacity = isDaylight ? '1' : '0.45';
    } else {
      progEl.setAttribute('d', '');
    }
  }
}

export function renderPointInspection(
  coordsEl,
  valuesEl,
  lat,
  lon,
  sample,
  lang = DEFAULT_LANG
) {
  const latStr = `${Math.abs(lat).toFixed(2)}°${lat >= 0 ? 'N' : 'S'}`;
  const lonStr = `${Math.abs(lon).toFixed(2)}°${lon >= 0 ? 'E' : 'W'}`;
  coordsEl.textContent = `${latStr}, ${lonStr}`;

  if (!sample) {
    valuesEl.innerHTML = `<div class="inspect-metric">${t(lang, 'outsideGrid')}</div>`;
    return;
  }

  const feelsStr =
    typeof sample.apparentTemp === 'number' && Number.isFinite(sample.apparentTemp)
      ? `${sample.apparentTemp.toFixed(1)} °C`
      : '-- °C';

  const condLabel = getWeatherConditionLabelLocalized(sample.weatherCode, lang);
  const condIcon = getWeatherIconSvg(sample.weatherCode, sample.isDay);

  const metrics = [
    {
      label: getInspectLabel(lang, 'condition'),
      val: `<span class="inspect-cond">${condIcon}<span>${condLabel}</span></span>`,
    },
    { label: getInspectLabel(lang, 'temperature'), val: `${sample.temp.toFixed(1)} °C` },
    { label: getInspectLabel(lang, 'feelsLike'), val: feelsStr },
    {
      label: getInspectLabel(lang, 'precipitation'),
      val: `${sample.precip.toFixed(1)} ${t(lang, 'precipUnitShort')}`,
    },
    {
      label: getInspectLabel(lang, 'wind'),
      val: `${Math.round(sample.windSpeed)} km/h · ${Math.round(sample.windDir)}°`,
    },
    { label: getInspectLabel(lang, 'clouds'), val: `${Math.round(sample.cloud)} %` },
    { label: getInspectLabel(lang, 'pressure'), val: `${Math.round(sample.pressure)} hPa` },
    {
      label: getInspectLabel(lang, 'snowfall'),
      val: `${sample.snow.toFixed(1)} ${t(lang, 'snowUnitShort')}`,
    },
  ];

  valuesEl.innerHTML = metrics
    .map(
      (m) => `
      <div class="inspect-metric">
        <span class="inspect-metric-label">${m.label}</span>
        <span class="inspect-metric-val">${m.val}</span>
      </div>`
    )
    .join('');
}

export function renderWeatherAlertsModal(container, alertResult, lang = DEFAULT_LANG) {
  if (!container) return;
  container.textContent = '';

  const alerts = alertResult?.alerts || [];
  if (alerts.length === 0) return;

  for (const item of alerts) {
    const card = document.createElement('div');
    card.className = `alert-item is-${item.severity}`;

    const top = document.createElement('div');
    top.className = 'alert-item-top';

    const title = document.createElement('span');
    title.className = 'alert-item-title';

    let detailText = '';
    if (item.id === 'hail') {
      title.textContent = t(lang, 'alertHailTitle');
      detailText =
        item.peakCode === 99
          ? t(lang, 'alertHailSevere')
          : t(lang, 'alertHailLight');
    } else if (item.id === 'thunderstorm') {
      title.textContent = t(lang, 'alertThunderTitle');
      detailText =
        item.peakPrecip >= 0.5 ? t(lang, 'alertMaxPrecip', item.peakPrecip) : '';
    } else if (item.id === 'wind_gusts') {
      title.textContent = t(lang, 'alertWindTitle');
      detailText = item.hasGustData
        ? t(lang, 'alertMaxGust', item.peakGust)
        : t(lang, 'alertMaxWind', item.peakSpeed);
    } else if (item.id === 'heavy_rain') {
      title.textContent = t(lang, 'alertRainTitle');
      detailText = t(lang, 'alertMaxPrecip', item.peakPrecip);
    } else if (item.id === 'heavy_snow') {
      title.textContent = t(lang, 'alertSnowTitle');
      detailText = t(lang, 'alertMaxSnow', item.peakSnow);
    }

    const badge = document.createElement('span');
    badge.className = `alert-item-badge is-${item.severity}`;
    badge.textContent =
      item.severity === 'high'
        ? t(lang, 'alertLevelHigh')
        : t(lang, 'alertLevelModerate');

    top.appendChild(title);
    top.appendChild(badge);
    card.appendChild(top);

    const meta = document.createElement('div');
    meta.className = 'alert-item-meta';

    const hoursSpan = document.createElement('span');
    hoursSpan.className = 'alert-item-hours';
    hoursSpan.textContent = `${t(lang, 'alertHoursLabel')}: ${item.timeText}`;
    meta.appendChild(hoursSpan);

    const scopeSpan = document.createElement('span');
    scopeSpan.className = 'alert-item-scope';
    scopeSpan.textContent =
      item.scope === 'widespread'
        ? t(lang, 'alertScopeWidespread')
        : t(lang, 'alertScopeLocalized');
    meta.appendChild(scopeSpan);

    card.appendChild(meta);

    if (detailText) {
      const detail = document.createElement('div');
      detail.className = 'alert-item-detail';
      detail.textContent = detailText;
      card.appendChild(detail);
    }

    container.appendChild(card);
  }
}

function capFirst(str) {
  if (!str) return '';
  return str.charAt(0).toUpperCase() + str.slice(1);
}

/**
 * Renders the concise 4-day outlook modal.
 */
export function renderForecastSummaryModal(
  highlightEl,
  listEl,
  outlook,
  dayLabels,
  lang = DEFAULT_LANG
) {
  if (!listEl) return;
  listEl.textContent = '';

  const days = outlook?.days || [];
  if (days.length === 0) {
    if (highlightEl) {
      highlightEl.textContent = t(lang, 'summaryNoData');
      highlightEl.className = 'summary-highlight';
    }
    return;
  }

  const riskyDays = days.filter((d) => d.alertLevel !== 'none');
  const bestDay = days.find((d) => d.dayIndex === outlook.bestDayIndex);

  if (highlightEl) {
    let text = '';
    if (bestDay && bestDay.alertLevel === 'none') {
      const bestLabel = dayLabels[bestDay.dayIndex] || '';
      text = t(lang, 'summaryBestDay', bestLabel);
      highlightEl.className = 'summary-highlight is-good';
    } else if (riskyDays.length > 0) {
      const names = riskyDays.map((d) => dayLabels[d.dayIndex] || '').filter(Boolean).join(', ');
      text = t(lang, 'summaryCautionDays', names);
      highlightEl.className = 'summary-highlight is-caution';
    } else {
      highlightEl.className = 'summary-highlight hidden';
    }
    highlightEl.textContent = text;
  }

  const partLabels = t(lang, 'summaryPart') || {};

  for (const d of days) {
    const dayLabel = dayLabels[d.dayIndex] || '';
    const condLabel = getWeatherConditionLabelLocalized(d.dominantCode, lang);
    const partText = d.precipPart ? partLabels[d.precipPart] || '' : '';

    let precipSentence = t(lang, 'summaryDry');
    if (d.totalSnow >= 0.4) {
      precipSentence = capFirst(t(lang, 'summarySnow', d.totalSnow.toFixed(1), partText));
    } else if (d.totalPrecip >= 1.5) {
      precipSentence = capFirst(t(lang, 'summaryRain', d.totalPrecip.toFixed(1), partText));
    } else if (d.totalPrecip >= 0.3) {
      precipSentence = capFirst(t(lang, 'summaryLightRain', partText));
    }

    let windSentence = t(lang, 'summaryCalmWind');
    if (d.maxGust >= 48) {
      windSentence = t(lang, 'summaryStrongGusts', d.maxGust);
    } else if (d.maxWind >= 24 || d.maxGust >= 34) {
      windSentence = t(lang, 'summaryModWind', Math.max(d.maxWind, d.maxGust));
    }

    const tempStr =
      d.minTemp !== null && d.maxTemp !== null
        ? `${d.minTemp}° / ${d.maxTemp}°`
        : '--';

    const card = document.createElement('div');
    card.className = `summary-day-card${d.dayIndex === outlook.bestDayIndex && d.alertLevel === 'none' ? ' is-best' : ''}${d.alertLevel !== 'none' ? ` is-alert-${d.alertLevel}` : ''}`;

    const top = document.createElement('div');
    top.className = 'summary-day-top';

    const left = document.createElement('div');
    left.className = 'summary-day-left';

    const iconWrap = document.createElement('span');
    iconWrap.className = 'summary-day-icon';
    iconWrap.innerHTML = getWeatherIconSvg(d.dominantCode, true);

    const nameEl = document.createElement('span');
    nameEl.className = 'summary-day-name';
    nameEl.textContent = dayLabel;

    left.appendChild(iconWrap);
    left.appendChild(nameEl);

    const tempsEl = document.createElement('span');
    tempsEl.className = 'summary-day-temps';
    tempsEl.textContent = tempStr;

    top.appendChild(left);
    top.appendChild(tempsEl);

    const bodyEl = document.createElement('p');
    bodyEl.className = 'summary-day-text';
    bodyEl.textContent = `${condLabel}. ${precipSentence}. ${windSentence}.`;

    card.appendChild(top);
    card.appendChild(bodyEl);
    listEl.appendChild(card);
  }
}
