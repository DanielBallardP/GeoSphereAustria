import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import { DEFAULT_MAP_CONFIG } from "./data/austriaData";
import { useCompareStore } from "./store/compareStore";
import { useInspectStore } from "./store/inspectStore";
import { INITIAL_CLIMATE_LAYERS, useLayerStore } from "./store/layerStore";
import { useMapStore } from "./store/mapStore";
import { usePreferencesStore } from "./store/preferencesStore";
import { LIVE_YEAR, useTimeStore } from "./store/timeStore";
import type { HealthResponse, SourceRegistryResponse } from "./types/api";

vi.mock("./components/AustriaMap3D", () => ({
  AustriaMap3D: ({ side = "left" }: { side?: "left" | "right" }) => (
    <div data-testid={side === "right" ? "austria-map-3d-compare" : "austria-map-3d"}>
      Mock 3D Austria Map ({side})
    </div>
  ),
}));

vi.mock("./components/ClimateTrajectoryChart", () => ({
  ClimateTrajectoryChart: () => <div data-testid="climate-trajectory-chart">Mock ECharts</div>,
}));

const mockHealth: HealthResponse = {
  status: "ok",
  version: "0.1.0",
  environment: "test",
  timestamp_utc: "2027-01-01T21:00:00Z",
  components: [{ name: "source_registry", status: "ok", detail: "2 sources loaded" }],
};

const mockSources: SourceRegistryResponse = {
  total: 1,
  sources: [
    {
      id: "ccca_oeks15_aar2",
      name: "ÖKS15 / EURO-CORDEX & APCC AAR2",
      provider: "CCCA / GeoSphere Austria",
      category: "climate_scenarios",
      provenance_tier: "projection_ensemble",
      license: "CC BY 4.0",
      attribution: "Datenquelle: CCCA / GeoSphere Austria (CC BY 4.0)",
      url: "https://data.ccca.ac.at/",
      api_endpoint: "https://www.klimaszenarien.at/",
      spatial_resolution: "1 km",
      temporal_resolution: "Seasonal / Annual",
      coverage: "Austria",
      update_cadence: "Static",
      target_pr: "PR #7",
      status: "active",
      description: "Calibrated Austrian climate scenarios.",
    },
  ],
};

const mockScenariosCatalog = {
  reference_period: "1991-2020",
  historical_min_year: 1961,
  live_year: LIVE_YEAR,
  projection_max_year: 2100,
  austria_amplification_factor: 1.95,
  scenarios: [
    {
      id: "gwl_4_0",
      name: "High Emissions (+4.0 °C Global)",
      short_label: "+4.0 °C",
      global_warming_2100_c: 4.0,
      austria_warming_2100_vs_preindustrial_c: 7.4,
      austria_delta_2100_vs_1991_2020_c: 5.7,
      pathway_reference: "SSP5-8.5 / ÖKS15 RCP8.5",
      color_hex: "#e11d48",
      description: "High warming trajectory.",
    },
  ],
  seasons: ["annual", "winter", "spring", "summer", "autumn"],
  quantiles: ["p10", "p50", "p90"],
  methodology: [
    {
      topic: "GWL Calibration",
      summary: "Austria warms roughly 2x global mean.",
      sources: ["APCC AAR2"],
      caveat: "Climatological mean windows.",
    },
  ],
};

