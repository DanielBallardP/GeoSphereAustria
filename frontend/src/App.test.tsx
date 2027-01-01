import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import type { HealthResponse, SourceRegistryResponse } from "./types/api";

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
      id: "geosphere_tawes",
      name: "TAWES Automated Weather Station Network",
      provider: "GeoSphere Austria",
      category: "meteorology",
      provenance_tier: "observed",
      license: "CC BY 4.0",
      attribution: "Datenquelle: GeoSphere Austria (CC BY 4.0)",
      url: "https://data.hub.geosphere.at/",
      api_endpoint: "https://dataset.api.hub.geosphere.at/v1/station/current/tawes-v1-10min",
      spatial_resolution: "~280 stations",
      temporal_resolution: "10 minutes",
      coverage: "Austria",
      update_cadence: "Every 10 minutes",
      target_pr: "PR #3",
      status: "planned",
      description: "Live Austrian weather observations.",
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

afterEach(() => {
  vi.restoreAllMocks();
});

describe("App bootstrap shell", () => {
  it("renders live API health and filters attribution modal sources", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/health")) {
        return new Response(JSON.stringify(mockHealth), { status: 200 });
      }
      if (url.includes("/v1/sources")) {
        return new Response(JSON.stringify(mockSources), { status: 200 });
      }
      return new Response("Not found", { status: 404 });
    });

    render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId("health-badge")).toHaveTextContent("API Online v0.1.0");
    });

    fireEvent.click(screen.getByRole("button", { name: /Data Sources & Attribution \(2\)/i }));

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText("TAWES Automated Weather Station Network")).toBeInTheDocument();
    expect(screen.getByText("Hydrographischer Dienst Oberösterreich")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Hydrography & Groundwater" }));

    expect(screen.queryByText("TAWES Automated Weather Station Network")).not.toBeInTheDocument();
    expect(screen.getByText("Hydrographischer Dienst Oberösterreich")).toBeInTheDocument();
  });

  it("handles offline API gracefully", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("Network error"));

    render(<App />);

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("Network error");
    });
    expect(screen.getByTestId("health-badge")).toHaveTextContent("API Offline");
  });
});
