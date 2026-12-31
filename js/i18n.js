/**
 * Lightweight bilingual localization (Slovenian default + English)
 */

export const SUPPORTED_LANGS = ['sl', 'en'];
export const DEFAULT_LANG = 'sl';

const TRANSLATIONS = {
  sl: {
    langBadge: 'SLO',
    langToggleTitle: 'Preklopi jezik (SLO / EN)',
    mapAriaLabel: 'Interaktivni vremenski zemljevid',
    controlsAriaLabel: 'Nastavitve napovedi',
    modelTitle: 'Izberi vremenski model',
    modelMenuTitle: 'Vremenski model',
    modelRegionNote: 'Preverjeno za regijo',
    noModelsForRegion: 'Ni preverjenih modelov za to regijo.',
    layersLabel: 'Sloji',
    layersTitle: 'Preklopi vremenske sloje',
    layersMenuTitle: 'Vremenski sloji',
    layersSubtitle: 'Neodvisni sloji',
    tempOverlay: 'Temperaturni sloj',
    noActiveLayers: 'Ni aktivnih slojev',
    mapStyleTitle: 'Izberi slog podloge zemljevida',
    mapStyleMenuTitle: 'Slog zemljevida',
    mapStyleSubtitle: 'Osnovna kartografija',
    installTitle: 'Namesti WEATHER by m4dj na napravo',
    installAria: 'Namesti aplikacijo',
    installModalTitle: 'Namesti WEATHER by m4dj',
    installGuideIOS:
      '1. V Safariju tapni ikono <strong>Deli</strong>.<br />2. Pomakni se navzdol in izberi <strong>Dodaj na začetni zaslon</strong>.',
    installGuideOther:
      '1. Odpri aplikacijo neposredno v Chrome/Edge (izven predogleda).<br />2. Tapni meni brskalnika (<strong>⋮</strong>) → <strong>Namesti aplikacijo</strong> ali <strong>Dodaj na začetni zaslon</strong>.',
    close: 'Zapri',
    searchPlaceholder: 'Išči mesto, kraj ali prelaz...',
    searchAria: 'Išči geografsko lokacijo',
    clearSearch: 'Počisti iskanje',
    area: 'Min/max',
    areaTitle: 'Min/max temperatura skozi cel dan (00–23h) po vseh točkah vidnega območja',
    areaTitleWithDay: (day) => `Min/max temperatura (${day}, 00–23h) po vseh točkah vidnega območja`,
    feelsLike: 'Občutek',
    feelsLikeTitle: 'Občutek temperature v središču vidnega območja za izbrano uro',
    updatingGrid: 'Posodabljanje',
    gpsTitle: 'Trenutna GPS lokacija',
    gpsAria: 'Centriraj zemljevid na trenutno GPS lokacijo',
    zoomInTitle: 'Povečaj',
    zoomOutTitle: 'Pomanjšaj',
    playAria: 'Predvajaj animacijo napovedi',
    pauseAria: 'Začasno ustavi animacijo napovedi',
    playPauseTitle: 'Predvajaj / Pavza',
    speedTitle: 'Hitrost predvajanja',
    speedAria: 'Hitrost predvajanja',
    hourSliderAria: 'Ura napovedi',
    hourlyStripAria: 'Urna vremenska napoved za vidno območje',
    dayTabsAria: 'Izbira dneva napovedi',
    expandTimeline: 'Povečaj časovnico',
    minimizeTimeline: 'Pomanjšaj časovnico',
    sunArcLabel: 'Sončni vzhod in zahod',
    sunArcTooltip: (rise, set, dur) => `Sončni vzhod: ${rise} · Zahod: ${set} · Dan: ${dur}`,
    dataPrefix: 'Podatki',
    modelPrefix: 'Model',
    mapPrefix: 'Zemljevid',
    retry: 'Poskusi znova',
    loadError: 'Napaka pri nalaganju vremenske napovedi.',
    geoUnsupported: 'Vaš brskalnik ne podpira geolokacije.',
    geoDenied: 'Dostop do lokacije je zavrnjen. Omogoči dovoljenje GPS ali uporabi iskanje.',
    geoError: 'Trenutne GPS lokacije ni bilo mogoče določiti.',
    outsideGrid: 'Izven vzorčene mreže',
    unavailable: 'Ni podatkov',
    closeInspectAria: 'Zapri pregled točke',
    favoritesHeader: 'Priljubljene',
    favoritesEmpty: 'Za shranjevanje tapni ☆ pri izbrani lokaciji (največ 5).',
    noSearchResults: 'Ni najdenih ujemajočih se lokacij.',
    favAdd: 'Dodaj med priljubljene',
    favRemove: 'Odstrani iz priljubljenih',
    favLimitReached: 'Največ 5 priljubljenih lokacij.',
    favAdded: (name) => `Dodano med priljubljene: ${name}`,
    favRemoved: (name) => `Odstranjeno iz priljubljenih: ${name}`,
    today: 'Danes',
    tomorrow: 'Jutri',
    dayPlus: (n) => `Dan +${n}`,
    precipUnitShort: 'mm/h',
    snowUnitShort: 'cm/h',
    alertBtnTitle: 'Vremensko opozorilo za izbrani dan',
    alertBtnAria: 'Odpri vremensko opozorilo za izbrani dan',
    alertModalTitle: 'Opozorilo za območje',
    alertLevelHigh: 'Močnejše tveganje',
    alertLevelModerate: 'Povečano tveganje',
    alertScopeWidespread: 'Širše območje',
    alertScopeLocalized: 'Krajevno',
    alertHailTitle: 'Možnost toče',
    alertHailSevere: 'Močna nevihta s točo',
    alertHailLight: 'Nevihta z rahlo točo',
    alertThunderTitle: 'Nevihte',
    alertWindTitle: 'Močni sunki vetra',
    alertRainTitle: 'Močni nalivi',
    alertSnowTitle: 'Močno sneženje',
    alertHoursLabel: 'Ure',
    alertMaxGust: (val) => `Sunki do ${Math.round(val)} km/h`,
    alertMaxWind: (val) => `Veter do ${Math.round(val)} km/h`,
    alertMaxPrecip: (val) => `Do ${val.toFixed(1)} mm/h`,
    alertMaxSnow: (val) => `Do ${val.toFixed(1)} cm/h`,
    alertDisclaimer:
      'Ocenjeno iz napovednega modela Open-Meteo za prikazano območje (00–23h). Pri toči gre za tveganje in ne nadomešča uradnih opozoril (ARSO).',
    summaryBtnTitle: 'Kratka 4-dnevna napoved',
    summaryBtnAria: 'Odpri kratko 4-dnevno napoved',
    summaryModalTitle: 'Kratka napoved (4 dni)',
    summaryListen: 'Poslušaj',
    summaryStop: 'Ustavi',
    summaryNoVoice: 'Naprava nima slovenskega glasu za branje.',
    summaryNoData: 'Podatki za napoved se še nalagajo.',
    summaryBestDay: (dayLabel) => `Najugodnejši dan za izlet: ${dayLabel}.`,
    summaryCautionDays: (dayLabels) => `Pozor na močnejše vreme: ${dayLabels}.`,
    summaryPart: {
      night: 'ponoči',
      morning: 'zjutraj',
      afternoon: 'popoldne',
      evening: 'zvečer',
      allDay: 'čez dan',
    },
    summaryDry: 'Suho vreme',
    summarySnow: (total, part) =>
      `${part ? part + ' ' : ''}sneženje (skupaj ~${total} cm)`,
    summaryRain: (total, part) =>
      `${part ? part + ' ' : ''}padavine (skupaj ~${total} mm)`,
    summaryLightRain: (part) =>
      `${part ? part + ' ' : ''}možen rahel dež`,
    summaryStrongGusts: (val) => `Sunki vetra do ${val} km/h`,
    summaryModWind: (val) => `Veter do ${val} km/h`,
    summaryCalmWind: 'Veter šibek',
    summaryTempRange: (min, max) => `${min} do ${max} °C`,
    summaryFooter: 'Sestavljeno samodejno iz napovednega modela Open-Meteo.',
    inspect: {
      condition: 'Stanje',
      temperature: 'Temperatura',
      feelsLike: 'Občutek',
      precipitation: 'Padavine',
      wind: 'Veter',
      clouds: 'Oblačnost',
      pressure: 'Tlak',
      snowfall: 'Sneženje',
    },
    layerNames: {
      temperature: 'Temperatura',
      precipitation: 'Padavine',
      clouds: 'Oblačnost',
      wind: 'Veter',
      snowfall: 'Sneženje',
      pressure: 'Zračni tlak',
    },
    paletteLabels: {
      blue_red: 'Modro–Rdeča',
      classic: 'Spekter',
      none: 'Samo oznake',
    },
    mapStyleLabels: {
      vivid: 'Živahen dan',
      osm: 'OSM standard',
      topo: 'Topo teren',
      satellite: 'Satelit',
      liberty: 'Liberty',
    },
    mapStyleDescs: {
      vivid: 'Svetel pregled cest in terena',
      osm: 'Podrobne ulice, poti in točke',
      topo: 'Izohipse, vrhovi in prelazi',
      satellite: 'Satelitski posnetki terena',
      liberty: 'Oster vektorski zemljevid (OpenFreeMap)',
    },
    modelDescs: {
      icon_seamless: 'DWD zmes · 2,2 km Alpe (D2→EU)',
      ecmwf_ifs: 'Evropski globalni fizikalni model',
      icon_d2: 'Zelo visoka ločljivost Alpe (48h)',
      icon_eu: 'DWD visoka ločljivost Evropa (4 dni)',
      arpege_europe: 'Météo-France Evropa',
      best_match: 'Samodejni izbor Open-Meteo',
      ecmwf_aifs025_single: 'ECMWF AI vremenski sistem',
      gfs_seamless: 'NOAA globalni model',
    },
    conditions: {
      unknown: 'Neznano',
      clear: 'Jasno',
      mainlyClear: 'Pretežno jasno',
      partlyCloudy: 'Delno oblačno',
      overcast: 'Oblačno',
      fog: 'Megla',
      drizzle: 'Rosenje',
      rain: 'Dež',
      snow: 'Sneg',
      rainShowers: 'Plohe',
      snowShowers: 'Snežne plohe',
      thunderstorm: 'Nevihta',
      cloudy: 'Oblačno',
    },
  },
  en: {
    langBadge: 'EN',
    langToggleTitle: 'Switch language (SLO / EN)',
    mapAriaLabel: 'Interactive weather map',
    controlsAriaLabel: 'Forecast controls',
    modelTitle: 'Select weather forecast model',
    modelMenuTitle: 'Forecast model',
    modelRegionNote: 'Verified for region',
    noModelsForRegion: 'No models verified for this region.',
    layersLabel: 'Layers',
    layersTitle: 'Toggle weather layers',
    layersMenuTitle: 'Weather layers',
    layersSubtitle: 'Independent overlays',
    tempOverlay: 'Temperature overlay',
    noActiveLayers: 'No active layers',
    mapStyleTitle: 'Choose base map style',
    mapStyleMenuTitle: 'Map style',
    mapStyleSubtitle: 'Base cartography',
    installTitle: 'Install WEATHER by m4dj on your device',
    installAria: 'Install app',
    installModalTitle: 'Install WEATHER by m4dj',
    installGuideIOS:
      '1. Tap the <strong>Share</strong> icon in Safari.<br />2. Scroll down and tap <strong>Add to Home Screen</strong>.',
    installGuideOther:
      '1. Open this app directly in Chrome/Edge (outside preview).<br />2. Tap browser menu (<strong>⋮</strong>) → <strong>Install app</strong> or <strong>Add to Home screen</strong>.',
    close: 'Close',
    searchPlaceholder: 'Search city, town, or pass...',
    searchAria: 'Search geographical location',
    clearSearch: 'Clear search',
    area: 'Min/max',
    areaTitle: 'Daily min/max temperature (00–23h) across all points in the visible area',
    areaTitleWithDay: (day) => `Daily min/max temperature (${day}, 00–23h) across all points in the visible area`,
    feelsLike: 'Feels like',
    feelsLikeTitle: 'Apparent (feels like) temperature at the center of the visible area for the selected hour',
    updatingGrid: 'Updating grid',
    gpsTitle: 'Current GPS location',
    gpsAria: 'Center map on current GPS location',
    zoomInTitle: 'Zoom in',
    zoomOutTitle: 'Zoom out',
    playAria: 'Play forecast animation',
    pauseAria: 'Pause forecast animation',
    playPauseTitle: 'Play / Pause forecast',
    speedTitle: 'Cycle playback speed',
    speedAria: 'Playback speed',
    hourSliderAria: 'Forecast hour',
    hourlyStripAria: 'Hourly weather forecast for visible area',
    dayTabsAria: 'Forecast day selection',
    expandTimeline: 'Expand timeline',
    minimizeTimeline: 'Minimize timeline',
    sunArcLabel: 'Sunrise and sunset',
    sunArcTooltip: (rise, set, dur) => `Sunrise: ${rise} · Sunset: ${set} · Daylight: ${dur}`,
    dataPrefix: 'Data',
    modelPrefix: 'Model',
    mapPrefix: 'Map',
    retry: 'Retry',
    loadError: 'Unable to load weather forecast.',
    geoUnsupported: 'Geolocation is not supported by your browser.',
    geoDenied: 'Location access denied. Enable GPS/location permission or use search.',
    geoError: 'Unable to determine your current GPS position.',
    outsideGrid: 'Outside sampled grid',
    unavailable: 'Unavailable',
    closeInspectAria: 'Close coordinate readout',
    favoritesHeader: 'Favorites',
    favoritesEmpty: 'Tap ☆ on a location to save (up to 5).',
    noSearchResults: 'No matching locations found.',
    favAdd: 'Add to favorites',
    favRemove: 'Remove from favorites',
    favLimitReached: 'Maximum 5 favorite locations.',
    favAdded: (name) => `Added to favorites: ${name}`,
    favRemoved: (name) => `Removed from favorites: ${name}`,
    today: 'Today',
    tomorrow: 'Tomorrow',
    dayPlus: (n) => `Day +${n}`,
    precipUnitShort: 'mm/h',
    snowUnitShort: 'cm/h',
    alertBtnTitle: 'Weather alert for selected day',
    alertBtnAria: 'Open weather alert for selected day',
    alertModalTitle: 'Area weather alert',
    alertLevelHigh: 'High risk',
    alertLevelModerate: 'Elevated risk',
    alertScopeWidespread: 'Widespread',
    alertScopeLocalized: 'Localized',
    alertHailTitle: 'Hail risk',
    alertHailSevere: 'Severe thunderstorm with hail',
    alertHailLight: 'Thunderstorm with light hail',
    alertThunderTitle: 'Thunderstorms',
    alertWindTitle: 'Strong wind gusts',
    alertRainTitle: 'Heavy rain',
    alertSnowTitle: 'Heavy snowfall',
    alertHoursLabel: 'Hours',
    alertMaxGust: (val) => `Gusts up to ${Math.round(val)} km/h`,
    alertMaxWind: (val) => `Wind up to ${Math.round(val)} km/h`,
    alertMaxPrecip: (val) => `Up to ${val.toFixed(1)} mm/h`,
    alertMaxSnow: (val) => `Up to ${val.toFixed(1)} cm/h`,
    alertDisclaimer:
      'Estimated from Open-Meteo forecast model data for the visible area (00–23h). Hail reflects risk only and does not replace official warnings.',
    summaryBtnTitle: 'Short 4-day outlook',
    summaryBtnAria: 'Open short 4-day weather outlook',
    summaryModalTitle: '4-day outlook',
    summaryListen: 'Listen',
    summaryStop: 'Stop',
    summaryNoVoice: 'No English voice available on this device.',
    summaryNoData: 'Forecast data is still loading.',
    summaryBestDay: (dayLabel) => `Best day for a trip: ${dayLabel}.`,
    summaryCautionDays: (dayLabels) => `Watch for stronger weather: ${dayLabels}.`,
    summaryPart: {
      night: 'overnight',
      morning: 'in the morning',
      afternoon: 'in the afternoon',
      evening: 'in the evening',
      allDay: 'through the day',
    },
    summaryDry: 'Dry weather',
    summarySnow: (total, part) =>
      `snow ${part ? part + ' ' : ''}(~${total} cm total)`,
    summaryRain: (total, part) =>
      `rain ${part ? part + ' ' : ''}(~${total} mm total)`,
    summaryLightRain: (part) =>
      `light rain possible ${part ? part : ''}`.trim(),
    summaryStrongGusts: (val) => `Wind gusts up to ${val} km/h`,
    summaryModWind: (val) => `Wind up to ${val} km/h`,
    summaryCalmWind: 'Light wind',
    summaryTempRange: (min, max) => `${min} to ${max}°C`,
    summaryFooter: 'Generated automatically from Open-Meteo forecast model data.',
    inspect: {
      condition: 'Condition',
      temperature: 'Temperature',
      feelsLike: 'Feels like',
      precipitation: 'Precipitation',
      wind: 'Wind',
      clouds: 'Clouds',
      pressure: 'Pressure',
      snowfall: 'Snowfall',
    },
    layerNames: {
      temperature: 'Temperature',
      precipitation: 'Precipitation',
      clouds: 'Cloud coverage',
      wind: 'Wind speed & dir',
      snowfall: 'Snowfall',
      pressure: 'Atmospheric pressure',
    },
    paletteLabels: {
      blue_red: 'Blue–Red',
      classic: 'Spectrum',
      none: 'Labels only',
    },
    mapStyleLabels: {
      vivid: 'Vivid Day',
      osm: 'OSM Standard',
      topo: 'Topo Terrain',
      satellite: 'Satellite',
      liberty: 'Liberty',
    },
    mapStyleDescs: {
      vivid: 'Bright Google-style roads & terrain',
      osm: 'Detailed streets, trails & POIs',
      topo: 'Contours, peaks & mountain passes',
      satellite: 'Aerial Earth imagery',
      liberty: 'Crisp vector map (OpenFreeMap)',
    },
    modelDescs: {
      icon_seamless: 'DWD blend · 2.2 km Alps (D2→EU)',
      ecmwf_ifs: 'European global physics model',
      icon_d2: 'Ultra high-res Alps & passes (48h)',
      icon_eu: 'DWD high-res Europe (4 days)',
      arpege_europe: 'Météo-France Europe',
      best_match: 'Open-Meteo automatic blend',
      ecmwf_aifs025_single: 'ECMWF AI forecasting system',
      gfs_seamless: 'NOAA global seamless',
    },
    conditions: {
      unknown: 'Unknown',
      clear: 'Clear sky',
      mainlyClear: 'Mainly clear',
      partlyCloudy: 'Partly cloudy',
      overcast: 'Overcast',
      fog: 'Fog',
      drizzle: 'Drizzle',
      rain: 'Rain',
      snow: 'Snow',
      rainShowers: 'Rain showers',
      snowShowers: 'Snow showers',
      thunderstorm: 'Thunderstorm',
      cloudy: 'Cloudy',
    },
  },
};

