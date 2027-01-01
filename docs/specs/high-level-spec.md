# GeoSphereAustria â€” Digital Climate Twin of Austria
## High-Level Specification, Requirements Analysis & Architecture

> **Repository:** `https://github.com/DanielBallardP/GeoSphereAustria`  
> **Document Scope:** Requirements Analysis, Austrian Open Data Ecosystem Audit, Scientific Modeling Strategy, Tech Stack Selection, and System Architecture.  
> **Companion Document:** [subtask-specs.md](./subtask-specs.md) (Detailed Sub-Task Specifications & Iterative PR Plan).

---

## 1. Vision & Product Concept

**GeoSphereAustria** is an open-source, browser-based **3D Digital Climate Twin of Austria**. It fuses Austria's high-resolution Alpine topography with live, historical, and projected environmental datasets so users can explore the country seamlessly from a national overview down to individual valleys, municipalities, catchments, aquifers, and peaks.

Users navigate across three unified temporal domains using a single interactive **Time & Scenario Slider**:
1. **Past (Historical Archive, 1961â€“present; select Alpine series back to 1760):** Gridded climate reanalyses, historical snow cover, drought indices, glacier outlines, and long-term hydrographic / groundwater station time series.
2. **Present (Live / Near-Real-Time Digital Twin):** Continuously updated meteorological observations (10-min / hourly), precipitation analysis, river discharge, and regional groundwater levels (*Grundwasserspiegel*) ingested from Austrian Open Government Data (OGD) feeds.
3. **Future (Climate Extrapolation Paths, 2026â€“2100):** Multi-scenario projections aligned with Austrian climate science (**Ã–KS15**, **EURO-CORDEX / CMIP6**, and **APCC AAR2** guidance), selectable by both **Global Warming Level (+1.5 Â°C, +2.0 Â°C, +3.0 Â°C, +4.0 Â°C)** and **Emission Pathway (RCP / SSP)**, coupled with topographic downscaling for Alpine snowlines, glacier retreat, aridity, and aquifer stress.

---

## 2. In-Depth Requirements Analysis

### 2.1 Functional Requirements

| ID | Category | Requirement | Priority |
| :--- | :--- | :--- | :---: |
| **FR-01** | **3D Topography** | Render Austria as an interactive 3D topographic terrain model in the browser with free pan, tilt, orbit, vertical exaggeration control, and smooth zoom from nationwide view (~84,000 kmÂ²) to local valley/municipality scale (<1 km). | P0 |
| **FR-02** | **Layer Composition** | Toggle, blend (opacity), and compare thematic climate/hydro layers draped over 3D terrain: Temperature & Anomaly, Precipitation, Groundwater Level & Deficit, Aridity/Drought (SPEI & Climatic Water Balance), Snow Depth / Snowline (SWE), Glaciers, Soil Moisture / Retention, and Natural Hazards. | P0 |
| **FR-03** | **Live Data Sync** | Continuously ingest and normalize near-real-time Austrian open data (GeoSphere TAWES/INCA, eHYD, provincial hydrography portals like `hydro.ooe.gv.at`) with visible freshness timestamps and provenance metadata per layer/station. | P0 |
| **FR-04** | **Unified Time Slider** | Scrub continuously across Historical Archive -> Live State -> Future Projections, with granularity switching (Live/Hourly, Daily, Monthly, Seasonal, Annual/Decadal) and animation playback. | P0 |
| **FR-05** | **Climate Scenario Engine** | Switch between standardized warming pathways (+1.5 Â°C, +2.0 Â°C, +3.0 Â°C, +4.0 Â°C global / RCP2.6, RCP4.5, RCP8.5 / SSP equivalents), display ensemble medians with uncertainty bands (P10â€“P90), and allow side-by-side split-screen or delta-mode comparison (e.g., 1991â€“2020 baseline vs +3 Â°C). | P0 |
| **FR-06** | **Local Drill-Down Inspector** | Clicking any point, municipality (*Gemeinde*), river catchment (*Einzugsgebiet*), groundwater body (*GrundwasserkÃ¶rper*), or monitoring station opens a contextual analytics panel showing exact elevation, historical time series, current measurements, and projected deltas. | P1 |
| **FR-07** | **Alpine-Specific Dynamics** | Dynamically visualize elevation-dependent climate effects: shifting 0 Â°C isotherm / snowline altitude, glacier volume/extent recession (GI5 baseline to projected disappearance), Alpine permafrost thaw zones, and orographic precipitation gradients. | P1 |
| **FR-08** | **Search & Presets** | Geocode/search any Austrian place (municipality, peak, lake, river, station ID/HZB) plus curated story bookmarks (e.g., *Pasterze Glacier*, *Neusiedler See Aridity*, *Welser Heide Aquifer*, *Marchfeld Drought*, *Vienna Urban Heat*). | P1 |
| **FR-09** | **Data Export & Sharing** | Permalink URL state (camera, active layers, timestamp, scenario) and CSV/GeoJSON export of inspected point/station time series with proper CC BY 4.0 attribution. | P2 |

