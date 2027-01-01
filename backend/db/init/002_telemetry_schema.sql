-- Telemetry schema for GeoSphereAustria Digital Climate Twin (PR #3)
-- Shared across meteorological stations (TAWES), hydrographic gauges (eHYD, hydro.ooe.gv.at),
-- and future sensor networks.

CREATE TABLE IF NOT EXISTS stations (
    station_id TEXT PRIMARY KEY,
    provider TEXT NOT NULL,
    external_id TEXT NOT NULL,
    name TEXT NOT NULL,
    bundesland TEXT,
    elevation_m DOUBLE PRECISION,
    geom GEOMETRY(Point, 4326) NOT NULL,
    parameters JSONB NOT NULL DEFAULT '[]'::jsonb,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (provider, external_id)
);

CREATE INDEX IF NOT EXISTS idx_stations_geom ON stations USING GIST (geom);
CREATE INDEX IF NOT EXISTS idx_stations_provider ON stations (provider);
CREATE INDEX IF NOT EXISTS idx_stations_bundesland ON stations (bundesland);

CREATE TABLE IF NOT EXISTS observations (
    station_id TEXT NOT NULL REFERENCES stations (station_id) ON DELETE CASCADE,
    observed_at TIMESTAMPTZ NOT NULL,
    parameter_code TEXT NOT NULL,
    value DOUBLE PRECISION NOT NULL,
    unit TEXT NOT NULL,
    quality_flag TEXT NOT NULL DEFAULT 'raw',
    provenance_tier TEXT NOT NULL DEFAULT 'observed',
    PRIMARY KEY (station_id, observed_at, parameter_code)
);

SELECT create_hypertable(
    'observations',
    by_range('observed_at'),
    if_not_exists => TRUE
);

CREATE INDEX IF NOT EXISTS idx_observations_param_time
    ON observations (parameter_code, observed_at DESC);

ALTER TABLE observations SET (
    timescaledb.compress,
    timescaledb.compress_segmentby = 'station_id, parameter_code',
    timescaledb.compress_orderby = 'observed_at DESC'
);

SELECT add_compression_policy('observations', INTERVAL '7 days', if_not_exists => TRUE);

CREATE TABLE IF NOT EXISTS ingestion_runs (
    run_id BIGSERIAL PRIMARY KEY,
    provider TEXT NOT NULL,
    dataset_id TEXT NOT NULL,
    status TEXT NOT NULL,
    started_at TIMESTAMPTZ NOT NULL,
    finished_at TIMESTAMPTZ,
    stations_upserted INTEGER NOT NULL DEFAULT 0,
    observations_upserted INTEGER NOT NULL DEFAULT 0,
    latest_observation_at TIMESTAMPTZ,
    error_message TEXT
);

CREATE INDEX IF NOT EXISTS idx_ingestion_runs_provider_started
    ON ingestion_runs (provider, started_at DESC);
