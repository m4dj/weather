/**
 * UI Controls, Menus, Legends, Search Autocomplete, and Timeline Readouts
 */

import {
  LAYER_DEFINITIONS,
  THERMAL_PALETTES,
  getThermalPalette,
  getWeatherConditionLabel,
  getWeatherIconSvg,
} from './layers.js';

export function formatHourParts(dayDateStr, hourFloat) {
  const wholeHour = Math.floor(hourFloat) % 24;
  const mins = Math.floor((hourFloat - Math.floor(hourFloat)) * 60);
  const hh = String(wholeHour).padStart(2, '0');
  const mm = String(Math.floor(mins / 15) * 15).padStart(2, '0');
  const timeLabel = `${hh}:${mm}`;

  if (!dayDateStr) return { dateLabel: '', timeLabel };

  const [y, m, d] = dayDateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const dateLabel = new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(dt);

  return { dateLabel, timeLabel };
}

export function formatHourDisplay(dayDateStr, hourFloat) {
  const { dateLabel, timeLabel } = formatHourParts(dayDateStr, hourFloat);
  return dateLabel ? `${dateLabel} · ${timeLabel}` : timeLabel;
}

export function getDayLabels(times) {
  const labels = ['Today', 'Tomorrow', 'Day +2', 'Day +3'];
  if (!Array.isArray(times) || times.length < 24) return labels;

  return [0, 1, 2, 3].map((dayIdx) => {
    const iso = times[dayIdx * 24];
    if (!iso) return labels[dayIdx];
    const datePart = iso.slice(0, 10);
    if (dayIdx === 0) return 'Today';
    if (dayIdx === 1) return 'Tomorrow';
    const [y, m, d] = datePart.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    return new Intl.DateTimeFormat('en-US', {
      weekday: 'short',
      day: 'numeric',
      timeZone: 'UTC',
    }).format(dt);
  });
}

export function renderDayTabs(container, times, activeDayIndex, onSelectDay) {
  const labels = getDayLabels(times);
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
  onSelectHour
) {
  if (!container) return;
  container.innerHTML = '';

  if (!Array.isArray(hourlyItems) || hourlyItems.length === 0) {
    return;
  }

  for (const item of hourlyItems) {
    const isAvailable =
      typeof item.temp === 'number' && Number.isFinite(item.temp);
    const isActive = item.hour === activeHour;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.role = 'option';
    btn.dataset.hour = String(item.hour);
    btn.className = `hour-chip${isActive ? ' active' : ''}${isAvailable ? '' : ' unavailable'}`;
    btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
    btn.disabled = !isAvailable;

    const condLabel = getWeatherConditionLabel(item.weatherCode);
    const tempStr = isAvailable ? `${Math.round(item.temp)}°` : '--';
    btn.title = isAvailable
      ? `${item.label}:00 · ${condLabel} · ${item.temp.toFixed(1)}°C`
      : `${item.label}:00 · Unavailable`;

    btn.innerHTML = `
      <span class="hour-chip-time">${item.label}</span>
      <span class="hour-chip-icon" aria-hidden="true">${getWeatherIconSvg(item.weatherCode, item.isDay)}</span>
      <span class="hour-chip-temp">${tempStr}</span>
    `;

    btn.addEventListener('click', () => onSelectHour(item.hour));
    container.appendChild(btn);
  }

  container.dataset.activeHour = String(activeHour);
  scrollActiveHourChipIntoView(container, activeHour, 'auto');
}

function scrollActiveHourChipIntoView(container, activeHour, behavior = 'smooth') {
  const chip = container.querySelector(`.hour-chip[data-hour="${activeHour}"]`);
  if (!chip) return;
  const targetLeft =
    chip.offsetLeft - container.clientWidth * 0.5 + chip.offsetWidth * 0.5;
  const maxScroll = Math.max(0, container.scrollWidth - container.clientWidth);
  const clampedLeft = Math.max(0, Math.min(maxScroll, targetLeft));

  // Only scroll horizontally if chip is near or outside visible edges of strip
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
  onSelectModel
) {
  container.innerHTML = '';
  const compatible = models.filter((m) => m.supportedDays?.[dayIndex]);

  if (compatible.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'search-empty';
    empty.textContent = 'No models verified for this region.';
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
    descEl.textContent = model.description;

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
    attribution: 'Map: © Esri · OpenStreetMap',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
    options: { maxNativeZoom: 18, maxZoom: 19 },
  },
  {
    id: 'osm',
    label: 'OSM Standard',
    description: 'Detailed streets, trails & POIs',
    swatch: 'linear-gradient(135deg, #f1f5f9 0%, #bbf7d0 50%, #fed7aa 100%)',
    isLight: true,
    attribution: 'Map: © OpenStreetMap',
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    options: { maxZoom: 19 },
  },
  {
    id: 'topo',
    label: 'Topo Terrain',
    description: 'Contours, peaks & mountain passes',
    swatch: 'linear-gradient(135deg, #dcfce7 0%, #d97706 55%, #f5f5f4 100%)',
    isLight: true,
    attribution: 'Map: © OpenTopoMap · © OSM',
    url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
    options: { subdomains: 'abc', maxNativeZoom: 17, maxZoom: 19 },
  },
  {
    id: 'satellite',
    label: 'Satellite',
    description: 'Aerial Earth imagery',
    swatch: 'linear-gradient(135deg, #14532d 0%, #1e3a8a 55%, #0f172a 100%)',
    isLight: false,
    attribution: 'Map: © Esri · World Imagery',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    options: { maxNativeZoom: 18, maxZoom: 19 },
  },
  {
    id: 'dark',
    label: 'Dark Map',
    description: 'Clean neutral night cartography',
    swatch: 'linear-gradient(135deg, #0f172a 0%, #1e293b 55%, #334155 100%)',
    isLight: false,
    attribution: 'Map: © Esri · Canvas Dark',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
    overlayUrl:
      'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
    options: { maxNativeZoom: 16, maxZoom: 19 },
  },
];

