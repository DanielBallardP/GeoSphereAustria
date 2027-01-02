import type { FeatureCollection } from "geojson";
import type { SectorAdaptationResponse } from "../types/adaptation";
import type {
  ClimateCubeStatusResponse,
  GemeindeSearchResponse,
  HealthResponse,
  MapConfigResponse,
  SourceRegistryResponse,
  SystemStatusResponse,
} from "../types/api";
import type { CompareSummaryResponse } from "../types/compare";
import type { InspectRequestPayload, InspectResponse } from "../types/inspect";
import type {
  AlpineHazardCollectionResponse,
  BundeslandSummaryCollection,
  ClimateSurfaceResponse,
  ForestVitalityCollectionResponse,
  GlacierCollectionResponse,
  GroundwaterBodyFeatureCollection,
  HoraFloodCollectionResponse,
  IngestionRunStatus,
  IngestionStatusResponse,
  RiverGaugeCollectionResponse,
  ScenariosCatalogResponse,
  SoilRetentionCollectionResponse,
  StationFeatureCollection,
  TemporalQueryParams,
  UrbanHeatCollectionResponse,
} from "../types/layers";

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? "/api";

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    cache: "no-store",
    ...init,
    headers: { Accept: "application/json", ...(init?.headers ?? {}) },
  });
  if (!response.ok) {
    throw new Error(`Request failed (${response.status}): ${url}`);
  }
  return (await response.json()) as T;
}

function temporalSearchParams(params?: TemporalQueryParams): string {
  if (!params) return "";
  const sp = new URLSearchParams({
    year: String(params.year),
    scenario: params.scenario,
    season: params.season,
    quantile: params.quantile,
  });
  return `?${sp.toString()}`;
}

export function fetchHealth(signal?: AbortSignal): Promise<HealthResponse> {
  return fetchJson<HealthResponse>("/health", { signal });
}

export function fetchSystemStatus(signal?: AbortSignal): Promise<SystemStatusResponse> {
  return fetchJson<SystemStatusResponse>(`${API_BASE}/v1/system/status`, { signal });
}

export function fetchSources(signal?: AbortSignal): Promise<SourceRegistryResponse> {
  return fetchJson<SourceRegistryResponse>(`${API_BASE}/v1/sources`, { signal });
}

export function fetchMapConfig(signal?: AbortSignal): Promise<MapConfigResponse> {
  return fetchJson<MapConfigResponse>(`${API_BASE}/v1/map/config`, { signal });
}

export function fetchScenariosCatalog(signal?: AbortSignal): Promise<ScenariosCatalogResponse> {
  return fetchJson<ScenariosCatalogResponse>(`${API_BASE}/v1/scenarios`, { signal });
}

export function fetchClimateCubeStatus(
  signal?: AbortSignal
): Promise<ClimateCubeStatusResponse> {
  return fetchJson<ClimateCubeStatusResponse>(`${API_BASE}/v1/scenarios/cube-status`, { signal });
}

export function fetchClimateSurface(
  params?: TemporalQueryParams,
  signal?: AbortSignal
): Promise<ClimateSurfaceResponse> {
  return fetchJson<ClimateSurfaceResponse>(
    `${API_BASE}/v1/layers/climate-surface${temporalSearchParams(params)}`,
    { signal }
  );
}

export type DrapedRasterVariable =
  | "temperature"
  | "precipitation"
  | "aridity_spei"
  | "snow_snowline";

export function buildClimateRasterUrl(
  variable: DrapedRasterVariable,
  params: TemporalQueryParams,
  deltaMode: boolean,
  revisionKey?: string
): string {
  const sp = new URLSearchParams({
    variable,
    year: String(params.year),
    scenario: params.scenario,
    season: params.season,
    quantile: params.quantile,
    delta: deltaMode ? "1" : "0",
  });
  if (revisionKey) sp.set("rev", revisionKey);
  return `${API_BASE}/v1/layers/climate-raster.png?${sp.toString()}`;
}

export function fetchGroundwaterBodies(
  params?: TemporalQueryParams,
  signal?: AbortSignal
): Promise<GroundwaterBodyFeatureCollection> {
  return fetchJson<GroundwaterBodyFeatureCollection>(
    `${API_BASE}/v1/hydro/groundwater-bodies${temporalSearchParams(params)}`,
    { signal }
  );
}

export function fetchRiverGauges(
  params?: TemporalQueryParams,
  signal?: AbortSignal
): Promise<RiverGaugeCollectionResponse> {
  return fetchJson<RiverGaugeCollectionResponse>(
    `${API_BASE}/v1/hydro/river-gauges${temporalSearchParams(params)}`,
    { signal }
  );
}

export function fetchGlaciers(
  params: Pick<TemporalQueryParams, "year" | "scenario" | "quantile">,
  signal?: AbortSignal
): Promise<GlacierCollectionResponse> {
  const sp = new URLSearchParams({
    epoch: String(params.year),
    scenario: params.scenario,
    quantile: params.quantile,
  });
  return fetchJson<GlacierCollectionResponse>(`${API_BASE}/v1/cryosphere/glaciers?${sp}`, {
    signal,
  });
}

