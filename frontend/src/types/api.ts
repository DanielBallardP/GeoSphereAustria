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
