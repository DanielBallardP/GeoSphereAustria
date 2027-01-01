import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import { DEFAULT_MAP_CONFIG } from "./data/austriaData";
import { INITIAL_CLIMATE_LAYERS, useLayerStore } from "./store/layerStore";
import { useMapStore } from "./store/mapStore";
import type { HealthResponse, SourceRegistryResponse } from "./types/api";

// Mock WebGL-dependent MapLibre + deck.gl component in jsdom while keeping store & HUD real.
vi.mock("./components/AustriaMap3D", () => ({
  AustriaMap3D: () => <div data-testid="austria-map-3d">Mock 3D Austria Map</div>,
}));

const mockHealth: HealthResponse = {
  status: "ok",
  version: "0.1.0",
  environment: "test",
  timestamp_utc: "2027-01-01T21:00:00Z",
  components: [{ name: "source_registry", status: "ok", detail: "2 sources loaded" }],
};

const mockSources: SourceRegistryResponse = {
  total: 2,
  sources: [
    {
      id: "basemap_at",
      name: "basemap.at Official Austrian Cartography",
      provider: "geoland.at",
      category: "topography",
      provenance_tier: "reference_geodata",
      license: "CC BY 4.0",
      attribution: "Grundkarte: basemap.at (CC BY 4.0)",
      url: "https://www.basemap.at/",
      api_endpoint: "https://mapsneu.wien.gv.at/basemap/1.0.0/WMTSCapabilities.xml",
      spatial_resolution: "30 cm orthophoto",
      temporal_resolution: "Annual",
      coverage: "Austria",
      update_cadence: "Annual",
      target_pr: "PR #2",
      status: "active",
      description: "Official Austrian basemaps.",
    },
    {
      id: "hydro_ooe",
      name: "Hydrographischer Dienst Oberösterreich",
      provider: "Land Oberösterreich",
      category: "hydrography",
      provenance_tier: "observed",
      license: "CC BY 4.0",
      attribution: "Datenquelle: Land Oberösterreich — hydro.ooe.gv.at (CC BY 4.0)",
      url: "https://hydro.ooe.gv.at/",
      api_endpoint: "https://data.ooe.gv.at/files/Hydro/HDOOE_Export_GWS.zrxp",
      spatial_resolution: "Upper Austria",
      temporal_resolution: "1 hour",
      coverage: "Oberösterreich",
      update_cadence: "Hourly",
      target_pr: "PR #4",
      status: "active",
      description: "Upper Austria live groundwater wells.",
    },
  ],
};

const mockClimateSurface = {
  generated_at: "2027-01-01T21:00:00Z",
  provenance_tier: "reanalysis",
  station_sample_count: 5,
  cell_size_deg: 0.14,
  snowline_0c_elevation_m: 1420,
  lapse_rate_c_per_100m: -0.65,
  cells: [],
  metadata: {},
};

const mockGwBodies = { type: "FeatureCollection", total: 0, features: [] };
const mockStations = { type: "FeatureCollection", total: 12, features: [] };

function mockGlaciers(epoch: number) {
  return {
    type: "FeatureCollection",
    epoch_year: epoch,
    available_epochs: [1969, 1998, 2006, 2015, 2023],
    total_glaciers: 10,
    total_area_km2: epoch === 1969 ? 87.5 : 38.2,
    features: [],
  };
}

beforeEach(() => {
  useMapStore.setState({
    mapConfig: DEFAULT_MAP_CONFIG,
    basemapId: "bmapgelaende",
    terrain3D: true,
    exaggeration: 1.6,
    showOverlayLabels: true,
    showBorders: true,
    activePresetId: "whole_austria",
    flyToRequest: null,
  });
  useLayerStore.setState({
    layers: INITIAL_CLIMATE_LAYERS,
    glacierEpoch: 2023,
    climateSurface: null,
    groundwaterBodies: null,
    glaciers: null,
    stations: null,
    syncingLive: false,
    hoverTooltip: null,
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("GeoSphereAustria 3D Climate Layers App (Step 5)", () => {
  it("loads layers, toggles overlays, switches glacier epochs, and triggers live sync", async () => {
    const syncSpy = vi.fn();
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith("/health")) {
        return new Response(JSON.stringify(mockHealth), { status: 200 });
      }
      if (url.includes("/v1/sources")) {
        return new Response(JSON.stringify(mockSources), { status: 200 });
      }
      if (url.includes("/v1/map/config")) {
        return new Response(JSON.stringify(DEFAULT_MAP_CONFIG), { status: 200 });
      }
      if (url.includes("/v1/layers/climate-surface")) {
        return new Response(JSON.stringify(mockClimateSurface), { status: 200 });
      }
      if (url.includes("/v1/hydro/groundwater-bodies")) {
        return new Response(JSON.stringify(mockGwBodies), { status: 200 });
      }
      if (url.includes("/v1/cryosphere/glaciers")) {
        const epoch = url.includes("epoch=1969") ? 1969 : 2023;
        return new Response(JSON.stringify(mockGlaciers(epoch)), { status: 200 });
      }
      if (url.includes("/v1/stations")) {
        return new Response(JSON.stringify(mockStations), { status: 200 });
      }
      if (url.includes("/v1/ingestion/sync-all") && init?.method === "POST") {
        syncSpy();
        return new Response(JSON.stringify({ storage_backend: "memory", providers: [] }), {
          status: 200,
        });
      }
      return new Response("Not found", { status: 404 });
    });

    render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId("health-badge")).toHaveTextContent("API v0.1.0");
    });

    // Legend renders for default visible layers (Groundwater + Glaciers)
    expect(screen.getByLabelText("Active climate layer legends")).toBeInTheDocument();
    expect(screen.getByText(/Epoch 2023: 38\.2 km²/i)).toBeInTheDocument();

    // Toggle Temperature layer on -> legend updates
    fireEvent.click(screen.getByLabelText(/Air Temperature/i));
    expect(useLayerStore.getState().layers.temperature.visible).toBe(true);

    // Switch Glacier inventory epoch to 1969 (GI1)
    fireEvent.click(screen.getByRole("button", { name: "1969" }));
    await waitFor(() => {
      expect(screen.getByText(/Epoch 1969: 87\.5 km²/i)).toBeInTheDocument();
    });

    // Trigger Sync Live button
    fireEvent.click(screen.getByRole("button", { name: /Sync Live/i }));
    await waitFor(() => {
      expect(syncSpy).toHaveBeenCalledTimes(1);
    });
  });

  it("stays usable in standalone map mode when backend API is offline", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("Connection refused"));

    render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId("health-badge")).toHaveTextContent("Standalone Map");
    });
    expect(screen.getByTestId("austria-map-3d")).toBeInTheDocument();
  });
});