const mockGwBodies = { type: "FeatureCollection", total: 0, features: [] };
const mockStations = { type: "FeatureCollection", total: 12, features: [] };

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
    riverGauges: null,
    glaciers: null,
    soilRetention: null,
    horaFloodZones: null,
    alpineHazards: null,
    stations: null,
    syncingLive: false,
    hoverTooltip: null,
  });
  useTimeStore.setState({
    year: LIVE_YEAR,
    scenario: "gwl_3_0",
    season: "annual",
    quantile: "p50",
    deltaMode: false,
    isPlaying: false,
    playSpeed: 1,
    catalog: null,
  });
  useInspectStore.setState({
    target: null,
    data: null,
    loading: false,
    error: null,
    activeMetric: "temperature_c",
  });
  useCompareStore.setState({
    enabled: false,
    splitPercent: 50,
    rightYear: 2085,
    rightScenario: "gwl_4_0",
    rightSeason: "summer",
    rightQuantile: "p50",
    compareSummary: null,
  });
  usePreferencesStore.getState().setLanguage("en");
  usePreferencesStore.getState().setTheme("dark");
  usePreferencesStore.getState().setUiMode("expert");
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("GeoSphereAustria Unified Timeline & Scenario Engine (Steps 6 & 7)", () => {
  it("switches scenarios, seasons, delta mode, lazy-fetches layers, and opens methodology modal", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/health")) return new Response(JSON.stringify(mockHealth), { status: 200 });
      if (url.includes("/v1/sources")) {
        return new Response(JSON.stringify(mockSources), { status: 200 });
      }
      if (url.includes("/v1/map/config")) {
        return new Response(JSON.stringify(DEFAULT_MAP_CONFIG), { status: 200 });
      }
      if (url.includes("/v1/scenarios")) {
        return new Response(JSON.stringify(mockScenariosCatalog), { status: 200 });
      }
      if (url.includes("/v1/layers/climate-surface")) {
        const isHot = url.includes("scenario=gwl_4_0");
        return new Response(
          JSON.stringify({
            generated_at: "2027-01-01T21:00:00Z",
            year: isHot ? 2075 : 2027,
            time_mode: isHot ? "projection" : "live",
            scenario: isHot ? "gwl_4_0" : "gwl_3_0",
            season: "annual",
            quantile: "p50",
            austria_mean_anomaly_c: isHot ? 4.3 : 1.1,
            provenance_tier: isHot ? "projection_ensemble" : "reanalysis",
            station_sample_count: isHot ? 0 : 12,
            cell_size_deg: 0.14,
            snowline_0c_elevation_m: isHot ? 2450 : 1420,
            lapse_rate_c_per_100m: -0.65,
            cells: [],
            metadata: {},
          }),
          { status: 200 }
        );
      }
      if (url.includes("/v1/hydro/groundwater-bodies")) {
        return new Response(JSON.stringify(mockGwBodies), { status: 200 });
      }
      if (url.includes("/v1/hydro/river-gauges")) {
        return new Response(
          JSON.stringify({
            type: "FeatureCollection",
            year: 2027,
            time_mode: "live",
            total: 12,
            warning_count: 1,
            by_tier: { mean_water: 11, hq1_warning: 1 },
            features: [],
          }),
          { status: 200 }
        );
      }
      if (url.includes("/v1/cryosphere/glaciers")) {
        const is2075 = url.includes("epoch=2075");
        return new Response(
          JSON.stringify({
            type: "FeatureCollection",
            epoch_year: is2075 ? 2075 : 2027,
            time_mode: is2075 ? "projection" : "live",
            scenario: is2075 ? "gwl_4_0" : "gwl_3_0",
            quantile: "p50",
            available_epochs: [1969, 1998, 2006, 2015, 2023],
            total_glaciers: 10,
            vanished_count: is2075 ? 7 : 0,
            total_area_km2: is2075 ? 4.2 : 34.5,
            total_area_1969_km2: 87.5,
            features: [],
          }),
          { status: 200 }
        );
      }
      if (url.includes("/v1/layers/soil-retention")) {
        return new Response(
          JSON.stringify({
            type: "FeatureCollection",
            year: 2027,
            time_mode: "live",
            scenario: "gwl_3_0",
            season: "annual",
            total: 0,
            features: [],
          }),
          { status: 200 }
        );
      }
      if (url.includes("/v1/layers/hora-flood-zones")) {
        return new Response(
          JSON.stringify({
            type: "FeatureCollection",
            year: 2027,
            time_mode: "live",
            scenario: "gwl_3_0",
            season: "annual",
            total: 0,
            features: [],
          }),
          { status: 200 }
        );
      }
      if (url.includes("/v1/layers/alpine-hazards")) {
        return new Response(
          JSON.stringify({
            type: "FeatureCollection",
            year: 2027,
            time_mode: "live",
            scenario: "gwl_3_0",
            season: "annual",
            quantile: "p50",
            total: 0,
            features: [],
          }),
          { status: 200 }
        );
      }
      if (url.includes("/v1/layers/forest-vitality")) {
        return new Response(
          JSON.stringify({
            type: "FeatureCollection",
            year: 2027,
            time_mode: "live",
            scenario: "gwl_3_0",
            season: "annual",
            quantile: "p50",
            two_gen_ceiling_m: 980,
            critical_zones_count: 1,
            total: 0,
            features: [],
          }),
          { status: 200 }
        );
      }
      if (url.includes("/v1/layers/urban-heat")) {
        return new Response(
          JSON.stringify({
            type: "FeatureCollection",
            year: 2027,
            time_mode: "live",
            scenario: "gwl_3_0",
            season: "annual",
            quantile: "p50",
            max_tropical_nights_yr: 26,
            extreme_cities_count: 0,
            total: 0,
            features: [],
          }),
          { status: 200 }
        );
      }
      if (url.includes("/v1/adaptation/sectors")) {
        return new Response(
          JSON.stringify({
            year: 2075,
            time_mode: "projection",
            scenario: "gwl_4_0",
            quantile: "p50",
            adaptation_level_pct: 0,
            austria_temp_delta_c: 4.1,
            summary: {
              total_hydro_baseline_gwh: 23905,
              total_hydro_projected_gwh: 21800,
              hydro_annual_shift_pct: -8.8,
              viable_ski_regions: 2,
              total_ski_regions: 8,
              mean_snowmaking_reliability_pct: 48,
              mean_irrigation_deficit_mm: 245,
              severe_agri_regions: 4,
            },
            hydropower: [
              {
                site_id: "kaprun",
                name: "Kraftwerksgruppe Glockner-Kaprun",
                operator: "Verbund",
                bundesland: "Salzburg",
                river_or_group: "Hohe Tauern",
                latitude: 47.185,
                longitude: 12.724,
                plant_type: "glacier_storage",
                glacier_dependency_pct: 65,
                baseline_gwh_yr: 810,
                projected_gwh_yr: 710,
                winter_shift_pct: 18.2,
                summer_shift_pct: -34.5,
                annual_shift_pct: -12.3,
                status_tier: "vulnerable",
                adaptation_note: "Glacier-fed high storage.",
              },
            ],
            snowmaking: [],
            agriculture: [],
            attribution: "APCC AAR2 (CC BY 4.0)",
          }),
          { status: 200 }
        );
      }
      if (url.includes("/v1/regions/gemeinden/search")) {
        return new Response(
          JSON.stringify({
            query: "4701",
            total_indexed: 2118,
            total: 1,
            results: [
              {
                gkz: "40802",
                name: "Bad Schallerbach",
                bundesland: "Oberösterreich",
                bezirk: "Grieskirchen",
                plz: ["4701", "4702"],
                primary_plz: "4701",
                latitude: 48.2391,
                longitude: 13.9067,
                elevation_m: 308,
              },
            ],
          }),
          { status: 200 }
        );
      }
      if (url.includes("/v1/regions/summary")) {
        return new Response(
          JSON.stringify({
            type: "FeatureCollection",
            attribution: "BEV / Statistik Austria (CC BY 4.0)",
            year: 2027,
            time_mode: "live",
            scenario: "gwl_3_0",
            season: "annual",
            quantile: "p50",
            total: 0,
            features: [],
          }),
          { status: 200 }
        );
      }
      if (url.includes("/v1/layers/compare-summary")) {
        return new Response(
          JSON.stringify({
            left: {
              year: 2075,
              time_mode: "projection",
              scenario: "gwl_4_0",
              season: "annual",
              quantile: "p50",
              austria_mean_anomaly_c: 4.1,
              snowline_0c_elevation_m: 2350,
              glacier_area_km2: 8.2,
              glaciers_vanished: 6,
              total_glaciers: 10,
              hora_hq100_projected_yr: 52,
              mean_spei_3m: -0.9,
            },
            right: {
              year: 2085,
              time_mode: "projection",
              scenario: "gwl_4_0",
              season: "summer",
              quantile: "p50",
              austria_mean_anomaly_c: 5.4,
              snowline_0c_elevation_m: 3120,
              glacier_area_km2: 3.1,
              glaciers_vanished: 8,
              total_glaciers: 10,
              hora_hq100_projected_yr: 44,
              mean_spei_3m: -1.6,
            },
            delta: {
              temp_delta_c: 1.3,
              snowline_shift_m: 770,
              glacier_area_change_km2: -5.1,
              glacier_area_change_pct: -62.2,
              hora_return_period_shift_yr: -8,
              spei_delta: -0.7,
            },
          }),
          { status: 200 }
        );
      }
      if (url.includes("/v1/stations")) {
        return new Response(JSON.stringify(mockStations), { status: 200 });
      }
      if (url.includes("/v1/system/status")) {
        return new Response(
          JSON.stringify({
            status: "ok",
            app_version: "0.1.0",
            environment: "test",
            uptime_seconds: 42.5,
            storage_backend: "in_memory",
            auto_sync_enabled: false,
            auto_sync_interval_seconds: 900,
            next_scheduled_sync_at: null,
            total_stations: 12,
            total_active_sources: 19,
            providers: [
              {
                provider_id: "geosphere_tawes",
                display_name: "GeoSphere Austria TAWES",
                cadence: "Every 10 min",
                status: "healthy",
                stations_upserted: 288,
                observations_upserted: 1961,
                last_sync_at: "2027-01-01T21:00:00Z",
                latest_observation_at: "2027-01-01T21:00:00Z",
                consecutive_failures: 0,
                circuit_open_until: null,
                error_message: null,
              },
            ],
          }),
          { status: 200 }
        );
      }
      if (url.includes("/v1/inspect")) {
        return new Response(
          JSON.stringify({
            latitude: 48.2347,
            longitude: 13.8317,
            elevation_m: 335,
            location_label: "Grieskirchen",
            bundesland: "Oberösterreich",
            nearest_landmark_km: 0.0,
            year: 2075,
            time_mode: "projection",
            scenario: "gwl_4_0",
            season: "annual",
            quantile: "p50",
            snowline_0c_elevation_m: 2350,
            kpis: [
              {
                id: "hot_days",
                label: "Hot Days (>= 30 °C)",
                baseline_1991_2020: 9.2,
                selected_value: 34.5,
                delta: 25.3,
                unit: "days/yr",
                interpretation: "Heat-stress escalation",
              },
            ],
            enclosing_aquifer: {
              body_id: "welser_heide",
              name: "Welser Heide & Traun-Enns-Platte",
              bundesland: "Oberösterreich",
              aquifer_type: "porous",
              interpolation_allowed: true,
              status_class: "unknown",
              mean_anomaly_cm: null,
              provenance_tier: "observed",
              model_r2: null,
            },
            climate_analog: {
              city_name: "Innsbruck",
              country: "Österreich (Tirol)",
              country_en: "Austria (Tyrol)",
              analog_annual_mean_c: 9.2,
              analog_summer_mean_c: 18.1,
              distance_south_km: 12,
              similarity_score_pct: 91,
              summary_de:
                "Das Klima von Großglockner (2075, +3,0 °C) entspricht heute ungefähr dem von Innsbruck (Österreich).",
              summary_en: "Großglockner's climate (2075) resembles Innsbruck today.",
            },
            nearest_weather_station: null,
            nearest_hydro_station: null,
            trajectories: { temperature_c: [], spei_3m: [], precip_anomaly_pct: [] },
            attribution: "Data: GeoSphere Austria (CC BY 4.0)",
          }),
          { status: 200 }
        );
      }
      return new Response("Not found", { status: 404 });
    });

    render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId("health-badge")).toHaveTextContent("API v0.1.0");
    });

    // Starts on LIVE year and lazy-fetches ONLY enabled layers (no disabled HORA/forest/urban requests!)
    expect(screen.getByTestId("timeline-year-readout")).toHaveTextContent(String(LIVE_YEAR));
    const initialUrls = fetchSpy.mock.calls.map(([input]) => String(input));
    expect(initialUrls.some((u) => u.includes("/v1/layers/forest-vitality"))).toBe(false);
    expect(initialUrls.some((u) => u.includes("/v1/layers/hora-flood-zones"))).toBe(false);

    // Enabling Forest Vitality lazily fetches it on demand
    fireEvent.click(screen.getByLabelText(/Forest & Bark-Beetle Risk/i));
    await waitFor(() => {
      const urls = fetchSpy.mock.calls.map(([input]) => String(input));
      expect(urls.some((u) => u.includes("/v1/layers/forest-vitality"))).toBe(true);
    });

    // Clicking +4.0 °C scenario jumps smoothly into future projection (2075)
    fireEvent.click(screen.getByRole("button", { name: "+4.0 °C" }));
    expect(useTimeStore.getState().scenario).toBe("gwl_4_0");
    expect(useTimeStore.getState().year).toBe(2075);

    await waitFor(() => {
      expect(screen.getByText(/7\/10 ice-free/i)).toBeInTheDocument();
    });

    // Toggle Temperature + Delta mode -> legend updates to Temp Δ vs 1991–2020
    fireEvent.click(screen.getByLabelText(/Air Temperature/i));
    fireEvent.click(screen.getByRole("button", { name: /Δ Baseline/i }));
    expect(screen.getByText("Temp Δ vs 1991–2020")).toBeInTheDocument();

    // Open Methodology modal and close it
    fireEvent.click(screen.getByLabelText("Scientific Methodology"));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));

    // Open System Health & Data Freshness modal via API badge
    fireEvent.click(screen.getByTestId("health-badge"));
    await waitFor(() => {
      expect(screen.getByText("GeoSphere Austria TAWES")).toBeInTheDocument();
      expect(screen.getByText("19/19")).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole("button", { name: "Close" }));

    // Toggle 3D Split-Screen Compare mode -> mounts second 3D canvas, curtain, and delta strip
    fireEvent.click(screen.getByTestId("compare-toggle"));
    expect(screen.getByTestId("austria-map-3d-compare")).toBeInTheDocument();
    expect(screen.getByTestId("compare-curtain-overlay")).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByTestId("compare-delta-strip")).toHaveTextContent("+1.3 °C");
      expect(screen.getByTestId("compare-delta-strip")).toHaveTextContent("+770 m");
    });
    fireEvent.click(screen.getByLabelText("Exit compare mode"));
    expect(screen.queryByTestId("austria-map-3d-compare")).not.toBeInTheDocument();

    // Open Sector Adaptation Lab -> verify Hydropower & portfolio summary render cleanly
    fireEvent.click(screen.getByTestId("sector-lab-toggle"));
    await waitFor(() => {
      expect(screen.getByText("Kraftwerksgruppe Glockner-Kaprun")).toBeInTheDocument();
      expect(screen.getByText("-8.8%")).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole("button", { name: "Close" }));

    // Search Grieskirchen -> opens Drill-Down Inspector with KPIs & ECharts fan chart
    const searchInput = screen.getByLabelText(/Search Austrian places/i);
    fireEvent.focus(searchInput);
    fireEvent.change(searchInput, { target: { value: "Grieskirchen" } });
    fireEvent.keyDown(searchInput, { key: "Enter" });

    await waitFor(() => {
      expect(screen.getByTestId("inspector-panel")).toBeInTheDocument();
      expect(screen.getByText("Grieskirchen")).toBeInTheDocument();
      expect(screen.getByText("Hot Days (>= 30 °C)")).toBeInTheDocument();
    });
    expect(screen.getByTestId("climate-trajectory-chart")).toBeInTheDocument();

    // Switch language EN -> DE and verify German labels appear across UI
    fireEvent.click(screen.getByRole("button", { name: "DE" }));
    expect(document.documentElement.lang).toBe("de-AT");
    expect(screen.getByText("KlimaAtlas 3D")).toBeInTheDocument();
    expect(screen.getByText("Österreich · Klimazwilling")).toBeInTheDocument();
    expect(screen.getByText("Klima-Ebenen & Relief")).toBeInTheDocument();
    expect(screen.getByTestId("provenance-tier-legend")).toHaveTextContent("Live-Daten");
    expect(screen.getByText("Ganz Österreich")).toBeInTheDocument();

    // Verify proportional positioning of LIVE tick on TimeSliderBar
    const liveTick = screen.getByTestId("timeline-tick-live");
    expect(liveTick.style.left).toMatch(/4[67]\.\d+%/);

    // Verify Inspector localizes KPI interpretation, aquifer type, and replaces raw UNKNOWN
    expect(screen.getByTestId("inspector-panel")).toHaveTextContent("Deutlich mehr Hitzestress");
    expect(screen.getByTestId("inspector-aquifer-card")).toHaveTextContent("Porengrundwasser");
    expect(screen.getByTestId("inspector-aquifer-card")).toHaveTextContent(
      "Keine Live-Station im Gebiet"
    );
    expect(screen.getByTestId("inspector-aquifer-card")).not.toHaveTextContent("UNKNOWN");

    // Verify Sources modal hides dev PR badges and localizes metadata in DE mode
    fireEvent.click(screen.getByRole("button", { name: /Datenquellen/i }));
    expect(screen.getByRole("dialog")).toHaveTextContent("Räumliche Auflösung");
    expect(screen.getByRole("dialog")).not.toHaveTextContent("PR #7");
    fireEvent.click(screen.getByRole("button", { name: "Schließen" }));

    // Switch theme Dark -> Light and verify data-theme attribute updates
    fireEvent.click(screen.getByTestId("theme-switcher"));
    expect(document.documentElement.dataset.theme).toBe("light");

    // Hover a layer option -> shows citizen-friendly German explanation popover
    const gwLayerCard = screen.getByTestId("layer-option-groundwater");
    fireEvent.mouseEnter(gwLayerCard);
    expect(screen.getByTestId("layer-info-popover")).toHaveTextContent(
      "Über 99 % des österreichischen Trinkwassers"
    );

    // Enable HORA Flood layer -> displays legal hazard disclaimer linking to hora.gv.at
    fireEvent.click(screen.getByLabelText(/Hochwasserrisiko-Korridore/i));
    fireEvent.click(screen.getByLabelText("Close location inspector"));
    expect(screen.getByTestId("hazard-disclaimer-hora_flood")).toHaveTextContent("hora.gv.at");

    // Search 4-digit Austrian PLZ ("4701") -> finds Bad Schallerbach from all-Austria Gemeinde index
    fireEvent.focus(searchInput);
    fireEvent.change(searchInput, { target: { value: "4701" } });
    await waitFor(() => {
      expect(screen.getByText("Bad Schallerbach")).toBeInTheDocument();
    });

    // Open Austrian Legal / Impressum / DSGVO modal from footer
    fireEvent.click(screen.getByTestId("legal-footer-btn"));
    expect(screen.getByTestId("legal-modal")).toHaveTextContent("§ 25 MedienG");
    fireEvent.click(screen.getByRole("button", { name: "Datenschutz (DSGVO)" }));
    expect(screen.getByTestId("legal-modal")).toHaveTextContent("mapsneu.wien.gv.at");
  });

  it("guides citizens via Mein Ort mode, climate stories, and 1-click Expert Mode transition", async () => {
    usePreferencesStore.getState().setLanguage("de");
    usePreferencesStore.getState().setUiMode("citizen");
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/health")) return new Response(JSON.stringify(mockHealth), { status: 200 });
      if (url.includes("/v1/sources")) return new Response(JSON.stringify(mockSources), { status: 200 });
      if (url.includes("/v1/map/config")) return new Response(JSON.stringify(DEFAULT_MAP_CONFIG), { status: 200 });
      if (url.includes("/v1/scenarios")) return new Response(JSON.stringify(mockScenariosCatalog), { status: 200 });
      if (url.includes("/v1/stations")) return new Response(JSON.stringify(mockStations), { status: 200 });
      if (url.includes("/v1/hydro/groundwater-bodies")) return new Response(JSON.stringify(mockGwBodies), { status: 200 });
      if (url.includes("/v1/cryosphere/glaciers")) {
        return new Response(
          JSON.stringify({
            type: "FeatureCollection",
            epoch_year: 2075,
            time_mode: "projection",
            scenario: "gwl_3_0",
            quantile: "p50",
            available_epochs: [1969, 1998, 2006, 2015, 2023],
            total_glaciers: 10,
            vanished_count: 5,
            total_area_km2: 8.4,
            total_area_1969_km2: 87.5,
            features: [],
          }),
          { status: 200 }
        );
      }
      if (url.includes("/v1/layers/climate-surface")) {
        return new Response(
          JSON.stringify({
            generated_at: "2027-01-01T21:00:00Z",
            year: 2075,
            time_mode: "projection",
            scenario: "gwl_3_0",
            season: "summer",
            quantile: "p50",
            austria_mean_anomaly_c: 3.1,
            provenance_tier: "projection_ensemble",
            station_sample_count: 0,
            cell_size_deg: 0.14,
            snowline_0c_elevation_m: 2650,
            lapse_rate_c_per_100m: -0.65,
            cells: [],
            metadata: {},
          }),
          { status: 200 }
        );
      }
      if (url.includes("/v1/inspect")) {
        return new Response(
          JSON.stringify({
            latitude: 47.078,
            longitude: 12.715,
            elevation_m: 2369,
            location_label: "Großglockner / Pasterze",
            bundesland: "Kärnten / Tirol",
            nearest_landmark_km: 0.0,
            year: 2075,
            time_mode: "projection",
            scenario: "gwl_3_0",
            season: "summer",
            quantile: "p50",
            snowline_0c_elevation_m: 2650,
            kpis: [
              {
                id: "hot_days",
                label: "Hot Days (>= 30 °C)",
                baseline_1991_2020: 0,
                selected_value: 0,
                delta: 0,
                unit: "days/yr",
                interpretation: "Alpine buffer",
              },
              {
                id: "snow_days",
                label: "Snow Cover Days",
                baseline_1991_2020: 230,
                selected_value: 165,
                delta: -65,
                unit: "days/yr",
                interpretation: "Snowline rising",
              },
            ],
            enclosing_aquifer: {
              body_id: "welser_heide",
              name: "Welser Heide & Traun-Enns-Platte",
              bundesland: "Oberösterreich",
              aquifer_type: "porous",
              interpolation_allowed: true,
              status_class: "unknown",
              mean_anomaly_cm: null,
              provenance_tier: "observed",
              model_r2: null,
            },
            climate_analog: {
              city_name: "Innsbruck",
              country: "Österreich (Tirol)",
              country_en: "Austria (Tyrol)",
              analog_annual_mean_c: 9.2,
              analog_summer_mean_c: 18.1,
              distance_south_km: 12,
              similarity_score_pct: 91,
              summary_de:
                "Das Klima von Großglockner (2075, +3,0 °C) entspricht heute ungefähr dem von Innsbruck (Österreich).",
              summary_en: "Großglockner's climate (2075) resembles Innsbruck today.",
            },
            nearest_weather_station: null,
            nearest_hydro_station: null,
            trajectories: { temperature_c: [], spei_3m: [], precip_anomaly_pct: [] },
            attribution: "CC BY 4.0",
          }),
          { status: 200 }
        );
      }
      return new Response("Not found", { status: 404 });
    });

    render(<App />);
    expect(screen.getByTestId("citizen-mode-panel")).toHaveTextContent("Mein Ort im Klimawandel");
    expect(screen.queryByTestId("compare-toggle")).not.toBeInTheDocument();

    // Launch curated Pasterze climate story -> loads plain-language citizen KPIs + Climate Analog
    fireEvent.click(screen.getByTestId("citizen-story-pasterze"));
    await waitFor(() => {
      expect(screen.getByTestId("citizen-kpi-grid")).toBeInTheDocument();
      expect(screen.getByTestId("citizen-mode-panel")).toHaveTextContent("Großglockner / Pasterze");
      expect(screen.getByTestId("citizen-climate-analog")).toHaveTextContent("Innsbruck");
    });

    // 1-click switch to Expert Mode reveals full Inspector + 13-layer GIS drawer
    fireEvent.click(screen.getByTestId("citizen-to-expert-btn"));
    expect(usePreferencesStore.getState().uiMode).toBe("expert");
    expect(screen.getByTestId("inspector-panel")).toBeInTheDocument();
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
