import type { ProvenanceTier } from "./api";

export type ClimateLayerId =
  | "temperature"
  | "precipitation"
  | "groundwater"
  | "river_gauges"
  | "aridity_spei"
  | "snow_snowline"
  | "glaciers_gi5"
  | "soil_retention"
  | "hora_flood"
  | "alpine_hazards"
  | "forest_vitality"
  | "urban_heat"
  | "regional_summary";

export type GroundwaterStatusClass =
  | "very_low"
  | "low"
  | "normal"
  | "high"
  | "very_high"
  | "unknown";

export type TimeMode = "historical" | "live" | "projection";
export type DataHonestyTier = "live_observed" | "official_geodata" | "simplified_model";
export type ClimateScenarioId = "gwl_1_5" | "gwl_2_0" | "gwl_3_0" | "gwl_4_0";
export type SeasonId = "annual" | "winter" | "spring" | "summer" | "autumn";
export type EnsembleQuantile = "p10" | "p50" | "p90";

export interface TemporalQueryParams {
  year: number;
  scenario: ClimateScenarioId;
  season: SeasonId;
  quantile: EnsembleQuantile;
}

export interface ClimateScenarioDefinition {
  id: ClimateScenarioId;
  name: string;
  short_label: string;
  global_warming_2100_c: number;
  austria_warming_2100_vs_preindustrial_c: number;
  austria_delta_2100_vs_1991_2020_c: number;
  pathway_reference: string;
  color_hex: string;
  description: string;
}

export interface MethodologySection {
  topic: string;
  summary: string;
  sources: string[];
  caveat: string;
}

export interface ScenariosCatalogResponse {
  reference_period: string;
  historical_min_year: number;
  live_year: number;
  projection_max_year: number;
  austria_amplification_factor: number;
  scenarios: ClimateScenarioDefinition[];
  seasons: SeasonId[];
  quantiles: EnsembleQuantile[];
  methodology: MethodologySection[];
}

export interface ClimateGridCell {
  lon: number;
  lat: number;
  elevation_m: number;
  temp_air_c: number;
  temp_anomaly_c: number;
  precip_mm: number;
  precip_anomaly_pct: number;
  spei_3m: number;
  snow_depth_cm: number;
}

export interface ClimateSurfaceResponse {
  generated_at: string;
  year: number;
  time_mode: TimeMode;
  scenario: ClimateScenarioId;
  season: SeasonId;
  quantile: EnsembleQuantile;
  austria_mean_anomaly_c: number;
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
    provenance_tier: string;
    model_r2: number | null;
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
    provenance_tier: ProvenanceTier;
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
  time_mode: TimeMode;
  scenario: ClimateScenarioId;
  quantile: EnsembleQuantile;
  available_epochs: number[];
  total_glaciers: number;
  vanished_count: number;
  total_area_km2: number;
  total_area_1969_km2: number;
  features: GlacierFeature[];
}

export type DroughtVulnerability = "low" | "moderate" | "high" | "extreme";

export interface SoilZoneProperties {
  zone_id: string;
  name: string;
  bundesland: string;
  dominant_soil_type: string;
  nfk_mm: number;
  land_cover_class: string;
  drought_vulnerability: DroughtVulnerability;
  projected_spei_3m: number;
  provenance_tier: string;
  note: string;
}

export interface SoilZoneFeature {
  type: "Feature";
  id: string;
  geometry: {
    type: "Polygon";
    coordinates: [number, number][][];
  };
  properties: SoilZoneProperties;
}

export interface SoilRetentionCollectionResponse {
  type: "FeatureCollection";
  year: number;
  time_mode: TimeMode;
  scenario: ClimateScenarioId;
  season: SeasonId;
  total: number;
  features: SoilZoneFeature[];
}

export interface HoraFloodProperties {
  corridor_id: string;
  river_name: string;
  region: string;
  bundesland: string;
  baseline_return_period_yr: number;
  projected_return_period_yr: number;
  heavy_precip_shift_pct: number;
  hazard_level: string;
  provenance_tier: string;
  exposure_note: string;
}

export interface HoraFloodFeature {
  type: "Feature";
  id: string;
  geometry: {
    type: "Polygon";
    coordinates: [number, number][][];
  };
  properties: HoraFloodProperties;
}

export interface HoraFloodCollectionResponse {
  type: "FeatureCollection";
  year: number;
  time_mode: TimeMode;
  scenario: ClimateScenarioId;
  season: SeasonId;
  total: number;
  features: HoraFloodFeature[];
}

export interface AlpineHazardProperties {
  region_id: string;
  name: string;
  bundesland: string;
  primary_mode: "avalanche_eaws" | "permafrost_rockfall" | string;
  eaws_danger_level: number;
  eaws_label: string;
  permafrost_thaw_index: number;
  critical_elevation_m: number;
  provenance_tier: string;
  advisory_note: string;
}

export interface AlpineHazardFeature {
  type: "Feature";
  id: string;
  geometry: {
    type: "Polygon";
    coordinates: [number, number][][];
  };
  properties: AlpineHazardProperties;
}

