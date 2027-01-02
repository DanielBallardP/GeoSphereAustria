# KlimaAtlas 3D Österreich — Phase 4 Roadmap Specification ("Scientific Precision, Live Warnings & Public Operations")

> **Status:** Proposed / Backlog Specification (follows completed Phases 1–3, PRs #1–#26)  
> **Baseline:** Commit `cf9a89e` (*KlimaAtlas 3D Österreich*: Citizen Mode, `de-AT` default, Light/Dark themes, 2,118 Austrian *Gemeinden* + PLZ, real ~1 km Austria DEM, 144 official EAWS Alpine micro-regions, ÖKS26-ready gridded cube reader, Climate Analogs, daily norm context, and dynamic Open Graph share cards)  
> **Goal:** Upgrade remaining stylized overlays to authentic official Austrian CC BY 4.0 datasets, add real-time GeoSphere Austria weather warning feeds and station hydrograph/temperature history charts, self-host high-resolution BEV 10m ALS-DGM terrain for zero-third-party DSGVO compliance, and harden public production operations.

---

## Phase 4 Delivery Roadmap (6 Modular Milestones)

| Step | Proposed Branch | Title | Primary Outcome |
| :--- | :--- | :--- | :--- |
| **4.1** | `feat/phase4-1-live-warnings-anomalies` | **Live GeoSphere Weather Warnings (CAP) & Real-Time Station Anomaly Map** | Surfaces official real-time heat, storm, heavy rain, wind, and snow warnings by *Bezirk* / *Gemeinde* plus a nationwide live TAWES `Δ vs. 1991–2020` daily anomaly overlay. |
| **4.2** | `feat/phase4-2-official-ogd-vectors` | **Authentic Official Austrian Geodata Polygons (ÖGG GI5, WISA, BFW eBOD, HORA)** | Replaces remaining schematic 4–6 vertex polygons with authentic CC BY 4.0 outlines stored in PostGIS + Cloudflare R2 PMTiles, upgrading layer badges to `Offizielle Geodaten`. |
| **4.3** | `feat/phase4-3-live-cog-oeks26-ops` | **Automated 1 km GeoSphere COG & ÖKS26 CMIP6 Production Pipeline** | Runs scheduled daily/monthly ingestion of SPARTACUS/WINFORE/SNOWGRID COGs + full ÖKS26 (CMIP6 / EURO-CORDEX) cubes into TiTiler + `SCENARIO_CUBE_PATH`. |
| **4.4** | `feat/phase4-4-bev-10m-privacy-tiles` | **Self-Hosted BEV 10m ALS-DGM Terrain & Privacy-First EU Tile Proxy** | Eliminates browser calls to `s3.amazonaws.com` (AWS Terrarium), improves 3D Alpine cliff/valley relief to 10 m precision, and tightens DSGVO privacy posture. |
| **4.5** | `feat/phase4-5-state-hydro-sparklines` | **Expanded Native Bundesländer Hydrography & Live Station Time-Series Charts** | Adds native state connectors for Salzburg, Steiermark, NÖ, and Vorarlberg plus interactive 7d/30d ECharts hydrographs & temperature charts when clicking any live station. |
| **4.6** | `feat/phase4-6-a11y-pdf-prod-launch` | **WCAG 2.1 AA Accessibility, Printable *Gemeinde* PDF Reports & Production Launch** | Delivers colorblind-safe palettes, keyboard/screen-reader table fallback, 1-page PDF climate briefs for schools & *Gemeinderäte*, PNG OG cards, and Hetzner/Cloudflare observability. |

---

## Detailed Improvement Specifications

### 4.1 — Live GeoSphere Austria Weather Warnings (CAP) & Real-Time Anomaly Telemetry
* **Motivation:** Citizens checking their hometown today care both about long-term `2050/2085` climate trends and immediate acute weather hazards (heatwaves, severe thunderstorms, heavy rainfall, föhn storms, freezing rain).
* **Data Sources (CC BY 4.0):**
  * GeoSphere Austria Warnings API / MeteoAlarm Common Alerting Protocol (CAP XML / GeoJSON, `warnungen.zamg.at` / `dataset.api.hub.geosphere.at`).
  * Live 10-minute GeoSphere TAWES station telemetry (`temp_air_c`, `precip_mm`, `wind_speed_ms`, `snow_depth_cm`).
* **Concrete Tasks:**
  1. Add `GeoSphereWarningsConnector` (`backend/app/ingestion/geosphere/warnings.py`) polling active Austrian warnings every 5–10 minutes with circuit-breaker backoff.
  2. Map warning polygons / EMMA region codes onto Austria's 117 *Bezirke* and expose `GET /api/v1/warnings/active` (`Cache-Control: public, no-cache, s-maxage=60`).
  3. Surface active local warning banners (Yellow / Orange / Red) cleanly inside `CitizenModePanel` and `InspectorPanel` with direct attribution and link to `warnungen.zamg.at`.
  4. Add a **"Heute vs. Norm (1991–2020)"** live station anomaly overlay coloring all ~288 TAWES stations by `daily_anomaly_c` (using `estimate_daily_climate_norm_c` or exact SPARTACUS station normals).

---

### 4.2 — Authentic Official Austrian Geodata Polygons (ÖGG GI5, WISA, BFW eBOD, HORA)
* **Motivation:** Phase 2.4 bundled authentic BEV/Statistik Austria *Bundesländer* & *Bezirke* boundaries, and Phase 3.3a bundled 144 authentic EAWS Alpine micro-regions + a real ~1 km Austria DEM. Four vector overlays still use simplified regional polygons (`glaciers_gi5`, `groundwater` WISA basins, `soil_retention` eBOD zones, `hora_flood` river corridors) and are honestly flagged as `Klimamodell`.
* **Data Sources (CC BY 4.0):**
  * **ÖGG Austrian Glacier Inventories GI1–GI5 (1969–2023):** Official glacier outline shapefiles from PANGAEA (ÖAW / Univ. Innsbruck).
  * **WISA / Umweltbundesamt Groundwater Bodies (1:50k):** Official porous & karst *Grundwasserkörper* boundaries (`wasser.umweltbundesamt.at` / `data.gv.at`).
  * **BFW eBOD Digital Soil Map (`bodenkarte.at`):** Aggregated usable field capacity (`nFK`) & soil drought risk polygons/tiles.
  * **BMLUK HORA Flood Zones (`hora.gv.at`):** Official HQ30/HQ100/HQ300 WMS/WFS flood inundation layers (retaining the non-legal educational disclaimer).
* **Concrete Tasks:**
  1. Build reproducible pipelines in `pipelines/` converting official shapefiles/GeoPackages into simplified PostGIS tables + Cloudflare R2 **PMTiles** (`glaciers_gi1_gi5.pmtiles`, `wisa_aquifers.pmtiles`, `ebod_soils.pmtiles`).
  2. Add `pmtiles` protocol support in MapLibre GL JS (`frontend/src/map/styleBuilder.ts`) so high-vertex polygons stream at 60 FPS with minimal payload size.
  3. Automatically upgrade each layer's 3-tier provenance badge in `layerStore.ts` from `Klimamodell` → `Offiz. Geodaten` once its authentic vector source is active (for historical/live slices).

---

### 4.3 — Automated 1 km GeoSphere COG & ÖKS26 (CMIP6 / EURO-CORDEX) Production Pipeline
* **Motivation:** Phase 3.3b built the pluggable `cube_reader.py` (`Schema 2.0-oeks26`), TiTiler COG URL builder, and automatic provenance upgrade. Phase 4.3 operationalizes live external datasets into that pipeline.
* **Concrete Tasks:**
  1. Add an automated scheduled job (GitHub Actions workflow or Hetzner systemd timer) running `pipelines/ingest_geosphere_grids.py` + `pipelines/build_geosphere_cogs.py` to publish daily SPARTACUS / WINFORE / SNOWGRID 1 km COGs to Cloudflare R2 and expose them via `GEOSPHERE_COG_BASE_URL` + TiTiler.
  2. Once **ÖKS26 (CMIP6 / EURO-CORDEX)** 1 km ensembles are published by CCCA / GeoSphere Austria, compile them via `pipelines/ingest_climate_scenarios.py --generation oeks26` into `scenarios_1km.zarr` (and/or compact JSON cube) and mount via `SCENARIO_CUBE_PATH`.
  3. Replace the remaining fallback climate surface grid with direct COG/Zarr reads, enabling true sub-valley regional precipitation and SPEI patterns across all 4 GWL pathways.
  4. Extend `raster_renderer.py` to read directly from the active `cube_reader` / COG store so even dynamic fallback PNGs reflect ÖKS26 ensembles seamlessly.

---

### 4.4 — Self-Hosted BEV 10m ALS-DGM Terrain & Privacy-First EU Tile Proxy
* **Motivation:** Currently the frontend fetches 3D terrain elevation tiles directly from `s3.amazonaws.com` (AWS Mapzen Terrarium) and basemaps from `mapsneu.wien.gv.at`, which must be disclosed under GDPR Art. 13 and caps 3D terrain resolution at ~30 m SRTM/EU-DEM.
* **Concrete Tasks:**
  1. Execute `pipelines/build_bev_terrain.py` against Austria's official **BEV 10m ALS-DGM** (blended cleanly with Copernicus GLO-30 across neighboring border regions) and upload Terrarium RGB tiles (`z0–z14`) to an EU-region Cloudflare R2 bucket.
  2. Configure `BEV_TERRAIN_TILES_URL` in production so the browser never contacts `s3.amazonaws.com` — sharpening 3D Alpine peaks, gorges, and ski valleys dramatically while simplifying DSGVO compliance.
  3. Optional: add a lightweight EU caching proxy in `deploy/Caddyfile` for `basemap.at` tiles (respecting CC BY 4.0 caching rules) to keep all browser requests first-party and improve mobile tile latency.
  4. Upgrade `backend/app/data/austria_dem_1km.bin` to a 500 m BEV ALS-DGM sample grid for even tighter municipality elevation accuracy.

---

### 4.5 — Expanded Native Bundesländer Hydrography & Live Station Time-Series Charts
* **Motivation:** All 9 Bundesländer are already covered via `ehyd_national` WFS plus native connectors for OÖ, Tirol, and Kärnten (~1,182 live stations). Adding native high-frequency connectors for the remaining states and interactive station history charts completes Austria's hydrological digital twin.
* **Concrete Tasks:**
  1. Add native OGD hydrography connectors for **Salzburg** (`salzburg.gv.at`), **Steiermark** (`wasserwirtschaft.steiermark.at`), **Niederösterreich** (`noel.gv.at`), and **Vorarlberg** (`vowis.vorarlberg.at`) with HZB-ID deduplication against `ehyd_national`.
  2. Enable TimescaleDB continuous aggregates (`1h`, `1d`) in PostgreSQL for long-term station history retention (30-day rolling high-frequency + multi-year daily archive).
  3. Wire click-on-station in `AustriaMap3D.tsx` to open a compact **Live Station Drawer** rendering an interactive Apache ECharts **7-day / 30-day hydrograph** (river discharge `Q m³/s` + `HQ1/HQ10` threshold lines, groundwater level `m ü. A.` vs. monthly percentiles, or TAWES temperature + precipitation bars) backed by `GET /api/v1/stations/{station_id}/series`.

---

### 4.6 — WCAG 2.1 AA Accessibility, Printable *Gemeinde* PDF Reports & Production Launch
* **Motivation:** Making **KlimaAtlas 3D Österreich** genuinely usable in Austrian schools, municipal councils (*Gemeinderäte*), newsrooms, and by citizens with visual or motor impairments — and running it reliably in production at ~€20–35/month.
* **Concrete Tasks:**
  1. **Accessibility (WCAG 2.1 AA):**
     * Add a **Colorblind-Safe Palette Toggle** (*Farbenblind-Modus*, e.g. Viridis / Cividis / Okabe-Ito ramps) across `raster_renderer.py`, `deckLayerFactory.ts`, and `ClimateLegend.tsx`.
     * Add a keyboard-accessible **"Tabellenansicht" (Data Table View)** for screen-reader users summarizing regional & municipality KPIs without requiring WebGL2 canvas interaction.
     * Audit focus rings, ARIA landmarks, and contrast ratios across both Light and Dark themes.
  2. **Printable 1-Page *Gemeinde-Klimabericht* (PDF / Print View):**
     * Add a clean `@media print` / server-generated 1-page summary sheet for any Austrian municipality (*Hitzetage, Frosttage, Schneetage, 0 °C-Grenze, Trockenheit, Klimazwilling-Stadt, 1961–2100 Verlauf, CC BY 4.0 Quellen*) tailored for teachers, students, and local mayors.
  3. **Raster PNG Open Graph Social Cards:**
     * Upgrade `GET /api/v1/share/og-card.png` (rendering the existing SVG to PNG via lightweight `cairosvg` / `resvg-py` or headless build worker) because WhatsApp, Signal, and iMessage require PNG/JPEG rather than SVG for inline `og:image` previews.
  4. **Production Deployment & Automated QA:**
     * Deploy to Hetzner CX22 + Docker Compose + Caddy + Cloudflare R2 following `deploy/DEPLOYMENT.md`, with `AUTO_SYNC_ENABLED=true`, `ADMIN_API_TOKEN`, `VITE_IMPRESSUM_*`, and Cloudflare edge caching on `GET /api/v1/layers/*`.
     * Add a CI Playwright E2E smoke test suite covering Desktop (`1440×900`) and Mobile (`390×844`) Citizen Mode, PLZ search, Light/Dark themes, and zero console/network errors.
     * Add Uptime Kuma / Prometheus health checks monitoring `/health` and `/api/v1/system/status` circuit-breaker states.

---

## Suggested Execution Priority

1. **Immediate Pre-Public Polish (Quick Wins):** **4.6.3** (PNG Open Graph cards for WhatsApp/Signal) + **4.6.4** (Production Hetzner/Cloudflare rollout with `AUTO_SYNC_ENABLED=true`).
2. **Highest Citizen Value:** **4.1** (Live GeoSphere CAP warnings) + **4.5.3** (Click-on-station 7d/30d ECharts hydrographs).
3. **Highest Scientific & Legal Fidelity:** **4.2** (Authentic ÖGG GI5 / WISA / eBOD polygons) + **4.4** (Self-hosted BEV 10m ALS-DGM terrain removing `s3.amazonaws.com`) + **4.3** (Live 1 km COGs & ÖKS26 CMIP6 ensembles as published).
