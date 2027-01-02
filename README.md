# KlimaAtlas 3D Österreich — 3D Digital Climate Twin of Austria

> **Independent Open-Source Citizen Climate Platform** (GitHub repo: `DanielBallardP/GeoSphereAustria`)  
> All integrated Austrian weather, hydrography, topography, and climate datasets are attributed under **CC BY 4.0** (GeoSphere Austria, eHYD/BMLUK, BEV, BFW, Statistik Austria, and provincial hydrography services).

An open-source, browser-based **3D Digital Climate Twin of Austria** modeling historical (`1961–present`), live near-real-time Austrian Open Government Data, and calibrated future (`2026–2100`) meteorological, hydrological, groundwater (*Grundwasserspiegel*), aridity (SPEI), snowline, Alpine glacier, soil water retention, flood, and natural hazard dynamics draped over Austria's 3D topography.

---

## Core Capabilities

- **Citizen-First Entry & Expert 3D GIS Mode**
  - **Guided Citizen Mode (*"Mein Ort im Klimawandel"*):** Defaults to Austrian German (`de-AT`) with `DE | EN` and Light/Dark theme toggles, instant search across all **2,118 Austrian *Gemeinden* + 4-digit PLZ** codes, 4 plain-language KPIs (*Heute vs. 2050*), 4 curated Austrian climate stories, **Climate Analogs (*Klimazwilling-Städte*)**, live TAWES daily anomaly badges (`vs. 1991–2020`), dynamic Open Graph share pages, responsive mobile bottom-sheet drawers, and a 1-click switch to **Expertenmodus**.
  - **Honest 3-Tier Provenance & Austrian Legal Compliance:** Distinguishes *Live-Daten* (observed telemetry), *Offizielle Geodaten* (official borders, DEM, EAWS micro-regions, mounted cubes/COGs), and *Vereinfachtes Klimamodell* (calibrated approximations); includes configurable Austrian *Impressum* (`VITE_IMPRESSUM_*`), *Datenschutzerklärung* (DSGVO), and non-official hazard disclaimers (`hora.gv.at`, `lawinen.report`).
- **3D Topographic Map of Austria** — Interactive MapLibre GL JS v6 + WebGL2 `deck.gl` 3D Alpine relief (real bundled ~1 km Austria DEM for backend sampling + AWS Terrarium 3D tiles out of the box, upgradeable to self-hosted BEV 10m/5m ALS-DGM via `pipelines/build_bev_terrain.py`), `basemap.at` official Austrian WMTS switcher (LiDAR Geländekarte, 30 cm Orthophoto, Dark Scientific Gray, Standard, Road/Place Overlay), vertical exaggeration control, and curated 3D Alpine viewpoints.
- **Live Austrian Open Data Ingestion Mesh (7 Live Connectors, ~1,182 Live Stations, 19 Active CC BY 4.0 Sources)**
  - **GeoSphere Austria Data Hub v1**: Live 10-minute TAWES weather stations (`temp_air_c`, `precip_mm`, `snow_depth_cm`, `wind_speed_ms`, `rel_humidity_pct`, `solar_radiation_wm2`) + INCA / SPARTACUS / WINFORE / SNOWGRID 1 km COG & Zarr pipelines.
  - **Federal & State Hydrography**: eHYD / BMLUK National WFS (all 9 Bundesländer — groundwater + 300 river gauges with official `gesamtcode` HQ1–HQ30 flood tiers), Land Oberösterreich (`hydro.ooe.gv.at` ZRXP), Land Tirol (GW + 15-min river stage `OGD_W.csv` via `EPSG:31257 → WGS84`), and Land Kärnten (GW + 74 river discharge gauges with `HQ1–HQ100` `kennwerte`).