export interface AlpineHazardCollectionResponse {
  type: "FeatureCollection";
  year: number;
  time_mode: TimeMode;
  scenario: ClimateScenarioId;
  season: SeasonId;
  quantile: EnsembleQuantile;
  total: number;
  features: AlpineHazardFeature[];
}

export type RiverFloodTier =
  | "low_water"
  | "mean_water"
  | "elevated"
  | "hq1_warning"
  | "hq10_warning"
  | "hq30_warning"
  | "unknown";

export type RiverTrend = "steady" | "rising" | "falling" | "normal" | "unknown";

export interface RiverGaugeProperties {
  station_id: string;
  hzb_number: string | null;
  name: string;
  waterbody: string;
  bundesland: string;
  provider: string;
  elevation_m: number | null;
  discharge_m3s: number | null;
  river_level_cm: number | null;
  water_temp_c: number | null;
  flood_tier: RiverFloodTier;
  trend: RiverTrend;
  hq1_m3s: number | null;
  hq10_m3s: number | null;
  hq30_m3s: number | null;
  hq100_m3s: number | null;
  projected_q_shift_pct: number | null;
  observed_at: string | null;
  provenance_tier: string;
  detail_url: string | null;
}

export interface RiverGaugeFeature {
  type: "Feature";
  id: string;
  geometry: {
    type: "Point";
    coordinates: [number, number];
  };
  properties: RiverGaugeProperties;
}

export interface RiverGaugeCollectionResponse {
  type: "FeatureCollection";
  year: number;
  time_mode: TimeMode;
  total: number;
  warning_count: number;
  by_tier: Record<string, number>;
  features: RiverGaugeFeature[];
}

export type RegionalRiskLevel = "low" | "moderate" | "elevated" | "severe";

export interface BundeslandSummaryProperties {
  iso: string;
  name: string;
  mean_elevation_m: number;
  mean_temp_c: number;
  temp_anomaly_c: number;
  precip_anomaly_pct: number;
  mean_spei_3m: number;
  snowline_0c_elevation_m: number;
  live_station_count: number;
  live_river_alerts: number;
  risk_level: RegionalRiskLevel;
  provenance_tier: string;
}

export interface BundeslandSummaryFeature {
  type: "Feature";
  id: string;
  geometry: {
    type: "MultiPolygon" | "Polygon";
    coordinates: unknown;
  };
  properties: BundeslandSummaryProperties;
}

export interface BundeslandSummaryCollection {
  type: "FeatureCollection";
  attribution: string;
  year: number;
  time_mode: TimeMode;
  scenario: ClimateScenarioId;
  season: SeasonId;
  quantile: EnsembleQuantile;
  total: number;
  features: BundeslandSummaryFeature[];
}

export type ForestRiskTier = "low" | "moderate" | "high" | "critical";
export type UrbanHeatTier = "low" | "moderate" | "high" | "extreme";

export interface ForestZoneProperties {
  zone_id: string;
  name: string;
  bundesland: string;
  mean_elevation_m: number;
  spruce_share_pct: number;
  bark_beetle_generations: number;
  drought_vitality_index: number;
  projected_spei_3m: number;
  two_gen_ceiling_m: number;
  risk_tier: ForestRiskTier;
  provenance_tier: string;
  advisory_note: string;
}

export interface ForestZoneFeature {
  type: "Feature";
  id: string;
  geometry: {
    type: "Polygon";
    coordinates: [number, number][][];
  };
  properties: ForestZoneProperties;
}

export interface ForestVitalityCollectionResponse {
  type: "FeatureCollection";
  year: number;
  time_mode: TimeMode;
  scenario: ClimateScenarioId;
  season: SeasonId;
  quantile: EnsembleQuantile;
  two_gen_ceiling_m: number;
  critical_zones_count: number;
  total: number;
  features: ForestZoneFeature[];
}

export interface UrbanHeatCityProperties {
  city_id: string;
  name: string;
  bundesland: string;
  elevation_m: number;
  population_k: number;
  uhi_intensity_c: number;
  baseline_tropical_nights_yr: number;
  tropical_nights_yr: number;
  delta_tropical_nights: number;
  heatwave_days_yr: number;
  peak_urban_temp_c: number;
  stress_tier: UrbanHeatTier;
  provenance_tier: string;
  adaptation_note: string;
}

export interface UrbanHeatCityFeature {
  type: "Feature";
  id: string;
  geometry: {
    type: "Point";
    coordinates: [number, number];
  };
  properties: UrbanHeatCityProperties;
}

export interface UrbanHeatCollectionResponse {
  type: "FeatureCollection";
  year: number;
  time_mode: TimeMode;
  scenario: ClimateScenarioId;
  season: SeasonId;
  quantile: EnsembleQuantile;
  max_tropical_nights_yr: number;
  extreme_cities_count: number;
  total: number;
  features: UrbanHeatCityFeature[];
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
  dataTier: DataHonestyTier;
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
