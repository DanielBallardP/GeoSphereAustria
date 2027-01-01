# GeoSphereAustria â€” Detailed Sub-Task Specifications & PR Roadmap

> **Companion to:** [high-level-spec.md](./high-level-spec.md)  
> **Delivery Model:** 10 self-contained, reviewable Pull Requests across 5 Phases. Every PR produces a running, visually or API-verifiable increment with automated tests and a concrete review checklist.

---

## Roadmap Overview

```mermaid
flowchart LR
    P0["Phase 0: Foundation<br/>PR #1 Bootstrap"] --> P1["Phase 1: 3D Austria<br/>PR #2 3D Terrain & Basemaps"]
    P1 --> P2A["Phase 2: Live & Archive Data<br/>PR #3 GeoSphere Hub ETL"]
    P1 --> P2B["Phase 2: Hydro Mesh<br/>PR #4 eHYD & LÃ¤nder GW"]
    P2A --> P3["Phase 3: Visual Twin<br/>PR #5 GPU Climate Layers"]
    P2B --> P3
    P3 --> P4A["Phase 4: Time & Future<br/>PR #6 Unified Time Slider"]
    P4A --> P4B["Phase 4: Climate Scenarios<br/>PR #7 Extrapolation Engine"]
    P4B --> P5A["Phase 5: Deep Analytics & Polish<br/>PR #8 Drill-Down Inspector"]
    P5A --> P5B["PR #9 BEV 10m/1m DEM & Soils/HORA"]
    P5B --> P5C["PR #10 Live Ops, Perf & Deploy"]
```

---

## Phase 0 â€” Foundation & Engineering Harness

### Sub-Task 1 (PR #1): Repository Bootstrap, Local Stack & Attribution Framework
**Goal:** Establish a clean monorepo, reproducible Docker Compose environment, CI pipeline, OpenAPI contract scaffolding, and Austrian OGD attribution registry.

#### Detailed Specification
- **Monorepo Layout:** Initialize `frontend/` (Vite + React 19 + TypeScript + Tailwind v4), `backend/` (API + ingestion + modeling modules), `pipelines/`, `docs/specs/`.
- **Local Infrastructure (`docker-compose.yml`):**
  - `postgres` (`timescale/timescaledb-ha:pg16` with PostGIS enabled)
  - `minio` (S3-compatible bucket `geosphere-austria` with pre-provisioned prefixes `zarr/`, `cog/`, `pmtiles/`, `terrain/`)
  - `titiler` (dynamic COG/Zarr tile server connected to MinIO)
  - `api` (backend service with `/health`, `/api/v1/sources`, OpenAPI docs)
  - `frontend` (Vite dev server with proxy to `/api` and `/tiles`)
- **Attribution & Data Source Registry (`sources.yaml`):** Machine-readable registry of every Austrian open data source (name, provider, URL, license `CC BY 4.0`, update cadence, spatial/temporal resolution, attribution string) served via `GET /api/v1/sources`.
- **CI Workflows (`.github/workflows/ci.yml`):** Lint + typecheck + unit tests for frontend (`vitest`, `eslint`, `tsc`) and backend (`pytest`/`ruff` or `mvn test` depending on Option A/B), plus Docker build check.

#### Acceptance Criteria & PR Review Check
- `docker compose up` starts all services cleanly with green health checks.
- Frontend renders placeholder shell displaying active system health and dynamic CC BY 4.0 attribution modal.
- CI passes on PR #1.

---

## Phase 1 â€” Interactive 3D Topographic Austria

### Sub-Task 2 (PR #2): 3D Topographic Map of Austria, Basemaps & Navigation
**Goal:** Deliver a fluid 60 FPS 3D topographic model of Austria in the browser with official Austrian basemaps, elevation exaggeration, Austrian administrative boundaries, and instant place navigation.