- **13 Interactive 3D Climate, Hydrography & Socio-Economic Overlays (Lazy-Fetched)**
  - Smooth **1 km terrain-draped RGBA climate rasters** (Air Temperature + Δ Baseline, Precipitation + % Anomaly, Aridity SPEI-3, Snowpack + glowing cyan `0 °C` isotherm contour; auto-upgrades to TiTiler 1 km COGs when hosted).
  - **Hydrology & Cryosphere**: WISA Porous/Karst Groundwater Aquifers + 3D Well Columns, 408+ Live Austrian River Discharge & Flood Warning Gauges, Multi-Epoch Austrian Glaciers (GI1–GI5 + future ELA retreat).
  - **Soils, Hazards, Ecology & Regions**: BFW eBOD Soil Water Retention, BMLUK HORA Flood Risk Corridors, **144 Official EAWS Alpine Micro-Region** Winter Avalanche / Summer Permafrost Hazards, BFW PHENIPS Spruce Bark-Beetle Forest Vitality, 3D Extruded Urban Heat Island & Tropical Nights Columns, and Official BEV / Statistik Austria 9-Bundesländer Climate Scorecard + 117-Bezirke draped borders.
- **3D Split-Screen Scenario Comparison & Sector Adaptation Lab**
  - Synchronized dual-camera 3D swipe curtain (`Compare`) with 4 presets, independent Left/Right year/scenario/season controls, live Austria Delta Strip, and shareable URL permalinks.
  - Interactive **Austria Sector Adaptation Lab** (`Sector Lab`) modeling Hydropower (8 Verbund/TIWAG/Illwerke systems), Alpine Snowmaking Reliability (8 ski areas, wet-bulb `≤ -2 °C`), and Agricultural Irrigation Deficits (7 basins) with a live `0–100%` “What-If” adaptation policy lever and 3D camera fly-to.
- **Unified Timeline & ÖKS15 / ÖKS26-Ready / APCC AAR2 Scenario Engine (`1961–2100`)** — Scrub seamlessly across Historical Archives, dynamic Live Today, and `+1.5 °C / +2.0 °C / +3.0 °C / +4.0 °C` Global Warming Level pathways across Annual/DJF/MAM/JJA/SON seasons and `P10 / P50 / P90` ensemble quantiles, backed by a pluggable gridded cube reader (`SCENARIO_CUBE_PATH`, Schema `2.0-oeks26`) with seamless calibrated fallback.
- **Click-to-Inspect Regional & Point Drill-Down** — Click anywhere in Austria (or search any PLZ / *Gemeinde*) to inspect real DEM elevation, exact *Gemeinde* + *Bezirk* reverse geocoding, localized KPIs (Hot Days `≥ 30 °C`, Frost Days, Annual Precip, SPEI-3, Snowpack), Climate Analog city, nearest weather & hydro stations with daily anomaly context, enclosing WISA aquifer, an interactive Apache ECharts `1961–2100` multi-scenario fan chart (`P10–P90`), shareable URL permalinks, and CC BY 4.0 CSV/JSON export.
- **Security, Operations & Observability** — Fail-closed `ADMIN_API_TOKEN` auth on `POST /api/v1/ingestion/sync*`, Caddy external route blocking, sliding-window IP rate limiter, background auto-sync scheduler with per-provider exponential circuit-breaker backoff, differentiated HTTP `Cache-Control` + `X-Response-Time-Ms` middleware, and an in-app **System Health & Live Data Freshness** modal.

---

## Architecture & Specifications

```
┌─────────────────────────────────────────────────────────────────────────┐
│ Browser (React 19 + TypeScript + Tailwind v4 + Zustand + Apache ECharts)│
│  Citizen Mode + Expert HUD · MapLibre GL JS v6 + @deck.gl/maplibre GPU  │
└───────────────────────────────┬─────────────────────────────────────────┘
                                │ REST JSON + Rate Limit + Cache-Control
┌───────────────────────────────▼─────────────────────────────────────────┐
│ FastAPI Backend (Python 3.12+ / Pydantic v2 / Async Lifespan Scheduler) │
│  • 7 Live Ingestion Connectors (GeoSphere, eHYD, OÖ, Tirol, Kärnten)    │
│  • Real ~1 km Austria DEM, 2,118 Gemeinden, 144 EAWS Regions, ÖKS26 Cube│
│  • Automatic Fallback: PostgreSQL/PostGIS/TimescaleDB -> In-Memory Store│
└──────────────┬─────────────────────────────────────────┬────────────────┘
               │                                         │
┌──────────────▼──────────────────┐      ┌───────────────▼────────────────┐
│ PostgreSQL 16 + PostGIS +       │      │ MinIO / Cloudflare R2 + TiTiler│
│ TimescaleDB (Stations & Series) │      │ (Terrain-RGB, Zarr, COG, PMTile)│
└─────────────────────────────────┘      └────────────────────────────────┘
```

