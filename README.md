# GeoSphereAustria — Digital Climate Twin of Austria

An open-source, browser-based **3D Digital Climate Twin of Austria** modeling historical, live, and projected meteorological, hydrological, groundwater (*Grundwasserspiegel*), aridity (SPEI), snowline, and Alpine glacier dynamics draped over Austria's 3D topography.

## Architecture & Specifications
- [High-Level Specification & Data Catalog](docs/specs/high-level-spec.md)
- [Detailed Sub-Task Specifications & 10-PR Roadmap](docs/specs/subtask-specs.md)

## Tech Stack
- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, MapLibre GL JS v5 + deck.gl *(PR #2+)*, Apache ECharts *(PR #8)*
- **Backend:** Python 3.12+, FastAPI, Pydantic v2, TiTiler (COG/Zarr raster tiling)
- **Storage:** PostgreSQL 16 + PostGIS + TimescaleDB (stations & time series), MinIO / S3 (Zarr climate cubes, COGs, PMTiles, Terrain-RGB)

## Quickstart (Local Development)

### Option 1: Docker Compose (Full Stack)
```bash
cp .env.example .env
docker compose up --build
```
- **Frontend:** http://localhost:5173
- **API & OpenAPI Docs:** http://localhost:8000/docs
- **TiTiler:** http://localhost:8081/docs
- **MinIO Console:** http://localhost:9001

### Option 2: Run Services Directly
**Backend:**
```bash
cd backend
python -m venv .venv
# Activate venv, then:
pip install -e ".[dev]"
uvicorn app.main:app --reload --port 8000
```

**Frontend:**
```bash
cd frontend
npm install
npm run dev
```

## Open Data Attribution
All integrated environmental, hydrological, topographic, and climatological datasets are Austrian Open Government Data (OGD, predominantly **CC BY 4.0**) or open scientific archives. See `backend/app/data/sources.yaml` and the in-app **Data Sources & Attribution** panel for full provenance and license notices.

## License
Source code is licensed under the [MIT License](LICENSE).
