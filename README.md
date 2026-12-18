# WEATHER APP by m4dj

A minimalist, interactive geographical weather map built for exploring regional and route weather conditions—ideal for motorcycle trips, cycling, hiking, and outdoor excursions.

## Overview

Instead of a traditional dashboard of cards and charts, **WEATHER APP by m4dj** keeps a dark-styled cartographic map at the center of the experience, overlaying real meteorological grids directly onto the landscape.

### Key Features

- **Map-First Interface**: Full-viewport interactive Leaflet map defaulting to Nova Gorica, Slovenia (~15 km exploration radius) with the bright daytime OpenStreetMap view active by default, a **Dark / Light** map toggle, custom `+`/`−` zoom controls, and one-tap GPS centering.
- **Location Search**: Real-time city, town, and pass autocomplete via the Open-Meteo Geocoding API, automatically centering and fitting the map to ~15 km around the selected destination.
- **Interactive Forecast Timeline**: Play/pause hourly forecast animation with adjustable playback speed (`0.5×`, `1×`, `2×`), smooth temporal interpolation between hours, and manual scrubbing across **Today**, **Tomorrow**, **Day +2**, and **Day +3**.
- **Visible-Area Daily Min/Max & Feels Like**: Calculates the daily minimum and maximum temperature across all sampled grid points currently visible on the map, alongside real-time **Feels like** (`apparent_temperature`) readouts.
- **Verified Weather Model Selector**: Dynamically probes Open-Meteo to list only models genuinely supported for the visible region and selected forecast horizon (e.g., **ECMWF IFS**, **ECMWF AIFS**, **GFS**, **ICON**, and regional European models such as **ICON-EU**, **ICON-D2**, and **ARPEGE EU** when in range).
- **6 Independent Weather Layers + Selectable Thermal Palette**:
  - **Temperature**: Selectable thermal overlay (**Blue–Red** cold-to-hot default, **Spectrum**, or **Labels only**) + zoom-adaptive numerical labels paired with real-time WMO weather condition icons.
- **Installable PWA**: Includes a Web App Manifest, service worker, and custom high-resolution app icons (`180×180`, `192×192`, `512×512`, and maskable `512×512`) for mobile home screen shortcuts.
  - **Precipitation**: Continuous rain intensity overlay (`mm/h`).
  - **Cloud coverage**: Translucent cloud veil (`%`).
  - **Wind speed & direction**: Directional flow arrows and speed readouts (`km/h`).
  - **Snowfall**: Snow intensity visualization (`cm/h`).
  - **Atmospheric pressure**: Real-time Marching Squares isobar contours (`hPa`).
- **Coordinate Inspection**: Click or tap anywhere on the map to inspect exact interpolated weather metrics at that coordinate.

## Technologies

- **HTML5, CSS3, Vanilla JavaScript (ES Modules)** — zero backend, zero database, zero authentication.
- **[Leaflet.js](https://leafletjs.com/)** — interactive pan/zoom mapping and custom canvas/marker overlays.
- **HTML5 Canvas** — bilinear spatial interpolation and Marching Squares isobar contouring.

## Data Sources & Attribution

- **Weather Forecast Data**: [Open-Meteo Weather Forecast API](https://open-meteo.com/en/docs)
- **Location Geocoding**: [Open-Meteo Geocoding API](https://open-meteo.com/en/docs/geocoding-api)
- **Base Map Tiles**: [OpenStreetMap](https://www.openstreetmap.org/copyright) (`© OpenStreetMap contributors`)

## Project Structure

```text
├── index.html          # Main static entry point
├── style.css           # Dark cartographic HUD & responsive styles
├── app.js              # Application orchestrator & timeline animation loop
├── js/
│   ├── api.js          # Open-Meteo forecast, geocoding, model probing & caching
│   ├── grid.js         # Geographical sampling grid & spatio-temporal interpolation
│   ├── layers.js       # Canvas & vector renderer for all 6 weather layers
│   └── ui.js           # Controls, menus, legends & search autocomplete UI
└── README.md
```

## Deploying to GitHub Pages

This is a static client-side web application with no server-side dependencies.

1. Push the repository contents (`index.html`, `style.css`, `app.js`, and `js/`) to your GitHub repository.
2. Open **Settings → Pages** in your GitHub repository.
3. Under **Build and deployment → Source**, choose **Deploy from a branch**.
4. Select your main branch (e.g. `main`) and `/ (root)` folder, then click **Save**.
5. Once published, open the generated `https://<username>.github.io/<repo>/` URL.

*(If building with Vite, run `npm run build` and deploy the generated `dist/` directory.)*
