# KlimaAtlas 3D Österreich — Phase 3 Roadmap ("Citizen Launch")

> **Status:** Complete (PRs #20–#26 delivered across all 7 Citizen Launch milestones)  
> **Approved Decisions:**
> - **Public Brand Name:** **KlimaAtlas 3D Österreich** (GitHub repo remains `DanielBallardP/GeoSphereAustria`; prominent CC BY 4.0 data attribution to GeoSphere Austria, eHYD/BMLUK, BEV, BFW, and state hydrography services)
> - **Default Language:** Austrian German (`de-AT`) on first visit, with `DE | EN` switcher persisted in `localStorage`
> - **Austrian *Impressum*:** Environment-configurable (`VITE_IMPRESSUM_*`) with safe open-source defaults (no personal home address committed to git)
> - **Landing Experience:** Guided Citizen Mode (*"Mein Ort im Klimawandel"*) on first visit, with a prominent 1-click *"Expertenmodus"* toggle for the full 13-layer 3D GIS HUD

---

## Phase 3 Delivery Roadmap (7 Iterative PRs)

| Step | Branch / PR | Title | Core Deliverables |
| :--- | :--- | :--- | :--- |
| **3.1a** | `feat/phase3-1a-security-perf-live-year` (**PR #20**) | **Security Hardening, Lazy Layer Fetching & Dynamic Live Year** | Fail-closed `ADMIN_API_TOKEN` auth on `POST /api/v1/ingestion/sync*`, Caddy external block on `/api/v1/ingestion/sync*`, sliding-window IP rate limiter, remove public manual sync buttons from citizen UI, lazy-fetch only enabled layers (cutting slider fan-out by ~70%), dynamic `LIVE_YEAR` (no 2028 drift), align docs with the 7 registered live connectors. |
| **3.1b** | `feat/phase3-1b-brand-legal-provenance` (**PR #21**) | **Independent Rebrand, Legal Compliance & 3-Tier Honest Provenance** | Rebrand public UI/HTML/exports to **KlimaAtlas 3D Österreich**, default language `de-AT`, explicit 3-tier provenance badges (*Live Messdaten* / *Offizielle Geodaten* / *Vereinfachtes Klimamodell*), legal hazard disclaimers (`hora.gv.at`, `lawinen.report`), Austrian *Impressum* (§ 25 MedienG / § 5 ECG), *Datenschutzerklärung* (DSGVO), *Haftungsausschluss*, localized `Sources` & `Methodology` modals. |
| **3.2a** | `feat/phase3-2a-gemeinden-plz-search` (**PR #22**) | **All ~2,093 Austrian *Gemeinden* & PLZ Search** | Compact (<200 KB gzipped) CC BY 4.0 dataset of all ~2,093 Austrian municipalities + 4-digit PLZ codes, upgraded `PlaceSearchBar` instant PLZ/municipality search, backend Inspector reverse geocoding across all Austrian *Gemeinden* + exact Bezirk polygons. |
| **3.2b** | `feat/phase3-2b-citizen-mode-mobile` (**PR #23**) | **Guided Citizen Entry Mode (*"Mein Ort"*) & Responsive Mobile UX** | Default Citizen Mode (*"PLZ oder Gemeinde eingeben → Heute vs. 2050 (+2 °C / +3 °C)"* in 4 plain-language KPIs) + 4 curated Austrian climate stories + 1-click *"Expertenmodus"* switch; responsive mobile bottom-sheet drawers and single-canvas WebGL2 guard on small screens. |
| **3.3a** | `feat/phase3-3a-real-dem-ogd-vectors` (**PR #24**) | **Real Austria DEM Sampling & Authentic OGD Geometries** | Replace parametric Gaussian elevation bumps with a real bundled Austria DEM elevation grid (Copernicus GLO-30 / BEV DGM) for physically authentic lapse-rate rasters, snowlines, and Inspector elevations; upgrade glacier/aquifer/hazard polygons to authentic open CC BY 4.0 geometries wherever openly available. |
| **3.3b** | `feat/phase3-3b-gridded-cubes-oeks26` (**PR #25**) | **Gridded Climate Cubes & ÖKS26-Ready Schema** | Wire backend (`scenarios.py`, `raster_renderer.py`, `inspector.py`) to read actual ingested gridded scenario cubes (`scenarios_1km.zarr` / GeoSphere COGs) with automatic provenance tier upgrade and seamless calibrated fallback; align pipeline schema for **ÖKS26** (CMIP6 / EURO-CORDEX). |
| **3.4** | `feat/phase3-4-analogs-daily-norm-og` (**PR #26**) | **Citizen Storytelling: Climate Analogs, Daily Anomaly & Social Share Cards** | Climate analog cities (*"Klimazwilling-Städte"*, e.g. Linz +3 °C ≈ Bozen/Bologna), live TAWES readings vs. `1991–2020` daily climatological norm badges, and dynamic Open Graph social preview cards for shared *Gemeinde* links. |