### 2.2 Non-Functional Requirements

| ID | Category | Target / Constraint |
| :--- | :--- | :--- |
| **NFR-01** | **Rendering Performance** | Maintain >= 60 FPS on modern desktop GPUs and >= 30 FPS on integrated laptops during 3D camera movement and time-slider scrubbing; initial interactive map load < 3 seconds on broadband. |
| **NFR-02** | **Data Freshness & Resilience** | Live meteorological data lag <= 20 min; hydro/groundwater lag <= 60 min. Ingestion must tolerate individual Bundesland API outages gracefully (circuit breaking, stale-while-revalidate caching, per-source health telemetry). |
| **NFR-03** | **Scientific Honesty & Provenance** | Strictly distinguish **Measured Observations**, **Gridded Reanalysis**, **Peer-Reviewed Climate Projections (Ensemble)**, and **Derived / Extrapolated Impact Models** (e.g., modeled groundwater response) in both the data model and UI. Every datum carries source, license, and spatial/temporal resolution. |
| **NFR-04** | **Licensing & Legal Compliance** | 100% open-data compliant (predominantly **CC BY 4.0 / OGD Austria**). Automated dynamic attribution footer reflecting all currently active data sources. |
| **NFR-05** | **CRS & Spatial Accuracy** | Harmonize Austrian national projections (`EPSG:31287` Austria Lambert, `EPSG:31254/31255/31256` MGI GauÃŸ-KrÃ¼ger) cleanly into WGS84 (`EPSG:4326`) / Web Mercator (`EPSG:3857`) without projection drift across steep Alpine gradients. |
| **NFR-06** | **Cost & Operability** | Cloud-native static-first data architecture (Zarr / COG / PMTiles on object storage) so hosting stays affordable (~â‚¬10â€“40/month in production) and the full stack runs locally via Docker Compose. |
| **NFR-07** | **Security & Maintainability** | Strict input validation on spatial/temporal queries, rate limiting on proxy/tile endpoints, zero secrets in repo, modular connector interfaces, automated CI checks on every PR. |

### 2.3 Domain-Specific Challenges (Austrian Alps & Hydrology)

1. **Sub-Grid Alpine Relief:** Standard climate grids (SPARTACUS, INCA, Ã–KS15) have 1 km Ã— 1 km resolution, yet in the Alps elevation can vary by >1,000 m inside a single 1 km cell. Rendering raw 1 km pixels over a 10 m 3D DEM creates artificial blocky artifacts unless combined with **elevation-aware downscaling** (applying seasonal environmental lapse rates, typically ~$-0.65\ ^\circ\text{C}/100\text{m}$ for temperature and snowline calculation, directly in GPU shaders or backend tiles).
2. **Accelerated Austrian Warming vs. Legacy Ã–KS15 Baselines:** GeoSphere Austria and `klimaszenarien.at` explicitly warn that Austria has warmed roughly **twice as fast as the global mean** (~+2.5 Â°C to +3.1 Â°C since 1880), outpacing legacy CMIP5/Ã–KS15 historical baselines. The extrapolation engine must therefore support **Global Warming Level (GWL) indexing** and **temporal-shift calibration** per APCC AAR2 / `klimaszenarien.at` guidance rather than naively plotting raw uncalibrated Ã–KS15 calendar years.
3. **Heterogeneous Hydrography Across 9 BundeslÃ¤nder:** While **eHYD** (`ehyd.gv.at`) provides harmonized national monitoring networks and archives, real-time telemetry (15-min stream gauges, hourly groundwater wells) is operated independently by each of the 9 provincial *Hydrographische Dienste* with varying formats (JSON, GeoJSON, CSV, XML, ZRXP). The ingestion layer needs a clean **Provider Adapter Pattern** with a canonical normalized schema.
4. **Aquifer Physics (Porous vs. Karst/Fractured):** Groundwater levels (*Grundwasserspiegel*) cannot be blindly interpolated across mountain ridges! Continuous 2D groundwater surface interpolation is physically valid only **within** delineated porous groundwater bodies (*PorengrundwasserkÃ¶rper* from WISA, e.g., Welser Heide, Marchfeld, Grazer Feld, Inn/Drau valleys), whereas Alpine karst/fractured aquifers must be represented as spring/station points and catchment water-balance indices.

