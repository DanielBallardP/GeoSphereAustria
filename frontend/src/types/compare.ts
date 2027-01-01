import type {
  ClimateScenarioId,
  EnsembleQuantile,
  SeasonId,
  TimeMode,
} from "./layers";

export interface CompareStateSnapshot {
  year: number;
  time_mode: TimeMode;
  scenario: ClimateScenarioId;
  season: SeasonId;
  quantile: EnsembleQuantile;
  austria_mean_anomaly_c: number;
  snowline_0c_elevation_m: number;
  glacier_area_km2: number;
  glaciers_vanished: number;
  total_glaciers: number;
  hora_hq100_projected_yr: number;
  mean_spei_3m: number;
}

export interface CompareDeltaSummary {
  temp_delta_c: number;
  snowline_shift_m: number;
  glacier_area_change_km2: number;
  glacier_area_change_pct: number;
  hora_return_period_shift_yr: number;
  spei_delta: floatNumber;
}

type floatNumber = number;

export interface CompareSummaryResponse {
  left: CompareStateSnapshot;
  right: CompareStateSnapshot;
  delta: CompareDeltaSummary;
}

export interface ComparePreset {
  id: string;
  label: string;
  left: {
    year: number;
    scenario: ClimateScenarioId;
    season: SeasonId;
  };
  right: {
    year: number;
    scenario: ClimateScenarioId;
    season: SeasonId;
  };
}
