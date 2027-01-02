import type { ClimateScenarioId, EnsembleQuantile, TimeMode } from "./layers";

export type SectorStatusTier = "resilient" | "shifting" | "vulnerable";

export interface HydropowerSiteResult {
  site_id: string;
  name: string;
  operator: string;
  bundesland: string;
  river_or_group: string;
  latitude: number;
  longitude: number;
  plant_type: string;
  glacier_dependency_pct: number;
  baseline_gwh_yr: number;
  projected_gwh_yr: number;
  winter_shift_pct: number;
  summer_shift_pct: number;
  annual_shift_pct: number;
  status_tier: SectorStatusTier;
  adaptation_note: string;
}

export interface SnowmakingSiteResult {
  site_id: string;
  name: string;
  bundesland: string;
  latitude: number;
  longitude: number;
  base_elevation_m: number;
  summit_elevation_m: number;
  baseline_snow_days: number;
  projected_snow_days: number;
  snowmaking_hours_nov_dec: number;
  reliability_pct: number;
  status_tier: SectorStatusTier;
  adaptation_note: string;
}

export interface AgricultureRegionResult {
  region_id: string;
  name: string;
  bundesland: string;
  latitude: number;
  longitude: number;
  dominant_crops: string;
  baseline_gdd_10c: number;
  projected_gdd_10c: number;
  baseline_irrigation_deficit_mm: number;
  projected_irrigation_deficit_mm: number;
  delta_irrigation_mm: number;
  heat_stress_days_yr: number;
  status_tier: SectorStatusTier;
  adaptation_note: string;
}

export interface AdaptationPortfolioSummary {
  total_hydro_baseline_gwh: number;
  total_hydro_projected_gwh: number;
  hydro_annual_shift_pct: number;
  viable_ski_regions: number;
  total_ski_regions: number;
  mean_snowmaking_reliability_pct: number;
  mean_irrigation_deficit_mm: number;
  severe_agri_regions: number;
}

export interface SectorAdaptationResponse {
  year: number;
  time_mode: TimeMode;
  scenario: ClimateScenarioId;
  quantile: EnsembleQuantile;
  adaptation_level_pct: number;
  austria_temp_delta_c: number;
  summary: AdaptationPortfolioSummary;
  hydropower: HydropowerSiteResult[];
  snowmaking: SnowmakingSiteResult[];
  agriculture: AgricultureRegionResult[];
  attribution: string;
}
