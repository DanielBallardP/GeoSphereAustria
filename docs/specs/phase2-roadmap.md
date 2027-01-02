# GeoSphereAustria — Phase 2 Roadmap Specification

> **Status:** Complete (PRs #13–#18 delivered across all 6 Phase 2 milestones)  
> **Goal:** Elevate GeoSphereAustria from a complete end-to-end 3D Digital Climate Twin foundation into a high-resolution, comparative, multi-sector scientific platform grounded in real 1 km Austrian raster cubes, nationwide Bundesländer hydrography, official vector geometries, and socio-economic impact sub-models.

---

## Phase 2 Delivery Roadmap (6 Iterative PRs)

| Step | Branch / PR | Title | Core Deliverables | Primary Value |
| :--- | :--- | :--- | :--- | :--- |
| **2.1** | `feat/phase2-1-split-compare` (PR #13) | **3D Split-Screen Scenario Comparison & Interactive Climate Curtain** | Synchronized dual-camera 3D MapLibre + deck.gl swipe curtain (`10%–90%`), independent Left/Right year + scenario + season state, `GET /api/v1/layers/compare-summary` nationwide delta KPIs, 4 one-click comparison presets, URL permalink sync. | Instant visual before/after storytelling (e.g., `1991 Baseline` vs. `+4.0 °C 2085` or `DJF` vs. `JJA`) across all 9 GPU layers. |
| **2.2** | `feat/phase2-2-river-gauges-laender` (PR #14) | **Live River Discharge (`Q m³/s`), Flood Warning Tiers & Expanded Bundesländer Mesh** | Add `i000501:pegel_aktuell` river stage/discharge (`W cm`, `Q m³/s`) with official eHYD `gesamtcode` `HQ1/HQ10/HQ30+` flood alert tiers across all 9 Bundesländer via `ehyd_national` WFS, plus native connectors for **Oberösterreich** (`hydro_ooe`), **Tirol** (`hydro_tirol`, `hydro_tirol_rivers`), and **Kärnten** (`hydro_kaernten`, `hydro_kaernten_rivers`) — 7 registered live connectors (~1,182 stations, 408 river gauges). | Closes the surface-water hydrological loop alongside groundwater across all 9 Bundesländer. |
| **2.3** | `feat/phase2-3-1km-cog-raster-tiles` (PR #15) | **True 1 km × 1 km Raster Streaming (GeoSphere INCA / SPARTACUS / WINFORE / SNOWGRID via COG + TiTiler)** | Automated GeoSphere NetCDF → Cloud-Optimized GeoTIFF (COG) / Zarr ingestion pipeline, TiTiler dynamic colormap tile layers (`TileLayer` / MapLibre raster overlay), smooth `0 °C` Alpine snowline isoline contour, and graceful fallback to analytical grid when running without MinIO/TiTiler. | Replaces coarse `0.14°` grid cells with sharp 1 km Alpine valley/ridge climate gradients. |
| **2.4** | `feat/phase2-4-official-vector-pmtiles` (PR #16) | **Authentic Austrian Geodata Geometries (BEV VGD, WISA, GI5, HORA via PostGIS + PMTiles)** | Import real Austrian OGD shapefiles/GeoPackages into PostGIS + PMTiles: BEV VGD (*Gemeinden*, *Bezirke*, *Bundesländer*) for municipality-level drill-down stats, exact WISA porous/karst aquifer boundaries, official ÖGG GI5 glacier outlines, and HORA flood inundation polygons. | Upgrades schematic bounding polygons to cartographic-grade Austrian spatial precision. |
| **2.5** | `feat/phase2-5-forest-uhi-models` (PR #17) | **Forest Vitality (Spruce Bark-Beetle Risk) & Urban Heat Island (UHI) Sub-Models** | Thermal degree-day model for *Ips typographus* (spruce bark beetle generations/year & altitude migration over BFW forest zones) plus Urban Heat Island & Tropical Nights (`Tmin ≥ 20 °C`) stress layer for major Austrian cities (Wien, Graz, Linz, Salzburg, Innsbruck, Klagenfurt, Wels, St. Pölten). | Models Austria's two highest-impact ecological and urban health climate risks. |
| **2.6** | `feat/phase2-6-adaptation-sector-lab` (PR #18) | **Hydropower, Snowmaking Reliability & Agriculture Adaptation Lab** | Sector impact analytics in the Inspector & dedicated overlay mode: Alpine glacier-fed vs. pluvial hydropower runoff shifts, wet-bulb `≤ -2 °C` snowmaking reliability hours by ski elevation band, and agricultural growing-degree-days / irrigation deficit (Marchfeld, Seewinkel, Welser Heide, Grazer Feld). | Turns climate projections into actionable regional planning metrics for energy, tourism, and farming. |

---

## Step 2.1 Detailed Specification (Active Sprint)

### Objective
Enable users to compare **any two climate states side by side in synchronized 3D** via an interactive draggable split-screen curtain, without breaking single-map ergonomics, hover telemetry, or click-to-inspect workflows.

### Backend Contract
- **Endpoint:** `GET /api/v1/layers/compare-summary`
- **Query Params:**
  - Left state: `year_a` (`1961–2100`), `scenario_a`, `season_a`, `quantile_a`
  - Right state: `year_b` (`1961–2100`), `scenario_b`, `season_b`, `quantile_b`
- **Response (`CompareSummaryResponse`):**
  - `left` & `right` (`CompareStateSnapshot`): `year`, `time_mode`, `scenario`, `season`, `quantile`, `austria_mean_anomaly_c`, `snowline_0c_elevation_m`, `glacier_area_km2`, `glaciers_vanished`, `total_glaciers`, `hora_hq100_projected_yr`, `mean_spei_3m`
  - `delta` (`CompareDeltaSummary`): `temp_delta_c`, `snowline_shift_m`, `glacier_area_change_km2`, `glacier_area_change_pct`, `hora_return_period_shift_yr`, `spei_delta`
- **Caching:** Inherits `Cache-Control: public, max-age=900` automatically from `HttpCacheAndTimingMiddleware` for non-live comparisons.

### Frontend UX & Architecture
1. **Compare Toggle:** Prominent `Compare` button in the top HUD bar next to `Data Sources (19)`.
2. **Synchronized Dual 3D Viewport:**
   - Bottom full-bleed `AustriaMap3D` renders **State A (Left)** driven by `useTimeStore` + `useLayerStore`.
   - When compare mode is active, a second `AustriaMap3D` (`side="right"`) mounts directly on top with CSS `clip-path: inset(0 0 0 ${splitPercent}%)` rendering **State B (Right)** driven by `useCompareStore`.
   - Both MapLibre instances share camera state via a loop-guarded bi-directional `move` listener (`jumpTo`) so panning, rotating, pitching, and `flyTo` presets stay 100% locked at 60 FPS.
3. **Interactive Curtain & Comparison HUD (`CompareControlOverlay.tsx`):**
   - Draggable vertical split line & center handle (pointer drag + touch + Left/Right keyboard arrows).
   - Compact floating **Right-Side Scenario Bar** at the top-center (below search bar) allowing independent selection of Right `Year` (slider/quick years), `Scenario` (`+1.5 °C` to `+4.0 °C`), `Season` (`Yr/DJF/MAM/JJA/SON`), 4 one-click presets, and a live **Austria Delta Strip** (`ΔT`, `ΔSnowline`, `ΔGlacier Ice`, `ΔHORA HQ100`).
4. **Shareable Permalinks (`urlSync.ts`):**
   - Persist `compare=1`, `yearB`, `scenarioB`, `seasonB`, `quantileB`, `split` in query parameters so comparisons can be shared cleanly.

### Acceptance Criteria
- [ ] `GET /api/v1/layers/compare-summary` returns physically consistent monotonic deltas (verified by pytest unit & endpoint tests).
- [ ] Enabling `Compare` mounts synchronized dual 3D maps with zero console errors, zero WebGL context issues, and smooth 60 FPS curtain dragging.
- [ ] Changing Left or Right year/scenario/season updates only the respective side's layers and recomputes the live Austria Delta Strip.
- [ ] Toggling `Compare` off cleanly disposes the second MapLibre + deck.gl instance with no memory or listener leaks.
- [ ] Full backend Ruff/Pytest, frontend TypeScript/ESLint/Vitest/Vite build, and live browser visual QA pass cleanly.
