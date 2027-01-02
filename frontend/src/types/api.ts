export type DataSourceCategory =
  | "meteorology"
  | "hydrography"
  | "topography"
  | "cryosphere"
  | "soil_landcover"
  | "climate_scenarios"
  | "hazards";

export type ProvenanceTier =
  | "observed"
  | "reanalysis"
  | "projection_ensemble"
  | "modeled_impact"
  | "reference_geodata";

export type IntegrationStatus = "planned" | "active" | "degraded";

export interface DataSource {
  id: string;
  name: string;
  provider: string;
  category: DataSourceCategory;
  provenance_tier: ProvenanceTier;
  license: string;
  attribution: string;
  url: string;
  api_endpoint: string | null;
  spatial_resolution: string;
  temporal_resolution: string;
  coverage: string;
  update_cadence: string;
  target_pr: string;
  status: IntegrationStatus;
  description: string;
}

export interface SourceRegistryResponse {
  total: number;
  sources: DataSource[];
}

export interface ServiceComponentHealth {
  name: string;
  status: string;
  detail: string;
}

export interface HealthResponse {
  status: string;
  version: string;
  environment: string;
  timestamp_utc: string;
  components: ServiceComponentHealth[];
}

export type ProviderHealthState = "idle" | "healthy" | "degraded" | "circuit_open";

export interface ProviderOperationalStatus {
  provider_id: string;
  display_name: string;
  cadence: string;
  status: ProviderHealthState;
  stations_upserted: number;
  observations_upserted: number;
  last_sync_at: string | null;
  latest_observation_at: string | null;
  consecutive_failures: number;
  circuit_open_until: string | null;
  error_message: string | null;
}

export interface SystemStatusResponse {
  status: string;
  app_version: string;
  environment: string;
  uptime_seconds: number;
  storage_backend: string;
  auto_sync_enabled: boolean;
  auto_sync_interval_seconds: number;
  next_scheduled_sync_at: string | null;
  total_stations: number;
  total_active_sources: number;
  providers: ProviderOperationalStatus[];
}

export interface CameraConfig {
  longitude: number;
  latitude: number;
  zoom: number;
  pitch: number;
  bearing: number;
  exaggeration: number;
}

export interface TerrainProviderConfig {
  id: string;
  name: string;
  encoding: "terrarium" | "mapbox";
  tiles: string[];
  tile_size: number;
  maxzoom: number;
  attribution: string;
  source_id: string | null;
  is_default: boolean;
}

export interface BasemapConfig {
  id: string;
  name: string;
  description: string;
  tiles: string[];
  tile_size: number;
  maxzoom: number;
  attribution: string;
  supports_overlay_labels: boolean;
  dark_filter: boolean;
  source_id: string;
}

export interface MapConfigResponse {
  country_bbox: [number, number, number, number];
  max_bounds: [number, number, number, number];
  default_camera: CameraConfig;
  overlay_labels_tiles: string[];
  terrain_providers: TerrainProviderConfig[];
  basemaps: BasemapConfig[];
}

export type PlaceCategory = "city" | "peak" | "glacier" | "lake" | "aquifer";

export interface AustrianPlace {
  id: string;
  name: string;
  bundesland: string;
  category: PlaceCategory;
  longitude: number;
  latitude: number;
  elevationM: number;
  recommendedZoom: number;
  recommendedPitch: number;
  recommendedBearing?: number;
  subtitle: string;
  plz?: string;
}

export interface GemeindeSearchItem {
  gkz: string;
  name: string;
  bundesland: string;
  bezirk: string;
  plz: string[];
  primary_plz: string;
  latitude: number;
  longitude: number;
  elevation_m: number;
}

export interface GemeindeSearchResponse {
  query: string;
  total_indexed: number;
  total: number;
  results: GemeindeSearchItem[];
}

export interface ClimateCubeStatusResponse {
  schema_version: string;
  cube_active: boolean;
  engine: "zarr_xarray" | "compact_grid" | "parametric_fallback";
  ensemble_generation: string;
  source_label: string;
  resolution_km: number | null;
  model_count: number | null;
  real_dem_active: boolean;
  cog_streaming_active: boolean;
  gridded_rasters_official: boolean;
  oeks26_schema_ready: boolean;
}

export interface CameraPreset {
  id: string;
  label: string;
  labelDe?: string;
  subtitle: string;
  subtitleDe?: string;
  longitude: number;
  latitude: number;
  zoom: number;
  pitch: number;
  bearing: number;
}

export interface CursorTelemetry {
  longitude: number | null;
  latitude: number | null;
  elevationM: number | null;
  zoom: number;
  pitch: number;
  bearing: number;
}