- [High-Level Specification & Data Catalog](docs/specs/high-level-spec.md)
- [Phase 1 — Detailed Sub-Task Specifications & 10-Step Roadmap](docs/specs/subtask-specs.md) *(Completed, PRs #1–#12)*
- [Phase 2 — Scientific Fidelity & Visual Comparison Roadmap](docs/specs/phase2-roadmap.md) *(Completed, PRs #13–#19)*
- [Phase 3 — Citizen Launch Roadmap (*KlimaAtlas 3D Österreich*)](docs/specs/phase3-roadmap.md) *(Completed, PRs #20–#26)*
- **[Phase 4 — Unified Final Specification & PR Roadmap (Steps 4.0–4.8 / PRs #29–#37)](docs/specs/phase4-roadmap.md)** *(Active Roadmap)*
- [Production Deployment Blueprint (Hetzner + Caddy + R2)](deploy/DEPLOYMENT.md)

---

## Active Roadmap Summary (Phase 4 — Steps 4.0–4.8)

| Release Gate | Step (Target PR) | Focus |
| :--- | :--- | :--- |
| **Gate 1: Public Soft-Launch** | **4.0** (PR #29) | UI & Light-Theme contrast fixes, full `de-AT` i18n, proportional slider ticks, UHI scaling |
| **Gate 1: Public Soft-Launch** | **4.1** (PR #30) | `1200×630` PNG Open Graph cards, single-scheduler prod compose, `VITE_IMPRESSUM_*` build args, Playwright E2E CI |
| **Gate 2: Citizen & Live Value** | **4.2** (PR #31) | Live GeoSphere CAP weather warnings by *Bezirk*, daily TAWES anomaly map, station-only Wind & Gust layer |
| **Gate 2: Citizen & Live Value** | **4.3** (PR #32) | Everyday Austrian KPIs (*Weiße Weihnachten*, *Heizgradtage*, *Tropennächte*, *Letzter Frühjahrsfrost*, *Vegetationsperiode*) |
| **Gate 2: Citizen & Live Value** | **4.4** (PR #33) | Native Salzburg, Steiermark, NÖ & Vorarlberg hydro connectors, TimescaleDB aggregates, 7d/30d ECharts station hydrographs |
| **Gate 3: Fidelity & Launch Polish** | **4.5** (PR #34) | Cube-driven `raster_renderer.py`, observed `1991–2020 → 1996–2025` Compare preset, automated GeoSphere 1 km COG & ÖKS26 pipeline |
| **Gate 3: Fidelity & Launch Polish** | **4.6** (PR #35) | Authentic ÖGG GI1–GI5, WISA 1:50k, BFW eBOD & forest polygons via PMTiles, auto provenance upgrade, `hora.gv.at` deep-links |
| **Gate 3: Fidelity & Launch Polish** | **4.7** (PR #36) | Self-hosted BEV 10m ALS-DGM EU terrain (zero US `s3.amazonaws.com` calls), dynamic `LegalModal`, optional `basemap.at` proxy |
| **Gate 3: Fidelity & Launch Polish** | **4.8** (PR #37) | WCAG 2.1 AA colorblind palettes & Data Table view, printable 1-page A4 *Gemeinde-Klimabericht* PDF |

See [docs/specs/phase4-roadmap.md](docs/specs/phase4-roadmap.md) for detailed file-level tasks and acceptance criteria per PR.

---

## Quickstart

### Option 1: Direct Local Run (Zero-Docker, Instant Startup)
The backend automatically falls back to an in-memory telemetry store if PostgreSQL is not running locally, so you can start exploring immediately:

**Backend (Python 3.12+):**
```bash
cd backend
python -m venv .venv
# Windows PowerShell: .\.venv\Scripts\Activate.ps1  |  macOS/Linux: source .venv/bin/activate
pip install -e ".[dev]"
uvicorn app.main:app --reload --port 8000
```

**Frontend (Node 22+):**
```bash
cd frontend
npm install
npm run dev
```

Open **http://localhost:5173**. To hydrate live Austrian weather and hydrography stations automatically in the background, set `AUTO_SYNC_ENABLED=true` in `.env` (or call `POST /api/v1/ingestion/sync-all` with `X-Admin-Token: <ADMIN_API_TOKEN>` from an admin script).

### Option 2: Full Stack with Docker Compose (TimescaleDB + MinIO + TiTiler)
```bash
cp .env.example .env
docker compose up --build
```
- **Frontend:** http://localhost:5173
- **Backend API & Swagger Docs:** http://localhost:8000/docs
- **TiTiler Raster Tiler:** http://localhost:8081/docs
- **MinIO Console:** http://localhost:9001

---

## Offline Data Pipelines (`pipelines/`)

| Script | Purpose |
| :--- | :--- |
| `pipelines/build_austria_dem.py` | Build bundled ~1 km Austria DEM binary (`austria_dem_1km.bin`) |
| `pipelines/build_austria_gemeinden.py` | Build compact index of all 2,118 Austrian *Gemeinden* + 4-digit PLZ codes |
| `pipelines/build_austria_eaws_regions.py` | Build 144 official EAWS Alpine micro-region polygons (`austria_eaws_regions.geojson`) |
| `pipelines/build_admin_pmtiles.py` | Build Austrian administrative boundary PMTiles (BEV VGD) |
| `pipelines/build_hydro_pmtiles.py` | Build Austrian river network & WISA aquifer vector tiles |
| `pipelines/ingest_geosphere_grids.py` | Pull GeoSphere INCA / SPARTACUS / WINFORE / SNOWGRID grids |
| `pipelines/build_geosphere_cogs.py` | Convert GeoSphere 1 km grids into EPSG:3857 COGs for TiTiler + R2 |
| `pipelines/ingest_climate_scenarios.py` | Ingest CCCA ÖKS15 / ÖKS26 (CMIP6 / EURO-CORDEX) climate scenario cubes |
| `pipelines/build_bev_terrain.py` | Blend BEV 10m/5m ALS-DGM + Copernicus GLO-30 into Terrarium RGB tiles |

---

## Development, Testing & Extensibility

```bash
# Backend lint & unit tests
cd backend
ruff check app tests ../pipelines
pytest -v

# Frontend typecheck, lint, unit tests, and chunked production build
cd frontend
npm run typecheck
npm run lint
npm test
npm run build
```

**Adding Future Datasets & Models:**
1. Register provenance metadata (license, attribution, tier, resolution) in `backend/app/data/sources.yaml`.
2. Add a `StationConnector` subclass under `backend/app/ingestion/` and register it in `backend/app/services/runtime.py`, or add a spatial/scenario layer endpoint in `backend/app/api/layer_routes.py`.
3. Add the corresponding layer definition and `deck.gl` builder in `frontend/src/store/layerStore.ts` and `frontend/src/layers/deckLayerFactory.ts`.

---

## Open Data Attribution & License
All integrated meteorological, hydrological, topographic, cryosphere, soil, and hazard datasets are Austrian Open Government Data (**CC BY 4.0**) or open scientific archives. Full attributions and links are available in `backend/app/data/sources.yaml` and the in-app **Datenquellen (19)** modal.

Source code is licensed under the [MIT License](LICENSE).