---

## 3. Comprehensive Austrian Open Data Sources Catalog

All sources below are publicly accessible and predominantly licensed under **CC BY 4.0 (OGD Austria)** or open research licenses.

### 3.1 Meteorology, Reanalysis & Aridity (GeoSphere Austria Data Hub)
Base Discovery Endpoint: `https://dataset.api.hub.geosphere.at/v1/datasets`  
Pattern: `https://dataset.api.hub.geosphere.at/v1/<type>/<mode>/<resource_id>` (GeoJSON, CSV, NetCDF)

| Dataset | Resource / Type | Spatial / Temporal Res. | Coverage | Role in Digital Twin |
| :--- | :--- | :--- | :--- | :--- |
| **TAWES** | `station/current/tawes-v1-10min` & historical | ~280 stations / 10 min | Live + archive | Real-time air temp, precip, wind, humidity, snow depth, radiation |
| **INCA** | `grid/historical/inca-v1-1h-1km` & analysis/nowcast | 1 km grid / 1 h | 2003â€“live | High-res live & hourly spatial weather draped over 3D terrain |
| **SPARTACUS v2/v3** | `grid/historical/spartacus-v2-1d-1km` (daily/monthly/yearly) | 1 km grid / 1 dâ€“1 y | 1961â€“present | Gold-standard historical climate archive (Tmin, Tmax, RR, SA) |
| **WINFORE v2** | `grid/historical/winfore-v2-1d-1km` | 1 km grid / 1 d | 1961â€“present | Potential evapotranspiration ($ET_0$), **SPEI drought index**, climatic water balance ($P - ET_0$) -> core **Aridity** layer |
| **SNOWGRID-CL v2** | `grid/historical/snowgrid_cl-v2-1d-1km` | 1 km grid / 1 d | 1961â€“present | Snow depth & Snow Water Equivalent (SWE) across the Alps |
| **HISTALP** | Station & gridded Alpine time series | Regional / monthlyâ€“yearly | 1760â€“present | Deep historical context for Alpine warming & precipitation trends |
| **AROME / NWP** | `grid/forecast/nwp-v1-1h-2500m` | 2.5 km / 1 h | +60 h | Seamless short-term bridge from "Now" into near-term forecast |
| **PhÃ¤nologie** | GeoSphere Phenology OGD | Station network | Multi-decade | Ecological climate impact layer (flowering, leaf-out shifts) |

### 3.2 Hydrography, Surface Water & Groundwater (*Grundwasserspiegel*)

