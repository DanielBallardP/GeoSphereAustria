# Geospatial & Climate Batch Pipelines

This directory holds reproducible ETL and preprocessing pipelines for static, archived, and projected Austrian geospatial datasets:

- **PR #2:** `build_admin_pmtiles.py` — BEV *Verwaltungsgrenzen (VGD)* -> `austria_admin.pmtiles`
- **PR #3:** GeoSphere SPARTACUS / WINFORE / SNOWGRID-CL NetCDF -> Zarr archival ingestion
- **PR #4:** `build_hydro_pmtiles.py` — WISA *Grundwasserkörper* & catchments -> PostGIS + `austria_hydro.pmtiles`
- **PR #7:** `ingest_climate_scenarios.py` — ÖKS15 / CCCA EURO-CORDEX + APCC AAR2 GWL calibration -> `scenarios_1km.zarr`
- **PR #9:** `build_bev_terrain.py` — BEV ALS-DGM 10m/1m + Copernicus GLO-30 border blend -> `austria_bev_terrain.pmtiles`
