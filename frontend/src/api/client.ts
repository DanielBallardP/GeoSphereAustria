import type { HealthResponse, MapConfigResponse, SourceRegistryResponse } from "../types/api";
import type {
  ClimateSurfaceResponse,
  GlacierCollectionResponse,
  GroundwaterBodyFeatureCollection,
  IngestionStatusResponse,
  StationFeatureCollection,
} from "../types/layers";

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? "/api";

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: { Accept: "application/json", ...(init?.headers ?? {}) },
  });
  if (!response.ok) {
    throw new Error(`Request failed (${response.status}): ${url}`);
  }
  return (await response.json()) as T;
}

export function fetchHealth(signal?: AbortSignal): Promise<HealthResponse> {
  return fetchJson<HealthResponse>("/health", { signal });
}

export function fetchSources(signal?: AbortSignal): Promise<SourceRegistryResponse> {
  return fetchJson<SourceRegistryResponse>(`${API_BASE}/v1/sources`, { signal });
}

export function fetchMapConfig(signal?: AbortSignal): Promise<MapConfigResponse> {
  return fetchJson<MapConfigResponse>(`${API_BASE}/v1/map/config`, { signal });
}

export function fetchClimateSurface(signal?: AbortSignal): Promise<ClimateSurfaceResponse> {
  return fetchJson<ClimateSurfaceResponse>(`${API_BASE}/v1/layers/climate-surface`, { signal });
}

export function fetchGroundwaterBodies(
  signal?: AbortSignal
): Promise<GroundwaterBodyFeatureCollection> {
  return fetchJson<GroundwaterBodyFeatureCollection>(`${API_BASE}/v1/hydro/groundwater-bodies`, {
    signal,
  });
}

export function fetchGlaciers(
  epoch = 2023,
  signal?: AbortSignal
): Promise<GlacierCollectionResponse> {
  return fetchJson<GlacierCollectionResponse>(`${API_BASE}/v1/cryosphere/glaciers?epoch=${epoch}`, {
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