export function getMapStyleMeta(styleId) {
  return MAP_STYLES.find((s) => s.id === styleId) || MAP_STYLES[0];
}

export function renderMapStyleOptions(container, activeStyleId, onSelectStyle) {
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
    nameEl.textContent = style.label;

    const descEl = document.createElement('div');
    descEl.className = 'model-option-desc';
    descEl.textContent = style.description;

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
  onToggleLayer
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
    name.textContent = layer.name;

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
  onSelectPalette
) {
  container.innerHTML = '';

  const header = document.createElement('div');
  header.className = 'palette-header';
  header.innerHTML = '<span>Temperature overlay</span>';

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
    lbl.textContent = pal.label;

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
  thermalPaletteId = 'blue_red'
) {
  const palette = getThermalPalette(thermalPaletteId);
  const activeDefs = LAYER_DEFINITIONS.filter((l) => activeLayers.has(l.id));

  const buildLegendMarkup = (defs) =>
    defs
      .map((l) => {
        const swatch = l.id === 'temperature' ? palette.swatch : l.swatch;
        return `
      <div class="legend-row">
        <div class="legend-title-row">
          <span>${l.name}</span>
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
    menuLegendEl.innerHTML =
      '<div class="legend-title-row"><span>No active layers</span></div>';
    floatingLegendEl.classList.add('hidden');
    floatingLegendEl.innerHTML = '';
    return;
  }

  menuLegendEl.innerHTML = buildLegendMarkup(activeDefs);
  // Show compact primary legend(s) (up to 2) on the map HUD
  floatingLegendEl.classList.remove('hidden');
  floatingLegendEl.innerHTML = buildLegendMarkup(activeDefs.slice(0, 2));
}

export function renderSearchResults(container, results, activeIndex, onSelect) {
  container.innerHTML = '';
  if (!results || results.length === 0) {
    const li = document.createElement('li');
    li.className = 'search-empty';
    li.textContent = 'No matching locations found.';
    container.appendChild(li);
    container.classList.remove('hidden');
    return;
  }

  results.forEach((loc, idx) => {
    const li = document.createElement('li');
    li.role = 'option';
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
    li.appendChild(btn);
    container.appendChild(li);
  });

  container.classList.remove('hidden');
}

export function updateAreaMinMaxDisplay(
  labelEl,
  valuesEl,
  minMax,
  dayLabel
) {
  labelEl.textContent = 'Area';
  if (labelEl.parentElement && dayLabel) {
    labelEl.parentElement.title = `Visible area (${dayLabel}) daily minimum and maximum temperature`;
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

export function renderPointInspection(coordsEl, valuesEl, lat, lon, sample) {
  const latStr = `${Math.abs(lat).toFixed(2)}°${lat >= 0 ? 'N' : 'S'}`;
  const lonStr = `${Math.abs(lon).toFixed(2)}°${lon >= 0 ? 'E' : 'W'}`;
  coordsEl.textContent = `${latStr}, ${lonStr}`;

  if (!sample) {
    valuesEl.innerHTML = '<div class="inspect-metric">Outside sampled grid</div>';
    return;
  }

  const feelsStr =
    typeof sample.apparentTemp === 'number' && Number.isFinite(sample.apparentTemp)
      ? `${sample.apparentTemp.toFixed(1)} °C`
      : '-- °C';

  const condLabel = getWeatherConditionLabel(sample.weatherCode);
  const condIcon = getWeatherIconSvg(sample.weatherCode, sample.isDay);

  const metrics = [
    { label: 'Condition', val: `<span class="inspect-cond">${condIcon}<span>${condLabel}</span></span>` },
    { label: 'Temperature', val: `${sample.temp.toFixed(1)} °C` },
    { label: 'Feels like', val: feelsStr },
    { label: 'Precipitation', val: `${sample.precip.toFixed(1)} mm/h` },
    { label: 'Wind', val: `${Math.round(sample.windSpeed)} km/h · ${Math.round(sample.windDir)}°` },
    { label: 'Clouds', val: `${Math.round(sample.cloud)} %` },
    { label: 'Pressure', val: `${Math.round(sample.pressure)} hPa` },
    { label: 'Snowfall', val: `${sample.snow.toFixed(1)} cm/h` },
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