| Source | Provider | Format / Protocol | Coverage & Cadence | Role in Digital Twin |
| :--- | :--- | :--- | :--- | :--- |
| **eHYD (`ehyd.gv.at`)** | BMLUK & LÃ¤nder | GeoPackage, CSV, INSPIRE Atom, OGC WMS/WFS via `data.gv.at` | Nationwide (~3,500+ groundwater & gauge stations); historical archives + *Aktuelle PegelstÃ¤nde / Grundwasser Aktuell* | Canonical station registry (HZB numbers), historical baselines, nationwide groundwater/discharge backbone |
| **WISA (`wisa.umweltbundesamt.at`)** | Umweltbundesamt | WFS / Shapefile / GPKG via `data.gv.at` & INSPIRE | Nationwide polygons | Official **GrundwasserkÃ¶rper** (groundwater body boundaries, porous vs. karst classification), river catchments (*BerichtsgewÃ¤ssernetz* / *Einzugsgebiete*) |
| **Hydro OÃ– (`hydro.ooe.gv.at`)** | Land OberÃ¶sterreich | OGD JSON / CSV via `data.gv.at` | Live (15 min / 1 h) | Reference Tier-1 provincial live adapter (groundwater, gauges, precip, water temp) |
| **Hydro Tirol (`hydro.tirol.gv.at`)** | Land Tirol | OGD JSON / CSV via `data.gv.at` | Live (15 min gauges, 1 h groundwater) | Alpine catchment & glacial meltwater telemetry |
| **Hydro KÃ¤rnten** | Land KÃ¤rnten | OGD JSON / GeoJSON via `data.gv.at` | Live (last 24h rolling) | Southern Alpine rivers, lakes, springs, groundwater |
| **Other 6 BundeslÃ¤nder** (NÃ–, Stmk, Sbg, Vbg, Bgld, Wien) | Respective Landesregierungen | Mixed OGD JSON/CSV/INSPIRE + aggregated eHYD *Aktuell* feeds | Live to daily | Adapter plugins completing 100% Austrian coverage (e.g., Marchfeld NÃ–, Neusiedler See Bgld, Grazer Feld Stmk) |

### 3.3 Topography, 3D Elevation & Cartographic Basemaps

| Source | Provider | Format / Resolution | Role in Digital Twin |
| :--- | :--- | :--- | :--- |
| **BEV ALS-DGM** (`data.bev.gv.at`) | BEV | 1 m (50Ã—50 km GeoTIFF) and 5 m / 10 m / 25 m / 50 m **COGs** | Authoritative high-precision Austrian Alpine terrain (converted to Terrain-RGB / Quantized tiles for Phase 4 upgrade) |
| **AWS / Mapzen Terrarium Tiles** | AWS Open Data | Global Terrain-RGB PNG (up to z15, ~5â€“10 m in Europe) | Zero-infrastructure Day-1 3D terrain source for rapid PR #2 prototyping before swapping in BEV ALS-DGM |
| **basemap.at** (`geoland.at`) | 9 LÃ¤nder + BEV | OGC WMTS & Vector Tiles (EPSG:3857) | Official Austrian layers: `bmaporthofoto30cm` (satellite), `bmapgelaende` (1 m LiDAR hillshade), `geolandbasemap` / `bmapgrau` / Vector |
| **BEV Verwaltungsgrenzen (VGD)** | BEV via `data.gv.at` | GeoPackage / GeoJSON -> PMTiles | Exact national, state (*Bundesland*), district (*Bezirk*), and municipality (*Gemeinde*) boundaries for clipping & drill-down |

### 3.4 Cryosphere, Soils, Land Cover & Natural Hazards (Alpine Context)

| Source | Provider | Format / Resolution | Role in Digital Twin |
| :--- | :--- | :--- | :--- |
| **Austrian Glacier Inventory (GI1â€“GI5)** | Ã–AW / Univ. Innsbruck (PANGAEA) | Multi-temporal vector polygons (1969, 1998, 2006, 2015, 2021â€“2023) | Empirical historical glacier retreat & baseline geometry for Alpine glacier recession modeling |
| **eBOD (`bodenkarte.at`)** | BFW via `data.gv.at` | Vector / Raster OGD | Soil water retention (*nutzbare FeldkapazitÃ¤t*), permeability, and drought vulnerability weighting |
| **BFW WaldÃ¶kodaten** | BFW | Daily in-situ soil moisture & forest meteo | Validation & real-time forest soil moisture indicators |
| **BEV Land Cover (20 cm) & CORINE (CLC)** | BEV / Umweltbundesamt | COG (20 cm) / Vector Level 3 | Vegetation, urban imperviousness (UHI), bare rock, water bodies, forest cover for surface hydrology & shading |
| **HORA (`hora.gv.at`) & GeoSphere HORA Climate** | BMLUK / VVO / GeoSphere | WMS / Open Climate Layers | Flood risk zones (HQ30/100/300), heat/climate hazard indices |
| **EAWS / Lawinenwarndienste** | Alpine Regions | CAAMLv6 / GeoJSON API | Seasonal avalanche danger & snowpack stability context |
| **Copernicus CDS / ERA5-Land & Sentinel-2** | EU Copernicus (Open) | NetCDF / COG (optional enrichment) | Cross-border buffer around Austria (Bavaria, South Tyrol, Switzerland, Slovenia) so watersheds & terrain edges don't clip artificially |

