import type { HealthResponse, MapConfigResponse, SourceRegistryResponse } from "../types/api";

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? "/api";

async function fetchJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(url, {
    headers: { Accept: "application/json" },
    signal,
  });
  if (!response.ok) {
    throw new Error(`Request failed (${response.status}): ${url}`);
  }
  return (await response.json()) as T;
}

export function fetchHealth(signal?: AbortSignal): Promise<HealthResponse> {
  return fetchJson<HealthResponse>("/health", signal);
}

export function fetchSources(signal?: AbortSignal): Promise<SourceRegistryResponse> {
  return fetchJson<SourceRegistryResponse>(`${API_BASE}/v1/sources`, signal);
}

export function fetchMapConfig(signal?: AbortSignal): Promise<MapConfigResponse> {
  return fetchJson<MapConfigResponse>(`${API_BASE}/v1/map/config`, signal);
}