#### Detailed Specification
- **3D Engine (`frontend/src/map/`):**
  - Initialize **MapLibre GL JS v5** bounded cleanly around Austria (`bbox: [9.3, 46.3, 17.3, 49.1]` with soft outer padding for Alpine context).
  - **Terrain Source (Phase 1 Fast Start):** Configure AWS Mapzen Terrarium (`raster-dem`, `encoding: "terrarium"`, `maxzoom: 15`) with configurable `exaggeration` slider (`1.0x` to `3.0x`, default `1.5x` for dramatic Alpine legibility) and atmospheric sky/fog styling. *(Swappable via config flag to BEV ALS-DGM in PR #9.)*
  - **Official Austrian Basemap Switcher (`basemap.at` WMTS):**
    - *Orthophoto 30cm* (`bmaporthofoto30cm`) â€” photorealistic Alpine texture
    - *GelÃ¤nde / LiDAR Relief* (`bmapgelaende`) â€” crisp 1 m hillshade ideal underneath semi-transparent climate overlays
    - *Dark Scientific* (custom muted dark vector/grey style derived from `bmapgrau` / OpenFreeMap) â€” default high-contrast canvas for glowing climate data layers
- **Austrian Boundaries & Regions (PMTiles Pipeline):**
  - Script in `pipelines/build_admin_pmtiles.py` ingesting **BEV Verwaltungsgrenzen (VGD)** -> `austria_admin.pmtiles` containing National border (masking outside Austria with subtle dim vignette), 9 *BundeslÃ¤nder*, 94 *Bezirke*, and ~2,093 *Gemeinden*.
- **3D Camera & HUD Controls:**
  - Smooth 3D fly-to presets (*Whole Austria*, *GroÃŸglockner / Pasterze*, *Dachstein / Salzkammergut*, *Welser Heide & Grieskirchen*, *Neusiedler See*, *Vienna Basin*).
  - Live cursor telemetry bar: Lat/Lon (`WGS84`), Elevation (`m Ã¼. A.` sampled from terrain), and current zoom/pitch/bearing.
  - Austrian place search box (fuzzy search over bundled BEV *Gemeinden* + notable Alpine peaks/lakes/rivers JSON index).

#### Acceptance Criteria & PR Review Check
- Smooth 3D orbiting around the Austrian Alps (GroÃŸglockner, Dachstein, Inntal) at >= 50 FPS.
- Switching basemaps (`Orthophoto`, `GelÃ¤nde`, `Dark Scientific`) and terrain exaggeration works without flickering.
- Cursor accurately reports coordinates and elevation (`m Ã¼. A.`) anywhere in Austria.

---

## Phase 2 â€” Real-Time & Historical Austrian Open Data Ingestion

### Sub-Task 3 (PR #3): GeoSphere Austria Data Hub Ingestion (Live + Historical Grids)
**Goal:** Build resilient, automated connectors to the official GeoSphere Austria Data Hub API v1 (`dataset.api.hub.geosphere.at/v1`) covering stations, live hourly weather, historical climate, snowpack, and aridity/drought indices.

#### Detailed Specification
- **Database Schema (PostGIS + TimescaleDB):**
  - `stations` table: `station_id (PK)`, `provider` (`geosphere_tawes`, `ehyd`, `hydro_ooe`, ...), `external_id`, `name`, `bundesland`, `elevation_m`, `geom (GEOMETRY(Point, 4326))`, `parameters (JSONB)`, `is_active`, `metadata (JSONB)`.
  - `observations` hypertable (partitioned by `observed_at`, compressed after 7 days): `(station_id, observed_at, parameter_code, value, unit, quality_flag, provenance_tier)`.
  - Standardized canonical parameter taxonomy:
    - `temp_air_c`, `temp_min_c`, `temp_max_c`, `precip_mm`, `snow_depth_cm`, `swe_mm`, `wind_speed_ms`, `wind_dir_deg`, `humidity_pct`, `solar_rad_wm2`, `et0_mm`, `spei_3m`, `spei_12m`, `gw_level_m_asl`, `gw_depth_m`, `river_level_cm`, `discharge_m3s`.
- **GeoSphere Connectors (`backend/ingestion/geosphere/`):**
  1. **TAWES Live Collector (`tawes-v1-10min`):** Polls metadata + latest 10-min observations for all ~280 Austrian stations, upserts into `stations` & `observations`.
  2. **INCA Hourly Grid Collector (`inca-v1-1h-1km`):** Fetches rolling 48-hour hourly 1 km NetCDF grids (T2M, RR, UU/VV wind, RH2M), reprojects/aligns to canonical Austrian grid, appends to Zarr store (`s3://geosphere-austria/zarr/inca_hourly.zarr`).
  3. **SPARTACUS Archive ETL (`spartacus-v2-1d-1km` / monthly / yearly):** Backfills 1961â€“present monthly/annual climate grids (`TM`, `TX`, `TN`, `RR`, `SA`) plus 1991â€“2020 climatological normal reference grids into `spartacus_monthly.zarr` & `spartacus_annual.zarr`.
  4. **WINFORE Aridity/Drought ETL (`winfore-v2-1d-1km`):** Ingests potential evapotranspiration ($ET_0$), climatic water balance, and **SPEI** drought indices (3-month agricultural & 12-month hydrological drought) into `winfore_monthly.zarr`.
  5. **SNOWGRID-CL v2 ETL (`snowgrid_cl-v2-1d-1km`):** Ingests historical & current snow depth and Snow Water Equivalent (SWE) into `snowgrid_monthly.zarr`.
- **API Endpoints:**
  - `GET /api/v1/stations?provider=...&parameter=...&bbox=...` (GeoJSON FeatureCollection with latest reading)
  - `GET /api/v1/stations/{station_id}/series?parameter=...&from=...&to=...&agg=1h|1d|1M`
  - `GET /api/v1/ingestion/status` (per-source last sync, row count, error state)

#### Acceptance Criteria & PR Review Check
- Live TAWES stations appear with real-time Austrian readings in DB & API; unit tests mock GeoSphere API responses + integration smoke test against live API.
- Zarr stores created in MinIO with verified bounding box alignment over Austria and valid TiTiler tile rendering preview.
- Ingestion handles API rate limits (`429`) and partial outages with exponential backoff and structured logging.

---

### Sub-Task 4 (PR #4): Federal & State Hydrography & Groundwater Connector Mesh
**Goal:** Integrate Austrian groundwater levels (*Grundwasserspiegel*) and surface water gauges nationwide by unifying **eHYD**, **WISA groundwater bodies**, and live provincial feeds starting with **`hydro.ooe.gv.at`**, **Tirol**, and **KÃ¤rnten**, with a pluggable adapter interface for all 9 *BundeslÃ¤nder*.

#### Detailed Specification
- **WISA Spatial Polygons Pipeline (`pipelines/build_hydro_pmtiles.py`):**
  - Download WISA *GrundwasserkÃ¶rper* (porous vs. karst/fractured attribute) and *Einzugsgebiete* (catchments) from `data.gv.at` / INSPIRE.
  - Store geometries in PostGIS (`groundwater_bodies`, `catchments`) AND compile to `austria_hydro.pmtiles` for crisp vector rendering.
- **Pluggable Hydro Adapter Architecture (`backend/ingestion/hydro/`):**
  - Abstract base class `HydroProviderAdapter` with `sync_stations()` and `sync_observations(since)`.
  - **Adapter 1 â€” eHYD National Backbone (`ehyd.gv.at` / `data.gv.at`):** Ingests canonical HZB station registry, long-term monthly historical groundwater time series (computing 1991â€“2020 seasonal percentiles P10/P25/P50/P75/P90 per well!), and national *Aktuelle PegelstÃ¤nde / Grundwasser Aktuell* feeds.
  - **Adapter 2 â€” Upper Austria (`hydro.ooe.gv.at`):** Dedicated live OGD JSON/CSV collector for OÃ– groundwater wells (e.g., Welser Heide, Eferdinger Becken, Machland), rivers (Donau, Traun, Enns, Inn), and precipitation gauges.
  - **Adapter 3 â€” Tyrol (`hydro.tirol.gv.at`) & Carinthia (OGD JSON):** Live Alpine river discharge, lake levels, and groundwater wells.
  - **Adapter 4 â€” Remaining 6 BundeslÃ¤nder (NÃ–, Stmk, Sbg, Vbg, Bgld, Wien):** Wired via eHYD aggregated feeds + state-specific OGD JSON/CSV overrides where available.
- **Groundwater Anomaly & Aquifer Aggregation Engine:**
  - For every well with historical baseline, compute live **Groundwater Status Index** (current percentile rank vs. same calendar month over 1991â€“2020: *Very Low <P10*, *Low P10â€“P25*, *Normal P25â€“P75*, *High P75â€“P90*, *Very High >P90*) plus anomaly in cm.
  - Aggregate station anomalies per **WISA Porous Groundwater Body** (inverse-distance weighted within aquifer polygon boundaries â€” never interpolating across Alpine rock divides!).

#### Acceptance Criteria & PR Review Check
- `GET /api/v1/hydro/groundwater-bodies?date=...` returns all Austrian groundwater bodies with computed live/historical status index, station count, and mean anomaly.
- `hydro.ooe.gv.at` live stations sync and reconcile seamlessly with eHYD HZB IDs without duplicates.
- Automated tests verify percentile calculation, unit conversion (`m Ã¼. A.` vs *Flurabstand* `m u. GOK`), and missing-data handling.

---

## Phase 3 â€” GPU Climate Visualization & Interactive 3D Overlays

### Sub-Task 5 (PR #5): GPU Climate Layer Engine & 3D Thematic Overlays
**Goal:** Render high-performance, visually compelling climate and hydrological data layers draped smoothly onto Austria's 3D terrain using **deck.gl** interleaved with MapLibre GL JS.

#### Detailed Specification
- **Layer Architecture (`frontend/src/layers/`):**
  - Standardized `ClimateLayerDefinition` registry (id, title, unit, colorRamp, legendTicks, provenanceBadge, opacity, blendMode, supportedTimeDomains).
- **Implemented Thematic Layers:**
  1. **Temperature & Temperature Anomaly (Â°C / Î”Â°C):** Dynamic Zarr/TiTiler raster tiles rendered via custom WebGL2 shader supporting **real-time elevation lapse-rate refinement** using the DEM tile height difference so Alpine valleys and ridges stay sharp at high zoom!
  2. **Precipitation (mm/h, mm/month, % anomaly):** Blue-to-violet perceptual color scale (`cmocean` / Viridis-family colorblind-safe ramps) with subtle animated precipitation intensity shimmer in live INCA mode.
  3. **Groundwater Levels (*Grundwasserspiegel*):** Dual-level visualization:
     - Zoomed out: Semi-transparent colored **WISA Porous Groundwater Body** polygons showing aquifer stress/surplus percentile.
     - Zoomed in: 3D vertical column/well markers (`deck.gl ColumnLayer`) at individual monitoring wells colored by status percentile, height scaled by anomaly magnitude.
  4. **Aridity & Drought (SPEI-3 / SPEI-12 & Climatic Water Balance):** Diverging brown-amber-white-teal palette showing agricultural & hydrological drought hotspots (e.g., Marchfeld, Seewinkel, Weinviertel, southern basins).
  5. **Snow Cover & Snowline (SNOWGRID SWE & 0 Â°C Isotherm):** Crisp translucent snow-depth overlay + glowing contour line highlighting the live/historical **snowline altitude** wrapping around 3D mountain flanks.
  6. **Austrian Glaciers (GI1â€“GI5):** Crisp cyan-white glacier polygons from the Austrian Glacier Inventory draped onto the 3D Alps, allowing visual toggle of 1969 vs. 1998 vs. 2015 vs. 2023 outlines.
- **UI Layer Stack & Dynamic Legend:**
  - Collapsible left-hand Layer Drawer with drag-reorder, opacity sliders, color-ramp legend bar, and explicit provenance pill (`Observed`, `Reanalysis`, `Projected`, `Modeled`).

#### Acceptance Criteria & PR Review Check
- All 6 thematic layers render cleanly draped over 3D Alpine terrain without Z-fighting or visual tearing.
- Color scales are perceptually uniform and colorblind-safe with accurate units and legends.
- Frame rate stays >= 45â€“60 FPS with 2 active raster layers + station markers during 3D terrain orbit.

---

## Phase 4 â€” Temporal Engine & Climate Scenario Extrapolation

### Sub-Task 6 (PR #6): Unified Time Slider & Temporal Playback Engine
**Goal:** Enable smooth, continuous navigation across decades of historical archives, live observations, and future projections with multi-resolution granularity and split-screen comparison.

#### Detailed Specification
- **Unified Timeline State (`frontend/src/store/timeStore.ts`):**
  - Supports three seamless zones on one interactive scrubber bar:
    - **Historical Archive** (`1961-01` -> `Yesterday`, monthly/annual from SPARTACUS/WINFORE/SNOWGRID/eHYD; optional deep-past toggle back to `1800` for HISTALP regional averages)
    - **Live Window** (`Now - 48h` -> `Now + 48h`, hourly from INCA/TAWES/Hydro OÃ–/AROME, with pulsing *"LIVE"* button to snap to current state)
    - **Future Projection** (`2026` -> `2100`, seasonal/annual/decadal slices linked to selected climate scenario)
- **Performance & Prefetching:**
  - Debounced tile request cancellation + intelligent 2-step ahead tile prefetching during Play animation (`Play / Pause`, `0.5x / 1x / 2x / 5x` speed).
  - Temporal interpolation in GPU shader between adjacent monthly/annual raster frames for smooth visual transitions when scrubbing.
- **Comparison Mode (Swipe / Delta):**
  - **Swipe Curtain:** Vertical split-screen comparing two timestamps or two scenarios (e.g., *1991â€“2020 Baseline* on left vs. *2070 at +3 Â°C* on right).
  - **Anomaly / Delta Mode Toggle:** Switch between absolute values (e.g., `14.2 Â°C`) and change relative to `1991â€“2020` reference period (`+3.4 Â°C`).

#### Acceptance Criteria & PR Review Check
- Dragging the time slider from 1961 through Live to 2090 smoothly updates active terrain overlays, glacier outlines, and station markers without memory leaks.
- Clicking *"LIVE"* snaps to the latest ingested Austrian state and displays exact sync timestamps.
- Split-screen swipe comparison renders smoothly in 3D with synchronized cameras.

---

### Sub-Task 7 (PR #7): Climate Scenario & Extrapolation Engine (*KlimaverÃ¤nderungsprognosen*)
**Goal:** Ingest bias-corrected Austrian climate projection ensembles (Ã–KS15 / CCCA / EURO-CORDEX calibrated to APCC AAR2) and compute elevation-aware future projections for temperature, precipitation, aridity (SPEI), snowline, glacier retreat, and modeled groundwater stress.

#### Detailed Specification
- **Scenario Ingestion Pipeline (`pipelines/ingest_climate_scenarios.py`):**
  - Download & process open **Ã–KS15** 1 km bias-corrected EURO-CORDEX ensemble statistics (P10, P50 median, P90) from CCCA Data Centre / GeoSphere THREDDS for RCP4.5 and RCP8.5 (plus RCP2.6 / CMIP6 SSP calibration metadata per APCC AAR2).
  - Precompute standardized **Global Warming Level (GWL)** lookup cubes (`+1.5 Â°C`, `+2.0 Â°C`, `+3.0 Â°C`, `+4.0 Â°C` above pre-industrial, applying Austrian warming amplification & `klimaszenarien.at` time-shift correction) stored as `s3://geosphere-austria/zarr/scenarios_1km.zarr`.
- **Scenario Selection Matrix in UI:**
  - **Warming-Level Presets (Primary â€” scientifically clearest):**
    - `+1.5 Â°C` (Paris Aspirational / SSP1-1.9)
    - `+2.0 Â°C` (Paris Limit / SSP1-2.6)
    - `+3.0 Â°C` (Current Global Trajectory / SSP2-4.5â€“RCP4.5 late century)
    - `+4.0 Â°C` (High-Emissions Pathway / RCP8.5â€“SSP5-8.5)
  - **Uncertainty Selector:** Toggle `P10 (Optimistic Ensemble)`, `P50 (Ensemble Median)`, `P90 (High-Impact Ensemble)`.
  - **Seasonal Filter:** Annual Mean, Winter (DJF), Spring (MAM), Summer (JJA), Autumn (SON) â€” essential because Austrian climate change shows strongly divergent winter (wetter, higher snowline) vs. summer (hotter, drier east/south) patterns!
- **Coupled Austrian Impact Extrapolators (`backend/modeling/`):**
  1. **Aridity / SPEI Extrapolator:** Combines projected seasonal $P$ and $T$ deltas via calibrated Hargreaves/Penman-Monteith $ET_0$ to compute projected climatic water balance and drought frequency shifts across all 1 km cells.
  2. **Alpine Snowline & Glacier Retreat Model:** Computes projected snow-cover days, SWE loss, and ELA-driven glacier polygon thinning/retreat from the GI5 baseline (demonstrating near-total Austrian glacier loss above +2.5â€“3.0 Â°C).
  3. **Groundwater Stress Response Model:** Fits a transparent, regularized ridge/GAM regression per WISA porous aquifer linking historical 30-year eHYD groundwater anomalies to lagged WINFORE water balance ($P - ET_0$) and winter SWE snowmelt storage. Outputs projected aquifer anomaly (cm & stress class) with documented $R^2$ / RMSE model fit metrics visible to the user!
- **Scientific Methodology Drawer:** Built-in transparent documentation modal explaining the exact data sources, Ã–KS15/AAR2 calibration notes, and model error bounds.

#### Acceptance Criteria & PR Review Check
- Selecting `+1.5 Â°C` vs `+4.0 Â°C` visibly shifts Alpine snowlines upward, shrinks GI5 glacier extents, deepens eastern/southern aridity (Marchfeld, Burgenland, Styria), and shifts modeled aquifer stress in dry basins.
- Every modeled projection includes P10â€“P90 ensemble spread and displays its model calibration score ($R^2$) and provenance badge.
- Unit tests validate physical bounds (e.g., snow depth >= 0, monotonic warming across GWLs, proper conservation of seasonal indices).

---

## Phase 5 â€” Spatial Drill-Down, High-Res BEV Terrain & Production Ops

### Sub-Task 8 (PR #8): Regional & Point Drill-Down Analytics Inspector
**Goal:** Turn the 3D map into an analytical tool where clicking any location, municipality, catchment, aquifer, or monitoring station delivers rich climate diagnostics.

#### Detailed Specification
- **Backend Spatial Query API (`POST /api/v1/inspect`):**
  - Accepts either a point `(lat, lon)` or entity ID (`gemeinde_id`, `aquifer_id`, `station_id`).
  - Samples terrain elevation, extracts multi-decade historical series from Zarr (SPARTACUS/WINFORE/SNOWGRID), nearest live TAWES & hydro stations, enclosing WISA aquifer + catchment, and projected scenario trajectories (`+1.5 Â°C` to `+4.0 Â°C` with P10â€“P90 ribbon).
- **Inspector Side Panel (`frontend/src/components/InspectorPanel.tsx`):**
  - **Header:** Location name (reverse-geocoded *Gemeinde* + *Bundesland*), exact elevation (`m Ã¼. A.`), nearest Alpine region / aquifer.
  - **Climate Striping & KPI Cards:** Current value, 1991â€“2020 baseline, selected-scenario delta (e.g., *Heat Days >30 Â°C: 8 -> 34 days/yr*, *Frost Days: 112 -> 58 days/yr*, *Summer Water Balance: -45 -> -130 mm*).
  - **Interactive ECharts Time Series:** Continuous chart from 1961 to 2100 showing historical solid line, live point marker, and multi-scenario fan chart with shaded P10â€“P90 uncertainty envelopes.
  - **Elevation Transect Tool (Bonus):** Draw a line across an Alpine valley to inspect a 2D terrain cross-section overlaid with snowline altitude and temperature gradient across scenarios!
  - **Export & Share:** Copy deep-link URL or download inspected data as CSV / JSON with embedded CC BY 4.0 attribution.

#### Acceptance Criteria & PR Review Check
- Clicking *Grieskirchen*, *Wien*, *GroÃŸglockner*, or *Neusiedler See* returns accurate localized climate histories, live nearest station telemetry, and multi-scenario projection charts in < 500 ms.
- URL sharing restores exact camera angle, active layers, timestamp, scenario, and open inspector target.

---

### Sub-Task 9 (PR #9): High-Resolution BEV ALS-DGM Terrain & Soils / Hazards Integration
**Goal:** Upgrade the 3D elevation engine from global Terrarium tiles to Austria's official **BEV ALS-DGM** (10 m national / 1â€“5 m high-interest Alpine corridors) and enrich the Digital Twin with **eBOD soil retention**, **BEV Land Cover**, and **HORA natural hazard** overlays.

#### Detailed Specification
- **BEV Terrain Pipeline (`pipelines/build_bev_terrain.py`):**
  - Download official BEV DGM COGs (10 m nationwide; optional 5 m / 1 m for flagship Alpine peaks/valleys), reproject to `EPSG:3857`, encode to **Terrain-RGB PNG tiles** (packaged as a single `austria_bev_terrain.pmtiles` archive!), blended cleanly into Copernicus GLO-30 across the Austrian border so neighboring peaks (Bavarian Alps, Dolomites, Swiss Alps) remain seamless in 3D.
- **Soil & Land Cover Enrichment:**
  - Ingest **eBOD** soil water retention (*nutzbare FeldkapazitÃ¤t*) -> refine agricultural drought risk layer.
  - Add optional **HORA** flood hazard (HQ100) and **EAWS** winter avalanche danger overlay toggles for natural hazard context.

#### Acceptance Criteria & PR Review Check
- Visible leap in 3D ridge, cliff, and valley sharpness across the Austrian Alps compared to Terrarium baseline, with zero seam artifacts at the national border.
- Terrain PMTiles archive serves efficiently via HTTP range requests without requiring a custom elevation server.

---

### Sub-Task 10 (PR #10): Live Orchestration, Observability, Performance & Deployment
**Goal:** Harden the application for continuous unattended operation as an always-up-to-date public Digital Twin.

#### Detailed Specification
- **Automated Live Ingestion Orchestration:**
  - Scheduled workers with idempotent upserts, dead-letter retry queues, Prometheus/OpenTelemetry metrics, and public `/status` dashboard showing per-provider ingestion health (GeoSphere, eHYD, OÃ–, Tirol, KÃ¤rnten, etc.).
- **Caching & Performance Optimization:**
  - HTTP `Cache-Control` / ETag headers for immutable historical Zarr/COG/PMTiles tiles vs. short-TTL live tiles (`60sâ€“300s`).
  - Frontend code-splitting, Web Worker offloading for heavy GeoJSON/chart parsing, memory profiling for long scrubbing sessions.
- **Production Deployment Blueprint:**
  - Containerized deployment config (e.g., Hetzner VPS / Docker Compose + Caddy TLS + Cloudflare R2 CDN for Zarr/COG/PMTiles) with documented backup/restore and cost breakdown.
- **Documentation & Showcase:**
  - Complete `README.md` with architecture diagram, local quickstart, scientific caveats, and full Austrian OGD attribution table.

#### Acceptance Criteria & PR Review Check
- Unattended 48-hour live ingestion run shows zero unhandled crashes and < 20 min live data latency.
- Lighthouse performance >= 85, zero console errors, full end-to-end Playwright smoke test suite green in CI.