export function normalizeLang(lang) {
  return SUPPORTED_LANGS.includes(lang) ? lang : DEFAULT_LANG;
}

export function getLocale(lang) {
  return normalizeLang(lang) === 'sl' ? 'sl-SI' : 'en-US';
}

export function t(lang, key, ...args) {
  const dict = TRANSLATIONS[normalizeLang(lang)] || TRANSLATIONS[DEFAULT_LANG];
  const value = dict[key];
  if (typeof value === 'function') return value(...args);
  if (value !== undefined) return value;
  const fallback = TRANSLATIONS.en[key];
  return typeof fallback === 'function' ? fallback(...args) : fallback ?? key;
}

export function getInspectLabel(lang, field) {
  const dict = TRANSLATIONS[normalizeLang(lang)];
  return dict.inspect?.[field] || TRANSLATIONS.en.inspect[field] || field;
}

export function getLayerName(lang, layerId, fallback = '') {
  const dict = TRANSLATIONS[normalizeLang(lang)];
  return dict.layerNames?.[layerId] || fallback || layerId;
}

export function getPaletteLabel(lang, paletteId, fallback = '') {
  const dict = TRANSLATIONS[normalizeLang(lang)];
  return dict.paletteLabels?.[paletteId] || fallback || paletteId;
}