### 3.5 Future Climate Projections (*KlimaverÃ¤nderungsprognosen*)

| Source | Provider | Scenarios / Horizon | Role in Digital Twin |
| :--- | :--- | :--- | :--- |
| **Ã–KS15 Gridded Climate Indices & Bias-Corrected Ensemble** | CCCA Data Centre (`data.ccca.ac.at`) / GeoSphere THREDDS | 13 EURO-CORDEX models, 1 km Austria grid, RCP4.5 & RCP8.5 (+ RCP2.6 subset), 1971â€“2100 | Primary 1 km spatial delta fields for temperature, precipitation, radiation, frost/heat days, heavy precip |
| **APCC AAR2 & `klimaszenarien.at` Calibration** | APCC / CCCA / GeoSphere | Global Warming Levels (+1.5 Â°C, +2 Â°C, +3 Â°C, +4 Â°C) & CMIP6/EURO-CORDEX synthesis | Calibrates Ã–KS15 time-shift bias and defines physically consistent Austrian warming multipliers (~1.8â€“2.1Ã— global warming) |
| **EURO-CORDEX / CMIP6 (ESGF / CDS)** | WCRP / Copernicus | SSP1-2.6, SSP2-4.5, SSP3-7.0, SSP5-8.5 (2015â€“2100) | Next-gen scenario ingestion & ensemble spread validation |

---

## 4. Scientific Modeling & Extrapolation Design

To ensure the Digital Twin is both **visually intuitive** and **scientifically defensible**, we separate data into four explicit provenance tiers:

```mermaid
flowchart LR
    A["Tier 1: Observed<br/>(TAWES, eHYD, Hydro OÃ–)"] --> D["Harmonized Digital Twin<br/>Spatial-Temporal Store"]
    B["Tier 2: Gridded Reanalysis<br/>(SPARTACUS, INCA, WINFORE, SNOWGRID)"] --> D
    C["Tier 3: Climate Ensembles<br/>(Ã–KS15 / EURO-CORDEX / AAR2)"] --> E["Topographic & Impact<br/>Extrapolation Engine"]
    D --> E
    E --> F["Tier 4: Modeled Impacts<br/>(Snowline, Glaciers, SPEI, Aquifer Stress)"]
    D --> G["3D Browser Client<br/>(MapLibre + deck.gl)"]
    F --> G
```

### 4.1 How the Extrapolation Engine Works
1. **Warming-Level & Pathway Mapping:**
   - The user chooses a scenario preset (e.g., *Paris Target +1.5 Â°C*, *Current Policies +2.7 Â°C*, *High Emissions +4.0 Â°C*, or classic *Ã–KS15 RCP4.5 / RCP8.5*).
   - For any future year $t \in [2026, 2100]$, the engine resolves the scenario's Global Warming Level $\Delta T_{\text{global}}(t)$ and extracts the corresponding **20-year centered climatological window** from the bias-corrected Ã–KS15 / EURO-CORDEX ensemble (storing P10, P50 median, and P90 spread on a 1 km grid).
2. **Alpine Elevation-Dependent Downscaling (Shader / Tile-Level):**
   - Coarse 1 km climate deltas are refined against the 3D terrain elevation $z_{\text{DEM}}$ relative to the grid cell's mean elevation $z_{\text{grid}}$:
     $$T_{\text{local}}(x, y) = T_{\text{grid}}(x, y) + \gamma(m) \cdot (z_{\text{DEM}}(x, y) - z_{\text{grid}})$$
     where $\gamma(m)$ is the seasonally calibrated Austrian Alpine lapse rate ($\approx -0.55$ to $-0.70\ ^\circ\text{C}/100\text{m}$).
   - This immediately yields crisp, topographically accurate **0 Â°C isotherms, frost lines, heat-island valley floors, and snowline retreat** when zooming into Alpine valleys!
