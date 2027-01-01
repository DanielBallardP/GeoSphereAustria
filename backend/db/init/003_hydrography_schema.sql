-- Hydrography & Groundwater schema for GeoSphereAustria Digital Climate Twin (Roadmap Step 4)
-- Models official WISA Grundwasserkörper (porous vs karst/fractured) and 1991-2020 station baselines.

CREATE TABLE IF NOT EXISTS groundwater_bodies (
    body_id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    bundesland TEXT NOT NULL,
    aquifer_type TEXT NOT NULL CHECK (aquifer_type IN ('porous', 'karst', 'fractured')),
    interpolation_allowed BOOLEAN NOT NULL DEFAULT TRUE,
    area_km2 DOUBLE PRECISION,
    geom GEOMETRY(MultiPolygon, 4326) NOT NULL,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_groundwater_bodies_geom
    ON groundwater_bodies USING GIST (geom);

CREATE TABLE IF NOT EXISTS station_baselines (
    station_id TEXT NOT NULL REFERENCES stations (station_id) ON DELETE CASCADE,
    parameter_code TEXT NOT NULL,
    calendar_month SMALLINT NOT NULL CHECK (calendar_month BETWEEN 1 AND 12),
    reference_period TEXT NOT NULL DEFAULT '1991-2020',
    p10 DOUBLE PRECISION NOT NULL,
    p25 DOUBLE PRECISION NOT NULL,
    p50 DOUBLE PRECISION NOT NULL,
    p75 DOUBLE PRECISION NOT NULL,
    p90 DOUBLE PRECISION NOT NULL,
    mean_value DOUBLE PRECISION NOT NULL,
    unit TEXT NOT NULL,
    PRIMARY KEY (station_id, parameter_code, calendar_month, reference_period)
);