export function getMapStyleLabel(lang, styleId, fallback = '') {
  const dict = TRANSLATIONS[normalizeLang(lang)];
  return dict.mapStyleLabels?.[styleId] || fallback || styleId;
}

export function getMapStyleDesc(lang, styleId, fallback = '') {
  const dict = TRANSLATIONS[normalizeLang(lang)];
  return dict.mapStyleDescs?.[styleId] || fallback || styleId;
}

export function getModelDescription(lang, modelId, fallback = '') {
  const dict = TRANSLATIONS[normalizeLang(lang)];
  return dict.modelDescs?.[modelId] || fallback || modelId;
}

export function getWeatherConditionLabelLocalized(code, lang = DEFAULT_LANG) {
  const c = TRANSLATIONS[normalizeLang(lang)].conditions;
  if (code === null || code === undefined) return c.unknown;
  if (code === 0) return c.clear;
  if (code === 1) return c.mainlyClear;
  if (code === 2) return c.partlyCloudy;
  if (code === 3) return c.overcast;
  if (code === 45 || code === 48) return c.fog;
  if (code >= 51 && code <= 57) return c.drizzle;
  if (code >= 61 && code <= 67) return c.rain;
  if (code >= 71 && code <= 77) return c.snow;
  if (code >= 80 && code <= 82) return c.rainShowers;
  if (code === 85 || code === 86) return c.snowShowers;
  if (code >= 95) return c.thunderstorm;
  return c.cloudy;
}

