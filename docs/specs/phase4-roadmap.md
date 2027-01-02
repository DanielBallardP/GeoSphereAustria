# KlimaAtlas 3D Österreich — Unified Phase 4 Specification & Final PR Roadmap

> **Repository:** [`DanielBallardP/GeoSphereAustria`](https://github.com/DanielBallardP/GeoSphereAustria)  
> **Baseline:** `main` through **PR #28** (Phases 1–3 complete in PRs #1–#26; unified Phase 4 roadmap finalized in PR #28)  
> **Purpose:** Single source of truth unifying all remaining bugfixes, citizen indicators, live weather/hydrography features, authentic Austrian OGD datasets, EU/DSGVO privacy hardening, and production deployment tasks into **9 clean, non-overlapping PRs (Steps 4.0–4.8 / PRs #29–#37)**.

---

## 1. The Big Picture: Where the Project Stands Today

### Completed & Merged on `main` (Phases 1–3, PRs #1–#26)
- **Phase 1 — Core 3D Digital Twin (PRs #1–#12):** MapLibre GL JS v6 + WebGL2 `deck.gl`, `basemap.at` WMTS, FastAPI + PostGIS/TimescaleDB (with automatic zero-Docker in-memory fallback), 7 live Austrian OGD connectors (`geosphere_tawes`, `ehyd_national`, `hydro_ooe`, `hydro_tirol`, `hydro_tirol_rivers`, `hydro_kaernten`, `hydro_kaernten_rivers`), `1961–2100` timeline slider, APCC AAR2 / GWL scenario engine, ECharts drill-down Inspector, automated scheduler with circuit breakers, and Caddy/TiTiler/R2 deployment blueprint.
- **Phase 2 — Analytical Expansion (PRs #13–#19):** 3D split-screen Compare curtain, river discharge HQ1–HQ30 tiers, 1 km terrain-draped climate rasters + 0 °C snowline iso-contour, official BEV/Statistik Austria 9 *Bundesländer* & 117 *Bezirke* boundaries, BFW forest/UHI sub-models, Austria Adaptation Sector Lab, and DE/EN + Light/Dark theme switcher.
- **Phase 3 — Citizen Launch Foundation (PRs #20–#26):** Fail-closed `ADMIN_API_TOKEN` + sliding-window IP rate limiting + lazy layer fetching + dynamic `LIVE_YEAR`; **KlimaAtlas 3D Österreich** public rebrand + `de-AT` default + 3-tier honest provenance badges + Austrian *Impressum*/*DSGVO*/*Haftungsausschluss*; all **2,118 Austrian *Gemeinden* + 4-digit PLZ** search; Guided Citizen Mode (*"Mein Ort"*) + 4 stories + responsive mobile bottom sheets; real ~1 km Austria DEM (`austria_dem_1km.bin`) + 144 official EAWS Alpine micro-region polygons; pluggable ÖKS15/ÖKS26 gridded cube reader (`cube_reader.py`); Climate Analogs (*Klimazwilling-Städte*), live daily norm context, and SVG Open Graph share pages.

---

## 2. Final Master Delivery Roadmap (9 PRs across 3 Release Gates)

### Release Gates
- **Gate 1 — Public Soft-Launch Ready (Steps 4.0–4.1 / PRs #29–#30):** Eliminates all verified UI/Light-Theme/i18n bugs on `main` and hardens Docker/workers/OG cards for safe public deployment on Hetzner + Cloudflare.
- **Gate 2 — High-Resonance Citizen & Live-Data Experience (Steps 4.2–4.4 / PRs #31–#33):** Adds live GeoSphere CAP warnings, daily TAWES anomaly map, station-only wind, everyday Austrian climate KPIs, remaining native Bundesländer hydro connectors, and interactive 7d/30d station hydrographs.
- **Gate 3 — Scientific Fidelity, Zero-US DSGVO & Institutional Polish (Steps 4.5–4.8 / PRs #34–#37):** Wires `raster_renderer.py` to gridded cubes/COGs/ÖKS26 + observed `1991–2020 → 1996–2025` Compare preset, upgrades the final 4 schematic vector overlays to authentic official Austrian OGD/PMTiles, self-hosts BEV 10m EU terrain (removing US `s3.amazonaws.com`), and delivers WCAG 2.1 AA accessibility + printable 1-page *Gemeinde* PDF briefs.

| Gate | Step (Target PR) | Proposed Branch | Title | Primary Outcome | Depends On |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Gate 1** | **4.0** (PR #29) | `fix/phase4-0-ui-bugs-i18n-light-theme` | **UI Contrast Fixes, Full `de-AT` i18n, Slider Alignment & UHI Scaling** | Fixes all 6 verified Light-Theme contrast, German/English mixing, slider tick alignment, aquifer status, and UHI cylinder bugs currently on `main`. | `main` |
| **Gate 1** | **4.1** (PR #30) | `feat/phase4-1-og-png-prod-hardening` | **PNG Open Graph Cards, Prod Worker/Docker Hardening & Launch QA** | Fixes WhatsApp/Signal/iMessage previews (`1200×630` PNG), stops duplicate `--workers 2` OGD crawls, wires `VITE_IMPRESSUM_*` + prod secrets, adds Playwright E2E CI & monitoring. | `main` |
| **Gate 2** | **4.2** (PR #31) | `feat/phase4-2-live-warnings-anomalies-wind` | **Live GeoSphere CAP Warnings, TAWES Anomaly Map & Station-Only Wind** | Adds real-time Yellow/Orange/Red warnings by *Bezirk*, nationwide `Heute vs. Norm (1991–2020)` station overlay, and non-interpolated TAWES wind/gust points. | 4.0 |
| **Gate 2** | **4.3** (PR #32) | `feat/phase4-3-everyday-citizen-kpis` | **Everyday Austrian Citizen KPIs (*Weiße Weihnachten*, *Heizgradtage*, *Frost*)** | Adds *Weiße Weihnachten*, *Heizgradtage (20/12)*, municipality-wide *Tropennächte*, *Letzter Frühjahrsfrost*, and *Vegetationsperiode (`≥ 5 °C`)* to Inspector & Citizen Mode. | 4.0 |
| **Gate 2** | **4.4** (PR #33) | `feat/phase4-4-state-hydro-station-charts` | **Native Bundesländer Hydro Connectors & 7d/30d Live Station Hydrographs** | Adds native Salzburg/Steiermark/NÖ/Vorarlberg connectors, TimescaleDB `1h`/`1d` aggregates, and click-on-station interactive ECharts hydrographs/temp charts. | 4.1 |
| **Gate 3** | **4.5** (PR #34) | `feat/phase4-5-cube-rasters-oeks26-observed-shift` | **Cube-Driven 3D Rasters, Observed `1991–2020 → 1996–2025` Shift & COG/ÖKS26 Ops** | Wires `raster_renderer.py` to `cube_reader.py`, adds observed warming Compare preset, and automates daily GeoSphere 1 km COG + future ÖKS26 CMIP6 ingestion. | 4.1 |
| **Gate 3** | **4.6** (PR #35) | `feat/phase4-6-authentic-ogd-vectors-pmtiles` | **Authentic Official OGD Polygons (GI1–GI5, WISA, eBOD, Forests, PMTiles & HORA Links)** | Replaces the final 4 schematic vector layers with official CC BY 4.0 Austrian geometries + PMTiles streaming, auto-upgrades provenance badges, and adds `hora.gv.at` deep-links. | 4.0 |
| **Gate 3** | **4.7** (PR #36) | `feat/phase4-7-bev-10m-eu-terrain-privacy` | **Self-Hosted BEV 10m ALS-DGM Terrain (Zero-US DSGVO) & EU Tile Proxy** | Hosts BEV 10m + GLO-30 Terrarium tiles on EU R2 (removing `s3.amazonaws.com`), upgrades local DEM to 500 m, dynamically syncs `LegalModal`, and adds optional `basemap.at` proxy. | 4.1 |
| **Gate 3** | **4.8** (PR #37) | `feat/phase4-8-wcag-a11y-gemeinde-pdf` | **WCAG 2.1 AA Accessibility & Printable 1-Page *Gemeinde-Klimabericht* PDF** | Adds Colorblind-Safe palettes, screen-reader Data Table view, full ARIA/contrast audit, and a 1-page printable municipality climate brief for schools & *Gemeinderäte*. | 4.0, 4.3 |

---

## 3. Detailed Actionable Specifications per Step

### Step 4.0 (PR #29) — `fix/phase4-0-ui-bugs-i18n-light-theme`
**Title:** UI Contrast Fixes, Full `de-AT` i18n, Slider Alignment & UHI Scaling  
**Priority:** Blocker before public soft launch

#### Confirmed Issues on `main`
1. **Unreadable Light-Mode Hover Tooltips:** `frontend/src/components/MapHoverTooltip.tsx` uses `bg-slate-950/95`, missing from `[data-theme="light"]` overrides in `frontend/src/index.css`, while `.text-white`/`.text-slate-400` become dark → dark text on a dark card.
2. **Low-Contrast Filter Pills & Exposed Dev Badges:** `frontend/src/components/AttributionModal.tsx` uses `bg-slate-800/60` (missing in Light-Mode CSS), shows internal `PR #3` badges to public users, and leaves field labels/tier badges in English.
3. **Misaligned `2027 LIVE` Time-Slider Tick:** `frontend/src/components/TimeSliderBar.tsx` spaces `1961, 1990, 2027 LIVE, 2050, 2075, 2100` with `flex justify-between` (`40%`) instead of proportional year positioning (`(2027 - 1961) / 139 = 47.5%`).
4. **Oversized UHI 3D Cylinder:** `frontend/src/layers/deckLayerFactory.ts` extrudes `urban_heat` columns with `radius: 5200` m, visually blocking zoomed-in city views (e.g., Wels/Marchtrenk).
5. **Incomplete `de-AT` Localization & Raw Enum Leak:**
   - `backend/app/services/inspector.py` emits English KPI subtitles (`Moderate warming`, `Rising summer peaks`, `Shorter winter freeze window`, `Balanced moisture`, `Near baseline`).
   - `InspectorPanel.tsx` renders raw `POROUS` and `Status: UNKNOWN` when no live groundwater station is matched yet.
   - `frontend/src/data/austriaData.ts` (`AUSTRIA_CAMERA_PRESETS`) and `deckLayerFactory.ts` hover tooltips remain hardcoded English.
6. **Stale Provenance Tier & Brand Comments:** `alpine_hazards` still defaults to `simplified_model` despite 144 authentic EAWS polygons bundled in PR #24; `index.css` still references `GeoSphereAustria`.

#### Concrete Tasks
- [ ] **`frontend/src/index.css`:** Add `.bg-slate-950\/95` and `.bg-slate-800\/60` (and audit all `bg-slate-*/*` classes across components) under `[data-theme="light"]`; update header comment to *KlimaAtlas 3D Österreich*.
- [ ] **`frontend/src/components/AttributionModal.tsx`:** Remove internal `PR #N` pill from public UI; localize `Spatial`, `Temporal`, `Update Cadence`, `Portal / Documentation`, and provenance tiers (`observed` → *Messdaten*, `reanalysis` → *Reanalyse*, etc.) in `de-AT`.
- [ ] **`frontend/src/components/TimeSliderBar.tsx`:** Position milestone tick buttons proportionally using `(mYear - HISTORICAL_MIN_YEAR) / (PROJECTION_MAX_YEAR - HISTORICAL_MIN_YEAR) * 100%` (clamping first/last tick to edges).
- [ ] **`frontend/src/layers/deckLayerFactory.ts`:** Scale down `urban_heat` 3D column radius (`~1800–2200 m` with `radiusMaxPixels` cap) and translucent fill so basemap streets stay legible; localize all hover tooltips using `usePreferencesStore.getState().language`.
- [ ] **`frontend/src/data/austriaData.ts` & `MapControlsPanel.tsx`:** Localize all 6 `AUSTRIA_CAMERA_PRESETS` titles & subtitles in `de-AT` and `en`.
- [ ] **`backend/app/services/inspector.py` & `frontend/src/components/InspectorPanel.tsx`:** Localize KPI interpretation subtitles cleanly in `de-AT` / `en`; map aquifer types (`POROUS` → *Porengrundwasser*, `KARST_FRACTURED` → *Karst-/Kluftgrundwasser*) and replace `Status: UNKNOWN` with a citizen-friendly localized label (*"Keine Live-Station im Gebiet"*).
- [ ] **`frontend/src/store/layerStore.ts`:** Upgrade `alpine_hazards.dataTier` dynamically to `"official_geodata"` when authentic EAWS geometries are loaded.

#### Acceptance Criteria
- [ ] Hover tooltips and `AttributionModal` filter pills pass ≥ 4.5:1 contrast in Light and Dark themes and display German copy in `DE` mode.
- [ ] `2027 LIVE` label aligns directly beneath the slider thumb at `year === liveYear`.
- [ ] Zero raw English status enums (`UNKNOWN`, `POROUS`, `PR #3`) appear in `DE` mode across Inspector, Citizen Mode, Sidebar, and Sources modal.
- [ ] Zooming into Wels/Linz/Wien with `urban_heat` enabled keeps street labels and terrain legible.

---

### Step 4.1 (PR #30) — `feat/phase4-1-og-png-prod-hardening`
**Title:** PNG Open Graph Cards, Prod Worker/Docker Hardening & Launch QA  
**Priority:** Blocker before public soft launch

#### Confirmed Production Bugs on `main`
1. **SVG `og:image` Ignored by Messengers:** `backend/app/api/share_routes.py` emits `/api/v1/share/og-card.svg`; WhatsApp, Signal, iMessage, LinkedIn, Facebook, and X require raster PNG/JPEG (`1200×630`).
2. **Duplicate Upstream OGD Crawls under `--workers 2`:** `deploy/docker-compose.prod.yml` runs `uvicorn ... --workers 2` with `AUTO_SYNC_ENABLED: "true"`, spawning two simultaneous `IngestionScheduler` loops against all 7 Austrian OGD APIs and splitting in-memory rate-limit & PNG caches.
3. **Unwired *Impressum* Build Args:** `frontend/Dockerfile.prod` and `deploy/docker-compose.prod.yml` do not declare/pass `VITE_IMPRESSUM_*` build args.
4. **Unwired Security & Climate Env Vars:** `ADMIN_API_TOKEN`, `SCENARIO_CUBE_PATH`, `GEOSPHERE_COG_BASE_URL`, `RATE_LIMIT_ENABLED`, and `RATE_LIMIT_REQUESTS_PER_MINUTE` are absent from `deploy/docker-compose.prod.yml`.

#### Concrete Tasks
- [ ] **`backend/app/api/share_routes.py` & `backend/pyproject.toml`:** Add `GET /api/v1/share/og-card.png` (`1200×630` `image/png`, `Cache-Control: public, max-age=86400`, via `resvg-py` or Pillow) and update `GET /share` `og:image` / `twitter:image` to `.png` + `og:image:type="image/png"` (retaining `.svg`).
- [ ] **`deploy/docker-compose.prod.yml` & `backend/app/services/scheduler.py`:** Prevent duplicate crawls by splitting ingestion into a dedicated `scheduler` container (`AUTO_SYNC_ENABLED=true`, `api` set to `AUTO_SYNC_ENABLED=false`) or running `--workers 1` behind Cloudflare edge caching + PostgreSQL advisory lock guarding sync cycles.
- [ ] **`frontend/Dockerfile.prod` & `deploy/docker-compose.prod.yml`:** Declare `ARG VITE_IMPRESSUM_OPERATOR`, `ARG VITE_IMPRESSUM_ADDRESS`, `ARG VITE_IMPRESSUM_EMAIL`, `ARG VITE_IMPRESSUM_WEBSITE` and wire them via compose `args:`; update residual `GeoSphereAustria` comments.
- [ ] **`deploy/docker-compose.prod.yml` & `deploy/DEPLOYMENT.md`:** Pass `ADMIN_API_TOKEN`, `SCENARIO_CUBE_PATH`, `GEOSPHERE_COG_BASE_URL`, `RATE_LIMIT_ENABLED`, and `RATE_LIMIT_REQUESTS_PER_MINUTE` to `api`; document Cloudflare edge cache rules and Uptime Kuma / Prometheus checks.
- [ ] **`.github/workflows/ci.yml` & `frontend/e2e/`:** Add CI Playwright E2E smoke tests covering Desktop (`1440×900`) and Mobile (`390×844`) Citizen Mode, PLZ search, Light/Dark toggle, and zero console/5xx errors.

#### Acceptance Criteria
- [ ] `GET /api/v1/share/og-card.png` returns HTTP 200 with valid `1200×630` PNG bytes (verified in pytest), and `/share` emits `.png` `og:image` metadata.
- [ ] Exactly **one** `IngestionScheduler` instance runs in production compose.
- [ ] Building `frontend/Dockerfile.prod` with `VITE_IMPRESSUM_*` embeds real operator details into the compiled bundle.
- [ ] CI Playwright smoke tests pass cleanly on desktop and mobile viewports.

---

### Step 4.2 (PR #31) — `feat/phase4-2-live-warnings-anomalies-wind`
**Title:** Live GeoSphere CAP Warnings, Daily TAWES Anomaly Map & Station-Only Wind Layer  
**Priority:** High

#### Concrete Tasks
- [ ] **`backend/app/ingestion/geosphere/warnings.py` & `runtime.py`:** Add `GeoSphereWarningsConnector` polling GeoSphere Austria / MeteoAlarm CAP warnings (CC BY 4.0) every 5–10 minutes with circuit-breaker backoff; map warning polygons / EMMA codes onto Austria's 117 *Bezirke*.
- [ ] **`backend/app/api/telemetry_routes.py`:** Expose `GET /api/v1/warnings/active` (`Cache-Control: public, no-cache, s-maxage=60`) with optional `lat`/`lon` or `bezirk_id` filters, severity (`yellow` / `orange` / `red`), phenomenon type, validity window, and official `https://warnungen.zamg.at/` link.
- [ ] **`CitizenModePanel.tsx` & `InspectorPanel.tsx`:** Display active local Yellow/Orange/Red warning banners in Live mode with GeoSphere Austria attribution.
- [ ] **`deckLayerFactory.ts` & `layerStore.ts`:** Add a **"Heute vs. Norm (1991–2020)"** live station anomaly overlay coloring ~288 TAWES stations by `daily_anomaly_c`.
- [ ] **Station-Only Wind & Gust Layer (`wind_stations`):** Render live GeoSphere TAWES `wind_speed_ms` + `wind_dir_deg` as oriented station arrows/points—**strictly without 2D Alpine spatial interpolation**—and document this physics rule in `MethodologyModal.tsx`.

#### Acceptance Criteria
- [ ] `GET /api/v1/warnings/active` parses Austrian CAP payloads cleanly with resilient cached fallback (verified via pytest).
- [ ] Active warning banners render for matching *Bezirke*/*Gemeinden* in `de-AT` and `en` with links to `warnungen.zamg.at`.
- [ ] Live TAWES anomaly mode colors stations accurately by `Δ °C vs. 1991–2020`; `wind_stations` renders station points/arrows with zero interpolated raster surface.

---

### Step 4.3 (PR #32) — `feat/phase4-3-everyday-citizen-kpis`
**Title:** Everyday Austrian Citizen KPIs (*Weiße Weihnachten*, *Heizgradtage*, *Tropennächte*, *Frühjahrsfrost*)  
**Priority:** High

#### Concrete Tasks
- [ ] **`backend/app/models/inspect.py` & `backend/app/services/inspector.py`:** Compute elevation- and warming-calibrated citizen KPIs:
  - `white_christmas_prob_pct`: Dec 24 snow cover `≥ 1 cm` probability (`1991–2020` baseline vs. selected year/scenario).
  - `heating_degree_days`: Annual *Heizgradtage (Basis 20/12)* & % change.
  - `tropical_nights`: Explicit *Tropennächte (`Tmin ≥ 20 °C`)* for every Austrian municipality.
  - `last_spring_frost_doy` & `growing_season_days`: Expected *Letzter Frühjahrsfrost (`< 0 °C`)* date + *Vegetationsperiode (`≥ 5 °C`)* length in days.
- [ ] **`CitizenModePanel.tsx`, `InspectorPanel.tsx` & `translations.ts`:** Display all new KPIs cleanly in `de-AT` and `en` with plain-language tooltips.
- [ ] **`backend/tests/test_inspector.py`:** Validate physical monotonicity across lowland vs. Alpine municipalities and `+1.5 °C → +4.0 °C`.

#### Acceptance Criteria
- [ ] `POST /api/v1/inspect` returns physically consistent values for all 5 new indicators (verified by pytest).
- [ ] Desktop and mobile UIs render all indicators cleanly in `de-AT` and `en`.

---

### Step 4.4 (PR #33) — `feat/phase4-4-state-hydro-station-charts`
**Title:** Native Bundesländer Hydro Connectors & 7d/30d Live Station Hydrographs  
**Priority:** High

#### Concrete Tasks
- [ ] **4 Native State Connectors (`backend/app/ingestion/hydro/`):** Add OGD connectors for **Salzburg** (`salzburg.gv.at`), **Steiermark** (`wasserwirtschaft.steiermark.at`), **Niederösterreich** (`noel.gv.at`), and **Vorarlberg** (`vowis.vorarlberg.at`) with HZB-ID deduplication against `ehyd_national`; register in `runtime.py` and `sources.yaml`.
- [ ] **TimescaleDB Continuous Aggregates (`backend/db/init/004_hydro_aggregates.sql`, `repository.py`):** Enable `1h` and `1d` continuous aggregates + retention policies (30-day high-frequency + multi-year daily archive) with graceful in-memory fallback.
- [ ] **Live Station Drawer (`frontend/src/components/StationHistoryDrawer.tsx`, `AustriaMap3D.tsx`):** Clicking any live river gauge, groundwater station, or TAWES station opens a compact drawer calling `GET /api/v1/stations/{station_id}/series` and rendering an interactive Apache ECharts **7d / 30d** chart (`Q m³/s` + `HQ1/HQ10` thresholds, groundwater `m ü. A.` vs. monthly percentiles, or TAWES temp + precip bars).

#### Acceptance Criteria
- [ ] All 4 provincial connectors pass mocked ingestion + HZB deduplication tests and appear in `/api/v1/system/status`.
- [ ] Clicking any live station opens `StationHistoryDrawer` with working 7d/30d toggle in Light and Dark themes.

---

### Step 4.5 (PR #34) — `feat/phase4-5-cube-rasters-oeks26-observed-shift`
**Title:** Cube-Driven 3D Rasters, Observed `1991–2020 → 1996–2025` Shift & Automated COG/ÖKS26 Pipeline  
**Priority:** Medium-High

#### Concrete Tasks
- [ ] **`backend/app/services/raster_renderer.py`:** When `cube_reader` is active and TiTiler COGs are unset, sample `sample_climate_cube(...)` on a `64×32` lattice and bilinearly upsample to `384×192` so draped 3D overlays match `inspector.py` pixel-for-pixel; expose active cube/engine metadata in `RasterLayerConfigResponse`.
- [ ] **`pipelines/build_geosphere_climatology_cogs.py`:** Aggregate GeoSphere `SPARTACUS v3`, `WINFORE v2`, and `SNOWGRID-CL v2` 1 km NetCDFs into EPSG:3857 `DEFLATE` COGs (with overviews) for `1991–2020`, `1996–2025`, and observed delta (`1996–2025` minus `1991–2020`).
- [ ] **`frontend/src/store/compareStore.ts` & `CompareControlOverlay.tsx`:** Add 1-click Compare preset **"Beobachteter Wandel: 1991–2020 vs. 1996–2025"** in `de-AT` and `en`.
- [ ] **Automated COG & ÖKS26 Ops:** Add scheduled job (GitHub Actions / systemd timer) publishing daily/monthly 1 km COGs to R2 + TiTiler (`GEOSPHERE_COG_BASE_URL`) and document `pipelines/ingest_climate_scenarios.py --generation oeks26` for ÖKS26 CMIP6 ensembles once published.

#### Acceptance Criteria
- [ ] With a test cube configured via `SCENARIO_CUBE_PATH`, `render_climate_raster_png` reflects the cube's spatial anomaly fields (verified by pytest).
- [ ] `pipelines/build_geosphere_climatology_cogs.py` generates valid TiTiler-ready EPSG:3857 COGs with overviews.
- [ ] Compare overlay exposes the observed `1991–2020 vs. 1996–2025` preset in `de-AT` and `en`.

---

### Step 4.6 (PR #35) — `feat/phase4-6-authentic-ogd-vectors-pmtiles`
**Title:** Authentic Official Austrian OGD Polygons (GI1–GI5, WISA, eBOD, Forests, PMTiles & HORA Links)  
**Priority:** Medium-High

#### Concrete Tasks
- [ ] **Reproducible OGD Vector Pipelines (`pipelines/`):**
  - `pipelines/build_austria_glaciers_gi5.py`: Official ÖAW / Univ. Innsbruck **ÖGG GI1–GI5** glacier outlines (PANGAEA, CC BY 4.0) → replace synthetic ellipses in `glaciers.py`.
  - `pipelines/build_wisa_aquifers.py`: Official Umweltbundesamt / **WISA 1:50k** *Grundwasserkörper* (`data.gv.at`, CC BY 4.0) preserving `gwk_id`, `aquifer_type`, and `interpolation_allowed` → upgrade `hydro_analytics.py` & `EnclosingAquiferInfo`.
  - `pipelines/build_ebod_and_forests.py`: Official simplified **BFW eBOD** `nFK` retention zones & **BFW/CORINE** forest polygons → upgrade `environmental_layers.py` & `impacts.py`.
  - **HORA Flood Zones + Deep-Links:** Wire official BMLUK HORA HQ30/HQ100/HQ300 corridors and add a 1-click **"Amtliche HORA-Gefahrenkarte (hora.gv.at) prüfen"** deep-link in HORA tooltips & `InspectorPanel.tsx` (preserving non-legal disclaimer).
- [ ] **`frontend/src/map/styleBuilder.ts`:** Add `pmtiles` protocol support in MapLibre GL JS for 60 FPS Cloudflare R2 vector streaming (with safe GeoJSON dev fallback).
- [ ] **Dynamic Provenance Tier Upgrade (`layerStore.ts`, `layer_routes.py`):** Auto-flip upgraded layers from `Klimamodell` → `Offiz. Geodaten` when authentic vector assets are active.

#### Acceptance Criteria
- [ ] Glaciers, WISA aquifers, eBOD soils, and forest zones render authentic simplified Austrian OGD geometries when bundled/hosted (with safe fallback).
- [ ] `EnclosingAquiferInfo` in `inspector.py` matches real WISA polygons (verified by pytest).
- [ ] UI provenance badges dynamically upgrade; HORA provides a working link to `https://www.hora.gv.at/`.

---

### Step 4.7 (PR #36) — `feat/phase4-7-bev-10m-eu-terrain-privacy`
**Title:** Self-Hosted BEV 10m ALS-DGM Terrain (Zero-US DSGVO) & Optional EU Tile Proxy  
**Priority:** Medium

#### Concrete Tasks
- [ ] **EU-Hosted BEV 10m Terrain (`pipelines/build_bev_terrain.py`, `deploy/DEPLOYMENT.md`):** Process official **BEV 10m ALS-DGM** (blended with Copernicus GLO-30 across borders) into Terrarium RGB tiles (`z0–z14`), host on EU Cloudflare R2 / Hetzner Object Storage, and set `BEV_TERRAIN_TILES_URL`.
- [ ] **Dynamic Privacy Notice (`frontend/src/components/LegalModal.tsx`):** Read active tile hosts from `/api/v1/map/config` so the DSGVO disclosure only mentions `s3.amazonaws.com` when `aws_terrarium` is actually active.
- [ ] **Optional EU `basemap.at` Caching Proxy (`deploy/Caddyfile`):** Add opt-in first-party tile caching route respecting CC BY 4.0 caching terms.
- [ ] **500 m Bundled DEM Upgrade (`pipelines/build_austria_dem.py`):** Upgrade `backend/app/data/austria_dem_1km.bin` to a 500 m BEV ALS-DGM sample grid.

#### Acceptance Criteria
- [ ] With `BEV_TERRAIN_TILES_URL` set, browser DevTools Network tab shows zero requests to `s3.amazonaws.com` or any US third-party domain.
- [ ] `LegalModal.tsx` reflects only configured tile providers.
- [ ] 3D Alpine peaks and valleys visibly sharpen at `z11–z14` without border seams.

---

### Step 4.8 (PR #37) — `feat/phase4-8-wcag-a11y-gemeinde-pdf`
**Title:** WCAG 2.1 AA Accessibility & Printable 1-Page *Gemeinde-Klimabericht* PDF  
**Priority:** Medium

#### Concrete Tasks
- [ ] **Colorblind-Safe Palette Mode (*Farbenblind-Modus*):** Persisted toggle in `preferencesStore.ts` switching `raster_renderer.py` (`palette=cb_safe`), `deckLayerFactory.ts`, `colorScales.ts`, and `ClimateLegend.tsx` to Viridis / Cividis / Okabe-Ito ramps.
- [ ] **Keyboard & Screen-Reader Data Table View (*Tabellenansicht*):** Accessible semantic `<table>` view summarizing *Bundesländer*, *Bezirke*, and inspected *Gemeinde* KPIs without WebGL2 interaction; full ARIA/focus-ring/contrast audit across Light & Dark themes.
- [ ] **Printable 1-Page *Gemeinde-Klimabericht* (`frontend/src/components/GemeindePrintReport.tsx` + `@media print`):** 1-click **"Klimabericht drucken / PDF"** button in `CitizenModePanel` and `InspectorPanel` generating a clean single-page A4 brief (*Gemeinde + Höhe, Hitzetage, Tropennächte, Frosttage, Weiße Weihnachten, Heizgradtage, 0 °C-Grenze, Klimazwilling-Stadt, 1961–2100 Verlauf, CC BY 4.0 Quellen & Haftungsausschluss*).

#### Acceptance Criteria
- [ ] Colorblind-safe toggle updates rasters, deck.gl layers, and legend consistently (verified in backend pytest + frontend tests).
- [ ] Keyboard navigation works across Citizen Mode, Search, Data Table View, and all modals with zero WCAG 2.1 AA contrast violations.
- [ ] Printing any Austrian *Gemeinde* produces a clean single-page A4 PDF with no clipped HUD chrome.

---

## 4. Recommended Execution Sequence

1. **Minimum Viable Public Soft Launch (Gate 1):** Ship **Step 4.0 (PR #29)** + **Step 4.1 (PR #30)**, then deploy to Hetzner + Caddy + Cloudflare CDN.
2. **High-Impact Citizen Fast Follows (Gate 2, parallelizable):** Ship **Step 4.2 (PR #31)**, **Step 4.3 (PR #32)**, and **Step 4.4 (PR #33)**.
3. **Scientific, Privacy & Institutional Polish (Gate 3):** Ship **Step 4.5 (PR #34)**, **Step 4.6 (PR #35)**, **Step 4.7 (PR #36)**, and **Step 4.8 (PR #37)**.