3. **Derived Environmental Impact Models (Transparent & Auditable):**
   - **Aridity & Drought (SPEI / Climatic Water Balance):** Computed from projected precipitation $P$ minus Thornthwaite / Hargreaves-Samani / Penman-Monteith $ET_0$ (calibrated against WINFORE 1991â€“2020 baseline) and weighted by eBOD soil water retention capacity.
   - **Snowpack & Glacier Retreat:** Snowpack duration/SWE scaled via elevation-dependent temperature-index melt equations calibrated against SNOWGRID-CL; glacier outlines from **GI5** dynamically recede by Equilibrium Line Altitude (ELA) shift ($\approx +150\text{m}$ per $+1\ ^\circ\text{C}$ local summer warming) to show realistic valley-by-valley glacier loss.
   - **Groundwater Level Anomaly (*Grundwasserspiegel*):** For each WISA porous groundwater body, an empirical transfer model calibrated on 30+ years of eHYD groundwater wells + WINFORE water balance + seasonal snowmelt timing predicts **relative aquifer level anomaly** ($\Delta h$ in cm and drought stress percentile), explicitly badged in the UI as *Modeled Projection (with P10â€“P90 confidence range)*.

---

## 5. Tech Stack Selection & Architectural Trade-Offs

### 5.1 Frontend & 3D Visualization Engine

