import type { ProvenanceTier } from "./api";

export type ClimateLayerId =
  | "temperature"
  | "precipitation"
  | "groundwater"
  | "aridity_spei"
  | "snow_snowline"
  | "glaciers_gi5";

export type GroundwaterStatusClass =
  | "very_low"
  | "low"
  | "normal"
  | "high"
  | "very_high"
  | "unknown";

export interface ClimateGridCell {
  lon: number;
  lat: number;
  elevation_m: number;
  temp_air_c: number;
  temp_anomaly_c: number;
  precip_mm: number;
  spei_3m: number;
  snow_depth_cm: number;
}

export interface ClimateSurfaceResponse {
  generated_at: string;
  provenance_tier: ProvenanceTier;
  station_sample_count: number;
  cell_size_deg: number;
  snowline_0c_elevation_m: number;
  lapse_rate_c_per_100m: number;
  cells: ClimateGridCell[];
  metadata: Record<string, unknown>;
}

export interface LatestReading {
  value: number;
  unit: string;
  observed_at: string;
  provenance_tier: ProvenanceTier;
}

export interface StationFeature {
  type: "Feature";
  id: string;
  geometry: {
    type: "Point";
    coordinates: [number, number];
  };
  properties: {
    station_id: string;
    provider: string;
    external_id: string;
    name: string;
    bundesland: string | null;
    elevation_m: number | null;
    is_active: boolean;
    parameters: string[];
    latest: Record<string, LatestReading>;
  };
}

export interface StationFeatureCollection {
  type: "FeatureCollection";
  total: number;
  features: StationFeature[];
}

export interface GroundwaterStationSummary {
  station_id: string;
  hzb_number: string | null;
  name: string;
  provider: string;
  gw_level_m_asl: number | null;
  gw_depth_m: number | null;
  observed_at: string | null;
  status_class: GroundwaterStatusClass;
  anomaly_cm: number | null;
}

export interface GroundwaterBodyFeature {
  type: "Feature";
  id: string;
  geometry: {
    type: "Polygon";
    coordinates: [number, number][][];
  };
  properties: {
    body_id: string;
    name: string;
    bundesland: string;
    aquifer_type: "porous" | "karst" | "fractured";
    interpolation_allowed: boolean;
    area_km2: number;
    river_basin: string;
    description: string;
    status_class: GroundwaterStatusClass;
    station_count: number;
    mean_gw_level_m_asl: number | null;
    mean_anomaly_cm: number | null;
    latest_observation_at: string | null;
    stations: GroundwaterStationSummary[];
  };
}

export interface GroundwaterBodyFeatureCollection {
  type: "FeatureCollection";
  total: number;
  features: GroundwaterBodyFeature[];
}

export interface GlacierFeature {
  type: "Feature";
  id: string;
  geometry: {
    type: "Polygon";
    coordinates: [number, number][][];
  };
  properties: {
    glacier_id: string;
    name: string;
    mountain_group: string;
    bundesland: string;
    epoch_year: number;
    inventory_code: string;
    area_km2: number;
    area_1969_km2: number;
    area_loss_pct: number;
    min_elevation_m: number;
    max_elevation_m: number;
    status_note: string;
  };
}

export interface GlacierCollectionResponse {
  type: "FeatureCollection";
  epoch_year: number;
  available_epochs: number[];
  total_glaciers: number;
  total_area_km2: number;
  features: GlacierFeature[];
}

export interface IngestionRunStatus {
  provider: string;
  dataset_id: string;
  status: string;
  started_at: string;
  finished_at: string | null;
  stations_upserted: number;
  observations_upserted: number;
  latest_observation_at: string | null;
  error_message: string | null;
}

export interface IngestionStatusResponse {
  storage_backend: string;
  providers: IngestionRunStatus[];
}

export interface ClimateLayerState {
  id: ClimateLayerId;
  title: string;
  shortTitle: string;
  unit: string;
  provenanceLabel: "Observed" | "Reanalysis" | "Derived";
  visible: boolean;
  opacity: number;
  legendGradient: string;
  legendTicks: string[];
  description: string;
}

export interface MapHoverTooltipData {
  x: number;
  y: number;
  title: string;
  subtitle: string;
  badge?: string;
  metrics: Array<{ label: string; value: string }>;
}