export function formatHourPartsLocalized(dayDateStr, hourFloat, lang = DEFAULT_LANG) {
  const wholeHour = Math.floor(hourFloat) % 24;
  const mins = Math.floor((hourFloat - Math.floor(hourFloat)) * 60);
  const hh = String(wholeHour).padStart(2, '0');
  const mm = String(Math.floor(mins / 15) * 15).padStart(2, '0');
  const timeLabel = `${hh}:${mm}`;

  if (!dayDateStr) return { dateLabel: '', timeLabel };

  const [y, m, d] = dayDateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const dateLabel = new Intl.DateTimeFormat(getLocale(lang), {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(dt);

  return { dateLabel, timeLabel };
}

export function getLocalizedDayLabels(times, lang = DEFAULT_LANG) {
  const safeLang = normalizeLang(lang);
  const fallbacks = [
    t(safeLang, 'today'),
    t(safeLang, 'tomorrow'),
    t(safeLang, 'dayPlus', 2),
    t(safeLang, 'dayPlus', 3),
  ];
  if (!Array.isArray(times) || times.length < 24) return fallbacks;

  const fmt = new Intl.DateTimeFormat(getLocale(safeLang), {
    weekday: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });

  return [0, 1, 2, 3].map((dayIdx) => {
    const iso = times[dayIdx * 24];
    if (!iso) return fallbacks[dayIdx];
    if (dayIdx === 0) return fallbacks[0];
    if (dayIdx === 1) return fallbacks[1];
    const datePart = iso.slice(0, 10);
    const [y, m, d] = datePart.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    return fmt.format(dt).replace(/,/g, '');
  });
}