| Component | Recommended Choice | Alternatives Considered | Rationale |
| :--- | :--- | :--- | :--- |
| **3D Map & Terrain Engine** | **MapLibre GL JS (v5) + deck.gl (v9)** | CesiumJS, Three.js | MapLibre natively supports 3D Terrain-RGB with exaggeration, `basemap.at` WMTS/Vector tiles, and **PMTiles** with tiny bundle overhead. Interleaved **deck.gl** (WebGL2/WebGPU) enables custom GPU shaders for real-time Zarr/COG climate grids, lapse-rate downscaling, and animated wind/precip/water layers without heavy globe overhead. *(CesiumJS is better if city-scale BIM/3D Tiles become the main goal, which isn't our primary focus.)* |
| **UI Framework** | **React 19 + TypeScript + Vite** | Svelte, Angular | Matches your senior frontend expertise; first-class ecosystem with `react-map-gl` (MapLibre mode) and `@deck.gl/react`. |
| **State & Data Fetching** | **Zustand** (map/time/scenario state) + **TanStack Query** (API/station telemetry) | Redux Toolkit | Zero boilerplate for synchronized 60 FPS time-slider scrubbing and URL state persistence. |
| **Charts & Analytics** | **Apache ECharts** (or **uPlot** + Recharts) | D3 raw | ECharts handles multi-decade climate time series with P10â€“P90 confidence bands, elevation profiles, and brush zooming effortlessly. |
| **Styling** | **Tailwind CSS v4 + shadcn/ui** | MUI | Crisp, dark-mode-first scientific GIS dashboard aesthetic with floating glassmorphic HUD panels. |

### 5.2 Backend, Geospatial Data Pipeline & Storage

Because climate/geospatial formats (**NetCDF, Zarr, GeoTIFF/COG, GRIB, EPSG transformations**) are heavily Python-centric (`xarray`, `rioxarray`, `zarr`, `rasterio`, `GDAL`, `scipy`), whereas you have 20+ years of **Java / Spring Boot** mastery, there are two strong backend options to choose from before PR #1:

| Aspect | **Option A (Recommended): Python Geo-Data Stack** | **Option B: Hybrid Java/Spring Boot + Python Geo-Worker** |
| :--- | :--- | :--- |
| **API & Tile Server** | **FastAPI** (Python 3.12+) + **TiTiler** (dynamic COG/Zarr raster tiles on the fly) | **Spring Boot 3 (Java 21)** for REST API, station telemetry, auth/rate-limiting + **TiTiler** sidecar for raster tiles |
| **ETL & Climate Ingestion** | Python (`httpx`, `xarray`, `zarr`, `rioxarray`, `shapely`) | Python worker containers for NetCDF/Zarr/GDAL + Java/Spring Batch or Python for JSON/CSV hydro connectors |
| **Pros** | Single backend language, minimal glue code, direct reuse of official GeoSphere/CCCA Python climate tooling, fast iteration | Leverages your deepest Java/Spring Boot strengths for API orchestration & enterprise-grade backend architecture |
| **Cons** | Python runtime instead of Java for API tier | Two backend runtimes to maintain in CI/Docker |

> **Recommendation:** **Option A** gives the cleanest, highest-velocity open-source architecture for a geospatial/scientific Digital Twin (especially because `xarray` + `TiTiler` + `Zarr` eliminate thousands of lines of custom raster-tiling code). If you prefer owning the core REST/station/orchestration layer in **Java 21 + Spring Boot**, **Option B** works cleanly by isolating raster/NetCDF processing behind a slim Python/TiTiler service.

### 5.3 Storage & Cloud-Native Geospatial Layer (Shared Across Both Options)

| Data Type | Storage Technology | Format | Why |
| :--- | :--- | :--- | :--- |
| **Multi-Dimensional Climate Grids & Scenarios** | Object Storage (**MinIO** local / **Cloudflare R2 or Hetzner S3** prod) | **Zarr v3** (chunked by space + time) & **COG** | HTTP byte-range streaming directly into TiTiler or browser (`zarrita`), enabling instant time-slider scrubbing without copying gigabytes. |
| **Terrain & Static Rasters** | Object Storage + CDN | **Terrain-RGB PNG Tiles / PMTiles** & **COG** | Serverless, zero-compute tile delivery for BEV DGM & land cover. |
| **Vector Boundaries, Aquifers, Glaciers, Catchments** | Object Storage | **PMTiles** (generated via `tippecanoe`) | Single-file vector tile archive served via HTTP Range requests â€” zero vector tile server needed! |
| **Station Telemetry & Metadata** (TAWES, eHYD, `hydro.ooe.gv.at`, etc.) | **PostgreSQL 16 + PostGIS + TimescaleDB** | Hypertables + Spatial Indexes | Fast spatial nearest-neighbor queries, continuous aggregates (hourly/daily/monthly rollups), and time-range queries for station drill-downs. |
| **Scheduling & Freshness Orchestration** | **GitHub Actions** (batch archives) + **APScheduler / Celery / Prefect** (live 10-min/hourly) | Containerized workers | Lightweight locally, easily scalable to cloud workers. |

---

## 6. High-Level System Architecture

```mermaid
flowchart TB
    subgraph Sources["Austrian Open Data Ecosystem (CC BY 4.0)"]
        GS["GeoSphere Data Hub<br/>(TAWES, INCA, SPARTACUS, WINFORE, SNOWGRID)"]
        HYD["eHYD + 9 BundeslÃ¤nder<br/>(hydro.ooe.gv.at, Tirol, KÃ¤rnten, WISA)"]
        CLIM["CCCA / Ã–KS15 / EURO-CORDEX<br/>(Climate Projections)"]
        GEO["BEV DGM, basemap.at, GI5 Glaciers,<br/>eBOD Soil, HORA Hazards"]
    end

    subgraph Ingestion["Ingestion & Scientific Processing Pipelines"]
        LIVE["Live Telemetry Collectors<br/>(10m / 1h cron)"]
        GRID["Grid & Archive ETL<br/>(NetCDF -> Zarr / COG)"]
        MODEL["Climate Scenario & Impact Engine<br/>(GWL Indexing, SPEI, Snowline, Aquifer Delta)"]
    end

    subgraph Storage["Cloud-Native Data Store"]
        TSDB[("PostgreSQL + PostGIS<br/>+ TimescaleDB<br/>(Stations & Time Series)")]
        OBJ[("S3 / R2 / MinIO Object Storage<br/>(Zarr Grids, COGs, PMTiles, Terrain-RGB)")]
    end

    subgraph Serving["API & Tile Serving Tier"]
        API["Domain & Analytics API<br/>(Stations, Drill-Down, Metadata, Scenarios)"]
        TILER["Dynamic Raster Tile Server<br/>(TiTiler / Zarr Tile Endpoint)"]
    end

    subgraph Browser["Browser 3D Digital Twin Client (React + TS + Vite)"]
        MAP["MapLibre GL JS v5<br/>(3D Terrain + basemap.at + PMTiles)"]
        GPU["deck.gl WebGL2/WebGPU Shaders<br/>(Lapse-Rate Climate Grids, Particles, Extrusions)"]
        HUD["Interactive HUD<br/>(Time & Scenario Slider, Layer Stack, ECharts Inspector)"]
    end

    GS --> LIVE
    HYD --> LIVE
    GS --> GRID
    CLIM --> MODEL
    GEO --> GRID
    LIVE --> TSDB
    GRID --> OBJ
    MODEL --> OBJ
    MODEL --> TSDB

    TSDB --> API
    OBJ --> TILER
    OBJ -->|"Direct PMTiles / Terrain-RGB"| MAP
    API --> HUD
    API --> GPU
    TILER --> GPU
    MAP <--> GPU
```

---

## 7. Monorepo Structure (`DanielBallardP/GeoSphereAustria`)

```text
GeoSphereAustria/
â”œâ”€â”€ .github/workflows/          # CI (lint, typecheck, unit/integration tests, docker build)
â”œâ”€â”€ docs/
â”‚   â”œâ”€â”€ architecture/           # ADRs, data-source attribution registry, scientific methodology
â”‚   â””â”€â”€ specs/                  # Versioned high-level & subtask specs
â”œâ”€â”€ frontend/                   # React + TypeScript + Vite + MapLibre GL + deck.gl
â”‚   â”œâ”€â”€ src/
â”‚   â”‚   â”œâ”€â”€ map/                # 3D terrain setup, basemap.at styles, camera presets
â”‚   â”‚   â”œâ”€â”€ layers/             # Custom deck.gl shaders & layer factories (precip, GW, SPEI, snow)
â”‚   â”‚   â”œâ”€â”€ components/         # TimeSlider, ScenarioPicker, LayerPanel, StationInspector
â”‚   â”‚   â”œâ”€â”€ store/              # Zustand state + URL sync
â”‚   â”‚   â””â”€â”€ api/                # Typed OpenAPI client + TanStack Query hooks
â”œâ”€â”€ backend/                    # API + TiTiler (Python FastAPI or Java Spring Boot + TiTiler)
â”‚   â”œâ”€â”€ api/                    # REST endpoints (stations, drilldown, scenarios, health)
â”‚   â”œâ”€â”€ ingestion/              # Pluggable connectors (geosphere, ehyd, hydro_ooe, hydro_tirol...)
â”‚   â”œâ”€â”€ modeling/               # Climate scenario calibration, SPEI, lapse-rate & groundwater models
â”‚   â””â”€â”€ db/                     # SQL migrations (PostGIS + TimescaleDB hypertables)
â”œâ”€â”€ pipelines/                  # Batch geospatial scripts (BEV DGM -> Terrain-RGB, Ã–KS15 -> Zarr, PMTiles)
â”œâ”€â”€ docker-compose.yml          # One-command local stack (PostGIS/TimescaleDB, MinIO, API, TiTiler, Frontend)
â””â”€â”€ README.md
```

---

## 8. Key Open Decisions Before PR #1

Before we kick off implementation on `DanielBallardP/GeoSphereAustria`, please confirm:

1. **Backend Stack Preference:** **Option A (All-Python: FastAPI + TiTiler + xarray)** for minimal polyglot overhead, or **Option B (Java 21 / Spring Boot API + Python TiTiler/ETL worker)**?
2. **Repository Setup:** Is `https://github.com/DanielBallardP/GeoSphereAustria` already created (private or public), and do you have local `git` / `gh` CLI authenticated so we can work via feature branches and PRs?
3. **Target Deployment Profile:** Start purely **local-first (Docker Compose)** and later deploy to a VPS/cloud (e.g., Hetzner + Cloudflare R2), or plan for a free/low-cost static+serverless deployment from early PRs?
4. **Initial Focus Region for Deep Validation:** Nationwide Austria from PR #2 onward, with **Upper Austria (Hausruckviertel / Welser Heide / Salzkammergut / Dachstein)** as our flagship high-detail verification corridor (pairing `hydro.ooe.gv.at` groundwater + Alpine glacier/snowline + Danube/Traun hydrology)?
