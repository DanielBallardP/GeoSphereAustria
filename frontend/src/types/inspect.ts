import type {
  ClimateScenarioId,
  EnsembleQuantile,
  GroundwaterStatusClass,
  SeasonId,
  TimeMode,
} from "./layers";

export type TrajectoryMetricId = "temperature_c" | "spei_3m" | "precip_anomaly_pct";

export interface InspectTarget {
  latitude: number;
  longitude: number;
  elevationM: number | null;
}

export interface InspectRequestPayload {
  latitude: number;
  longitude: number;
  elevation_m?: number | null;
  year: number;
  scenario: ClimateScenarioId;
  season: SeasonId;
  quantile: EnsembleQuantile;
}

export interface NearestStationInfo {
  station_id: string;
  name: string;
  provider: string;
  bundesland: string | null;
  distance_km: number;
  elevation_m: number | null;
  primary_parameter: string | null;
  primary_value: number | null;
  primary_unit: string | null;
  observed_at: string | null;
  daily_norm_c?: number | null;
  daily_anomaly_c?: number | null;
}

export interface ClimateAnalogInfo {
  city_name: string;
  country: string;
  country_en: string;
  analog_annual_mean_c: number;
  analog_summer_mean_c: number;
  distance_south_km: number;
  similarity_score_pct: number;
  summary_de: string;
  summary_en: string;
}

export interface EnclosingAquiferInfo {
  body_id: string;
  name: string;
  bundesland: string;
  aquifer_type: "porous" | "karst" | "fractured";
  interpolation_allowed: boolean;
  status_class: GroundwaterStatusClass;
  mean_anomaly_cm: number | null;
  provenance_tier: string;
  model_r2: number | null;
}

export interface ClimateKpi {
  id: string;
  label: string;
  baseline_1991_2020: number;
  selected_value: number;
  delta: number;
  unit: string;
  interpretation: string;
}

export interface MultiScenarioPoint {
  year: number;
  historical: number | null;
  gwl_1_5: number | null;
  gwl_2_0: number | null;
  gwl_3_0: number | null;
  gwl_4_0: number | null;
  selected_p10: number | null;
  selected_p90: number | null;
}

export interface TrajectorySeriesBundle {
  temperature_c: MultiScenarioPoint[];
  spei_3m: MultiScenarioPoint[];
  precip_anomaly_pct: MultiScenarioPoint[];
}

export interface InspectResponse {
  latitude: number;
  longitude: number;
  elevation_m: number;
  location_label: string;
  bundesland: string;
  nearest_landmark_km: number;
  year: number;
  time_mode: TimeMode;
  scenario: ClimateScenarioId;
  season: SeasonId;
  quantile: EnsembleQuantile;
  snowline_0c_elevation_m: number;
  kpis: ClimateKpi[];
  climate_analog?: ClimateAnalogInfo | null;
  enclosing_aquifer: EnclosingAquiferInfo | null;
  nearest_weather_station: NearestStationInfo | null;
  nearest_hydro_station: NearestStationInfo | null;
  trajectories: TrajectorySeriesBundle;
  attribution: string;
}
