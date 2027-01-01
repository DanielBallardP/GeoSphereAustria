import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import { DEFAULT_MAP_CONFIG } from "./data/austriaData";
import { useMapStore } from "./store/mapStore";
import type { HealthResponse, SourceRegistryResponse } from "./types/api";

// Mock WebGL-dependent MapLibre component in jsdom while keeping store interactions real.
vi.mock("./components/AustriaMap3D", () => ({
  AustriaMap3D: () => <div data-testid="austria-map-3d">Mock 3D Austria Map</div>,
}));

const mockHealth: HealthResponse = {
  status: "ok",
  version: "0.1.0",
  environment: "test",
  timestamp_utc: "2027-01-01T21:00:00Z",
  components: [
    { name: "source_registry", status: "ok", detail: "2 Austrian open data sources loaded" },
  ],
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
      spatial_resolution: "30 cm orthophoto / 1 m LiDAR hillshade",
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
      api_endpoint: "https://www.data.gv.at/",
      spatial_resolution: "Upper Austria",
      temporal_resolution: "15 minutes",
      coverage: "Oberösterreich",
      update_cadence: "Every 15 minutes",
      target_pr: "PR #4",
      status: "planned",
      description: "Upper Austria live groundwater and stream gauges.",
    },
  ],
};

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
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("GeoSphereAustria 3D App (PR #2)", () => {
  it("loads map config, switches basemap, adjusts exaggeration, and flies to searched place", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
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
      return new Response("Not found", { status: 404 });
    });

    render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId("health-badge")).toHaveTextContent("API v0.1.0");
    });

    expect(screen.getByTestId("austria-map-3d")).toBeInTheDocument();

    // Switch basemap to Orthophoto 30cm
    fireEvent.click(screen.getByRole("button", { name: /Orthophoto 30cm/i }));
    expect(useMapStore.getState().basemapId).toBe("bmaporthofoto30cm");

    // Adjust vertical exaggeration slider
    const slider = screen.getByLabelText(/Elevation Exaggeration/i);
    fireEvent.change(slider, { target: { value: "2.4" } });
    expect(useMapStore.getState().exaggeration).toBe(2.4);

    // Search for Großglockner and select result
    const searchInput = screen.getByLabelText(/Search Austrian places/i);
    fireEvent.focus(searchInput);
    fireEvent.change(searchInput, { target: { value: "Großglockner" } });
    fireEvent.keyDown(searchInput, { key: "Enter" });

    expect(useMapStore.getState().flyToRequest?.latitude).toBeCloseTo(47.0742, 3);

    // Open attribution modal and filter
    fireEvent.click(screen.getByRole("button", { name: /Data Sources \(2\)/i }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Hydrography & Groundwater" }));
    expect(screen.getByText("Hydrographischer Dienst Oberösterreich")).toBeInTheDocument();
  });

  it("remains functional in standalone map mode when backend API is offline", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("Connection refused"));

    render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId("health-badge")).toHaveTextContent("Standalone Map");
    });
    expect(screen.getByTestId("austria-map-3d")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Connection refused");
  });
});
