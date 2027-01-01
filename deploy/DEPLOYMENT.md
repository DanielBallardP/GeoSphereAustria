# Production Deployment Blueprint — GeoSphereAustria

This deployment blueprint is designed for a lean, EU-hosted single-node stack costing **~€20–35/month** while serving smooth 3D MapLibre + deck.gl visualizations and automated 15-minute live Austrian Open Government Data synchronization.

## Recommended Infrastructure
| Component | Recommended Provider | Est. Monthly Cost |
| :--- | :--- | :--- |
| Compute + TimescaleDB + API + Caddy TLS | **Hetzner Cloud CPX31** (4 vCPU, 8 GB RAM, 160 GB NVMe, Falkenstein/Nuremberg EU) | ~€15 / mo |
| Object Storage (BEV Terrain-RGB, Zarr, COG, PMTiles) | **Cloudflare R2** (zero egress fees) or Hetzner Object Storage | ~€2–10 / mo |
| DNS + Optional CDN Cache | **Cloudflare** (Free Tier) | €0 / mo |

## 1. Prepare Environment File
Create `deploy/.env.prod` (never commit secrets):

```env
DOMAIN=climate.yourdomain.at
CORS_ORIGINS=https://climate.yourdomain.at
POSTGRES_USER=geosphere
POSTGRES_PASSWORD=replace-with-strong-random-password
POSTGRES_DB=geosphere_austria
AUTO_SYNC_INTERVAL_SECONDS=900

# Optional: Cloudflare R2 / S3 bucket hosting BEV ALS-DGM Terrarium tiles & Zarr cubes
S3_ENDPOINT_URL=https://<account-id>.r2.cloudflarestorage.com
S3_ENDPOINT_HOST=<account-id>.r2.cloudflarestorage.com
S3_HTTPS=YES
S3_BUCKET=geosphere-austria
S3_ACCESS_KEY_ID=<r2-access-key>
S3_SECRET_ACCESS_KEY=<r2-secret-key>

# Optional: activates 10m/5m BEV ALS-DGM as the default 3D terrain provider
BEV_TERRAIN_TILES_URL=https://tiles.yourdomain.at/terrain-bev/{z}/{x}/{y}.png
```

## 2. Launch the Production Stack
```bash
docker compose -f deploy/docker-compose.prod.yml --env-file deploy/.env.prod up -d --build
```

Caddy automatically provisions and renews Let's Encrypt TLS certificates for `$DOMAIN`, routes `/api/*` and `/health` to FastAPI, `/tiles/*` to TiTiler, and serves the static Vite SPA via gzip-compressed Nginx with immutable `/assets/*` caching.

## 3. Build & Upload BEV High-Resolution 3D Terrain (Optional Upgrade)
By default, the app uses AWS Mapzen Terrarium global DEM tiles out of the box. To upgrade Austria's 3D Alps to **BEV 10m/5m ALS-DGM (CC BY 4.0)**:

```bash
python pipelines/build_bev_terrain.py \
  --bev-dgm /data/bev_dgm_10m.tif \
  --copernicus-dem /data/copernicus_glo30_buffer.tif \
  --output-dir /data/terrain-bev \
  --min-zoom 5 --max-zoom 13
```
Upload `/data/terrain-bev/` to your Cloudflare R2 bucket and set `BEV_TERRAIN_TILES_URL` in `deploy/.env.prod`. The API's `/api/v1/map/config` automatically promotes `bev_als_dgm` to the default terrain provider.

## 4. Automated Backups & Observability
- **Health & Freshness UI:** Click the top-right `API v0.1.0` badge inside the web app or query `GET /api/v1/system/status` to monitor uptime, storage backend, circuit-breaker states, and per-provider sync freshness across GeoSphere TAWES, eHYD, Land OÖ, Tirol, and Kärnten.
- **Database Backups:** Schedule a nightly `pg_dump` cron on the host:
  ```bash
  0 3 * * * docker exec gsa-postgres-prod pg_dump -U geosphere -Fc geosphere_austria > /backups/geosphere_$(date +\%F).dump
  ```
- **HTTP Caching:** Static catalog endpoints return `Cache-Control: public, max-age=3600`, historical/future climate projections return `max-age=900`, live telemetry returns `max-age=120`, and `/health` + `/api/v1/system/status` return `no-store`.