export function fetchSoilRetention(
  params?: TemporalQueryParams,
  signal?: AbortSignal
): Promise<SoilRetentionCollectionResponse> {
  return fetchJson<SoilRetentionCollectionResponse>(
    `${API_BASE}/v1/layers/soil-retention${temporalSearchParams(params)}`,
    { signal }
  );
}

export function fetchHoraFloodZones(
  params?: TemporalQueryParams,
  signal?: AbortSignal
): Promise<HoraFloodCollectionResponse> {
  return fetchJson<HoraFloodCollectionResponse>(
    `${API_BASE}/v1/layers/hora-flood-zones${temporalSearchParams(params)}`,
    { signal }
  );
}

export function fetchAlpineHazards(
  params?: TemporalQueryParams,
  signal?: AbortSignal
): Promise<AlpineHazardCollectionResponse> {
  return fetchJson<AlpineHazardCollectionResponse>(
    `${API_BASE}/v1/layers/alpine-hazards${temporalSearchParams(params)}`,
    { signal }
  );
}

export function fetchForestVitality(
  params?: TemporalQueryParams,
  signal?: AbortSignal
): Promise<ForestVitalityCollectionResponse> {
  return fetchJson<ForestVitalityCollectionResponse>(
    `${API_BASE}/v1/layers/forest-vitality${temporalSearchParams(params)}`,
    { signal }
  );
}

export function fetchUrbanHeat(
  params?: TemporalQueryParams,
  signal?: AbortSignal
): Promise<UrbanHeatCollectionResponse> {
  return fetchJson<UrbanHeatCollectionResponse>(
    `${API_BASE}/v1/layers/urban-heat${temporalSearchParams(params)}`,
    { signal }
  );
}

export function fetchBundeslaenderGeoJson(signal?: AbortSignal): Promise<FeatureCollection> {
  return fetchJson<FeatureCollection>(`${API_BASE}/v1/regions/bundeslaender`, {
    signal,
    cache: "default",
  });
}

export function fetchBezirkeGeoJson(signal?: AbortSignal): Promise<FeatureCollection> {
  return fetchJson<FeatureCollection>(`${API_BASE}/v1/regions/bezirke`, {
    signal,
    cache: "default",
  });
}

export function fetchRegionalSummary(
  params?: TemporalQueryParams,
  signal?: AbortSignal
): Promise<BundeslandSummaryCollection> {
  return fetchJson<BundeslandSummaryCollection>(
    `${API_BASE}/v1/regions/summary${temporalSearchParams(params)}`,
    { signal }
  );
}

export function fetchCompareSummary(
  left: TemporalQueryParams,
  right: TemporalQueryParams,
  signal?: AbortSignal
): Promise<CompareSummaryResponse> {
  const sp = new URLSearchParams({
    year_a: String(left.year),
    scenario_a: left.scenario,
    season_a: left.season,
    quantile_a: left.quantile,
    year_b: String(right.year),
    scenario_b: right.scenario,
    season_b: right.season,
    quantile_b: right.quantile,
  });
  return fetchJson<CompareSummaryResponse>(
    `${API_BASE}/v1/layers/compare-summary?${sp.toString()}`,
    { signal }
  );
}

export function fetchSectorAdaptation(
  params: Pick<TemporalQueryParams, "year" | "scenario" | "quantile"> & {
    adaptationLevelPct: number;
  },
  signal?: AbortSignal
): Promise<SectorAdaptationResponse> {
  const sp = new URLSearchParams({
    year: String(params.year),
    scenario: params.scenario,
    quantile: params.quantile,
    adaptation_level_pct: String(params.adaptationLevelPct),
  });
  return fetchJson<SectorAdaptationResponse>(`${API_BASE}/v1/adaptation/sectors?${sp.toString()}`, {
    signal,
  });
}

export function fetchStations(signal?: AbortSignal): Promise<StationFeatureCollection> {
  return fetchJson<StationFeatureCollection>(`${API_BASE}/v1/stations`, { signal });
}

export function syncAllLiveProviders(): Promise<IngestionStatusResponse> {
  return fetchJson<IngestionStatusResponse>(`${API_BASE}/v1/ingestion/sync-all`, {
    method: "POST",
  });
}

export function syncSingleProvider(providerId: string): Promise<IngestionRunStatus> {
  return fetchJson<IngestionRunStatus>(
    `${API_BASE}/v1/ingestion/sync/${encodeURIComponent(providerId)}`,
    { method: "POST" }
  );
}

export function searchGemeindenApi(
  query: string,
  limit = 10,
  signal?: AbortSignal
): Promise<GemeindeSearchResponse> {
  const sp = new URLSearchParams({ q: query.trim(), limit: String(limit) });
  return fetchJson<GemeindeSearchResponse>(
    `${API_BASE}/v1/regions/gemeinden/search?${sp.toString()}`,
    { signal }
  );
}

export function inspectLocation(
  payload: InspectRequestPayload,
  signal?: AbortSignal
): Promise<InspectResponse> {
  return fetchJson<InspectResponse>(`${API_BASE}/v1/inspect`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal,
  });
}
