import { describe, expect, it, vi } from "vitest";
import { INITIAL_CLIMATE_LAYERS } from "../store/layerStore";
import type {
  AlpineHazardCollectionResponse,
  BundeslandSummaryCollection,
  ClimateSurfaceResponse,
  ForestVitalityCollectionResponse,
  GlacierCollectionResponse,
  GroundwaterBodyFeatureCollection,
  HoraFloodCollectionResponse,
  RiverGaugeCollectionResponse,
  SoilRetentionCollectionResponse,
  StationFeatureCollection,
  UrbanHeatCollectionResponse,
} from "../types/layers";
import {
  eawsDangerColor,
  forestRiskColor,
  groundwaterStatusColor,
  horaFloodColor,
  precipAnomalyColor,
  precipitationColor,
  regionalRiskColor,
  riverFloodTierColor,
  snowDepthColor,
  soilVulnerabilityColor,
  speiAridityColor,
  temperatureAnomalyColor,
  temperatureColor,
  urbanHeatColor,
} from "./colorScales";
import { buildClimateDeckLayers } from "./deckLayerFactory";

const SAMPLE_SURFACE: ClimateSurfaceResponse = {
  generated_at: "2027-01-01T21:00:00Z",
  year: 2027,
  time_mode: "live",
  scenario: "gwl_3_0",
  season: "annual",
  quantile: "p50",
  austria_mean_anomaly_c: 1.2,
  provenance_tier: "reanalysis",
  station_sample_count: 10,
  cell_size_deg: 0.14,
  snowline_0c_elevation_m: 1350,
  lapse_rate_c_per_100m: -0.65,
  cells: [
    {
      lon: 13.8,
      lat: 48.2,
      elevation_m: 340,
      temp_air_c: 6.2,
      temp_anomaly_c: 1.4,
      precip_mm: 2.4,
      precip_anomaly_pct: -12.0,
      spei_3m: -1.1,
      snow_depth_cm: 0,
    },
    {
      lon: 12.7,
      lat: 47.08,
      elevation_m: 2800,
      temp_air_c: -8.5,
      temp_anomaly_c: 1.8,
      precip_mm: 4.5,
      precip_anomaly_pct: 18.0,
      spei_3m: 0.9,
      snow_depth_cm: 185,
    },
  ],
  metadata: {},
};

const SAMPLE_GW_BODIES: GroundwaterBodyFeatureCollection = {
  type: "FeatureCollection",
  total: 1,
  features: [
    {
      type: "Feature",
      id: "welser_heide",
      geometry: {
        type: "Polygon",
        coordinates: [
          [
            [13.84, 48.07],
            [14.34, 48.1],
            [14.08, 48.28],
            [13.84, 48.07],
          ],
        ],
      },
      properties: {
        body_id: "welser_heide",
        name: "Welser Heide",
        bundesland: "Oberösterreich",
        aquifer_type: "porous",
        interpolation_allowed: true,
        area_km2: 350,
        river_basin: "Traun",
        description: "Porous aquifer",
        status_class: "low",
        station_count: 3,
        mean_gw_level_m_asl: 312.1,
        mean_anomaly_cm: -42,
        latest_observation_at: "2027-01-01T21:00:00Z",
        provenance_tier: "observed",
        model_r2: null,
        stations: [],
      },
    },
  ],
};

const SAMPLE_GLACIERS: GlacierCollectionResponse = {
  type: "FeatureCollection",
  epoch_year: 2023,
  time_mode: "historical",
  scenario: "gwl_3_0",
  quantile: "p50",
  available_epochs: [1969, 1998, 2006, 2015, 2023],
  total_glaciers: 1,
  vanished_count: 0,
  total_area_km2: 8.7,
  total_area_1969_km2: 19.8,
  features: [
    {
      type: "Feature",
      id: "pasterze_2023",
      geometry: {
        type: "Polygon",
        coordinates: [
          [
            [12.7, 47.08],
            [12.73, 47.08],
            [12.72, 47.1],
            [12.7, 47.08],
          ],
        ],
      },
      properties: {
        glacier_id: "pasterze",
        name: "Pasterze",
        mountain_group: "Hohe Tauern",
        bundesland: "Kärnten",
        epoch_year: 2023,
        inventory_code: "GI5",
        provenance_tier: "observed",
        area_km2: 8.7,
        area_1969_km2: 19.8,
        area_loss_pct: 56.1,
        min_elevation_m: 2260,
        max_elevation_m: 3450,
        status_note: "Rapid retreat",
      },
    },
  ],
};

const SAMPLE_STATIONS: StationFeatureCollection = {
  type: "FeatureCollection",
  total: 2,
  features: [
    {
      type: "Feature",
      id: "geosphere_tawes:11010",
      geometry: { type: "Point", coordinates: [14.29, 48.3] },
      properties: {
        station_id: "geosphere_tawes:11010",
        provider: "geosphere_tawes",
        external_id: "11010",
        name: "LINZ",
        bundesland: "Oberösterreich",
        elevation_m: 263,
        is_active: true,
        parameters: ["temp_air_c"],
        latest: {
          temp_air_c: {
            value: 6.5,
            unit: "°C",
            observed_at: "2027-01-01T21:20:00Z",
            provenance_tier: "observed",
          },
        },
      },
    },
    {
      type: "Feature",
      id: "hydro_ooe:307777",
      geometry: { type: "Point", coordinates: [14.11, 48.19] },
      properties: {
        station_id: "hydro_ooe:307777",
        provider: "hydro_ooe",
        external_id: "307777",
        name: "Marchtrenk Br. 21.9",
        bundesland: "Oberösterreich",
        elevation_m: 304,
        is_active: true,
        parameters: ["gw_level_m_asl"],
        latest: {
          gw_level_m_asl: {
            value: 301.4,
            unit: "m ü. A.",
            observed_at: "2027-01-01T21:00:00Z",
            provenance_tier: "observed",
          },
        },
      },
    },
  ],
};

const SAMPLE_SOILS: SoilRetentionCollectionResponse = {
  type: "FeatureCollection",
  year: 2075,
  time_mode: "projection",
  scenario: "gwl_4_0",
  season: "summer",
  total: 1,
  features: [
    {
      type: "Feature",
      id: "marchfeld",
      geometry: {
        type: "Polygon",
        coordinates: [
          [
            [16.5, 48.15],
            [16.9, 48.15],
            [16.8, 48.35],
            [16.5, 48.15],
          ],
        ],
      },
      properties: {
        zone_id: "marchfeld",
        name: "Marchfeld Chernozem",
        bundesland: "Niederösterreich",
        dominant_soil_type: "Chernozem",
        nfk_mm: 115,
        land_cover_class: "Arable Cropland",
        drought_vulnerability: "extreme",
        projected_spei_3m: -1.8,
        provenance_tier: "modeled_impact",
        note: "High irrigation demand.",
      },
    },
  ],
};

const SAMPLE_FLOODS: HoraFloodCollectionResponse = {
  type: "FeatureCollection",
  year: 2075,
  time_mode: "projection",
  scenario: "gwl_4_0",
  season: "annual",
  total: 1,
  features: [
    {
      type: "Feature",
      id: "danube_ooe",
      geometry: {
        type: "Polygon",
        coordinates: [
          [
            [13.8, 48.25],
            [14.4, 48.25],
            [14.4, 48.35],
            [13.8, 48.25],
          ],
        ],
      },
      properties: {
        corridor_id: "danube_ooe",
        river_name: "Donau",
        region: "Eferdinger Becken",
        bundesland: "Oberösterreich",
        baseline_return_period_yr: 100,
        projected_return_period_yr: 48,
        heavy_precip_shift_pct: 22.4,
        hazard_level: "HQ100",
        provenance_tier: "modeled_impact",
        exposure_note: "Floodplain corridor.",
      },
    },
  ],
};

const SAMPLE_HAZARDS: AlpineHazardCollectionResponse = {
  type: "FeatureCollection",
  year: 2075,
  time_mode: "projection",
  scenario: "gwl_4_0",
  season: "summer",
  quantile: "p50",
  total: 1,
  features: [
    {
      type: "Feature",
      id: "hohe_tauern",
      geometry: {
        type: "Polygon",
        coordinates: [
          [
            [12.4, 47.0],
            [13.0, 47.0],
            [12.8, 47.2],
            [12.4, 47.0],
          ],
        ],
      },
      properties: {
        region_id: "hohe_tauern",
        name: "Hohe Tauern",
        bundesland: "Salzburg / Kärnten",
        primary_mode: "permafrost_rockfall",
        eaws_danger_level: 4,
        eaws_label: "High",
        permafrost_thaw_index: 0.82,
        critical_elevation_m: 3150,
        provenance_tier: "modeled_impact",
        advisory_note: "Elevated rockfall risk.",
      },
    },
  ],
};

const SAMPLE_RIVER_GAUGES: RiverGaugeCollectionResponse = {
  type: "FeatureCollection",
  year: 2027,
  time_mode: "live",
  total: 1,
  warning_count: 1,
  by_tier: { hq1_warning: 1 },
  features: [
    {
      type: "Feature",
      id: "ehyd_national:207068",
      geometry: { type: "Point", coordinates: [14.285, 48.313] },
      properties: {
        station_id: "ehyd_national:207068",
        hzb_number: "207068",
        name: "Linz",
        waterbody: "Donau",
        bundesland: "Oberösterreich",
        provider: "ehyd_national",
        elevation_m: 251,
        discharge_m3s: 4120,
        river_level_cm: 580,
        water_temp_c: 5.2,
        flood_tier: "hq1_warning",
        trend: "rising",
        hq1_m3s: 3950,
        hq10_m3s: 6200,
        hq30_m3s: 7400,
        hq100_m3s: 9100,
        projected_q_shift_pct: null,
        observed_at: "2027-01-02T00:00:00Z",
        provenance_tier: "observed",
        detail_url: null,
      },
    },
  ],
};

const SAMPLE_REGIONS: BundeslandSummaryCollection = {
  type: "FeatureCollection",
  attribution: "BEV / Statistik Austria (CC BY 4.0)",
  year: 2085,
  time_mode: "projection",
  scenario: "gwl_4_0",
  season: "summer",
  quantile: "p50",
  total: 1,
  features: [
    {
      type: "Feature",
      id: "bundesland_4",
      geometry: {
        type: "MultiPolygon",
        coordinates: [[[[13.5, 48.0], [14.5, 48.0], [14.5, 48.5], [13.5, 48.0]]]],
      },
      properties: {
        iso: "4",
        name: "Oberösterreich",
        mean_elevation_m: 560,
        mean_temp_c: 22.8,
        temp_anomaly_c: 4.9,
        precip_anomaly_pct: -14.2,
        mean_spei_3m: -1.65,
        snowline_0c_elevation_m: 3450,
        live_station_count: 95,
        live_river_alerts: 0,
        risk_level: "severe",
        provenance_tier: "modeled_impact",
      },
    },
  ],
};

const SAMPLE_FOREST: ForestVitalityCollectionResponse = {
  type: "FeatureCollection",
  year: 2085,
  time_mode: "projection",
  scenario: "gwl_4_0",
  season: "summer",
  quantile: "p50",
  two_gen_ceiling_m: 1580,
  critical_zones_count: 1,
  total: 1,
  features: [
    {
      type: "Feature",
      id: "waldviertel_spruce",
      geometry: {
        type: "Polygon",
        coordinates: [[[14.9, 48.35], [15.7, 48.35], [15.7, 48.9], [14.9, 48.35]]],
      },
      properties: {
        zone_id: "waldviertel_spruce",
        name: "Waldviertel",
        bundesland: "Niederösterreich",
        mean_elevation_m: 610,
        spruce_share_pct: 68,
        bark_beetle_generations: 3.1,
        drought_vitality_index: 28,
        projected_spei_3m: -1.7,
        two_gen_ceiling_m: 1580,
        risk_tier: "critical",
        provenance_tier: "modeled_impact",
        advisory_note: "Priority broadleaf mix.",
      },
    },
  ],
};

const SAMPLE_UHI: UrbanHeatCollectionResponse = {
  type: "FeatureCollection",
  year: 2085,
  time_mode: "projection",
  scenario: "gwl_4_0",
  season: "summer",
  quantile: "p50",
  max_tropical_nights_yr: 84,
  extreme_cities_count: 1,
  total: 1,
  features: [
    {
      type: "Feature",
      id: "wien",
      geometry: { type: "Point", coordinates: [16.3738, 48.2082] },
      properties: {
        city_id: "wien",
        name: "Wien",
        bundesland: "Wien",
        elevation_m: 171,
        population_k: 2005,
        uhi_intensity_c: 3.5,
        baseline_tropical_nights_yr: 18.5,
        tropical_nights_yr: 84,
        delta_tropical_nights: 65.5,
        heatwave_days_yr: 64,
        peak_urban_temp_c: 41.2,
        stress_tier: "extreme",
        provenance_tier: "modeled_impact",
        adaptation_note: "Urban cooling corridors.",
      },
    },
  ],
};

describe("colorScales", () => {
  it("maps domain values into valid RGBA channels", () => {
    expect(temperatureColor(-12)[2]).toBeGreaterThan(temperatureColor(28)[2]);
    expect(precipitationColor(0.0)[3]).toBe(0);
    expect(precipitationColor(5.0)[3]).toBeGreaterThan(100);
    expect(speiAridityColor(-1.8)[0]).toBeGreaterThan(speiAridityColor(1.5)[0]);
    expect(snowDepthColor(0)[3]).toBe(0);
    expect(snowDepthColor(150)[3]).toBeGreaterThan(100);
    expect(groundwaterStatusColor("very_low")[0]).toBe(225);
    expect(groundwaterStatusColor("normal")[1]).toBe(185);
    expect(temperatureAnomalyColor(5.0)[0]).toBeGreaterThan(temperatureAnomalyColor(-2.5)[0]);
    expect(precipAnomalyColor(-35)[0]).toBeGreaterThan(precipAnomalyColor(35)[0]);
    expect(soilVulnerabilityColor("extreme")[0]).toBe(190);
    expect(horaFloodColor(35)[0]).toBe(219);
    expect(eawsDangerColor(1)[0]).toBe(204);
    expect(eawsDangerColor(4)[0]).toBe(255);
    expect(riverFloodTierColor("hq10_warning")[0]).toBe(225);
    expect(riverFloodTierColor("mean_water")[1]).toBe(185);
    expect(regionalRiskColor("severe")[0]).toBe(225);
    expect(regionalRiskColor("low")[1]).toBe(185);
    expect(forestRiskColor("critical")[0]).toBe(185);
    expect(urbanHeatColor("extreme")[0]).toBe(190);
  });
});

describe("buildClimateDeckLayers", () => {
  it("constructs deck.gl layers matching active layer visibility toggles", () => {
    const allVisible = Object.fromEntries(
      Object.entries(INITIAL_CLIMATE_LAYERS).map(([k, v]) => [k, { ...v, visible: true }])
    ) as typeof INITIAL_CLIMATE_LAYERS;

    const layers = buildClimateDeckLayers({
      layers: allVisible,
      climateSurface: SAMPLE_SURFACE,
      groundwaterBodies: SAMPLE_GW_BODIES,
      riverGauges: SAMPLE_RIVER_GAUGES,
      glaciers: SAMPLE_GLACIERS,
      soilRetention: SAMPLE_SOILS,
      horaFloodZones: SAMPLE_FLOODS,
      alpineHazards: SAMPLE_HAZARDS,
      forestVitality: SAMPLE_FOREST,
      urbanHeat: SAMPLE_UHI,
      regionalSummary: SAMPLE_REGIONS,
      stations: SAMPLE_STATIONS,
      onHover: vi.fn(),
    });

    const ids = layers.map((l) => l.id);
    expect(ids).toContain("climate-temperature-grid");
    expect(ids).toContain("climate-precipitation-grid");
    expect(ids).toContain("climate-aridity-spei-grid");
    expect(ids).toContain("climate-snowpack-grid");
    expect(ids).toContain("hydro-wisa-groundwater-bodies");
    expect(ids).toContain("hydro-groundwater-well-columns");
    expect(ids).toContain("hydro-river-gauges");
    expect(ids).toContain("impact-forest-bark-beetle-zones");
    expect(ids).toContain("impact-urban-heat-columns");
    expect(ids).toContain("admin-bundeslaender-climate-scorecard");
    expect(ids).toContain("cryosphere-glaciers-2023");
    expect(ids).toContain("ebod-soil-retention-zones");
    expect(ids).toContain("hora-flood-corridors");
    expect(ids).toContain("alpine-eaws-permafrost-hazards");
    expect(ids).toContain("geosphere-tawes-live-markers");
  });

  it("uses compact UHI column radii and emits German hover tooltips in DE mode", () => {
    const onHover = vi.fn();
    const layers = buildClimateDeckLayers({
      layers: {
        ...INITIAL_CLIMATE_LAYERS,
        urban_heat: { ...INITIAL_CLIMATE_LAYERS.urban_heat, visible: true },
      },
      climateSurface: null,
      groundwaterBodies: null,
      glaciers: null,
      urbanHeat: SAMPLE_UHI,
      stations: null,
      language: "de",
      onHover,
    });

    const uhiLayer = layers.find((l) => l.id === "impact-urban-heat-columns");
    expect(uhiLayer).toBeDefined();
    expect((uhiLayer?.props as { radius?: number }).radius).toBeLessThanOrEqual(2000);

    const hoverHandler = (uhiLayer?.props as unknown as { onHover?: (info: unknown) => void })
      ?.onHover;
    hoverHandler?.({ x: 100, y: 120, object: SAMPLE_UHI.features[0] });

    expect(onHover).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Wien — Städtische Hitzeinsel",
        badge: "EXTREM HITZE",
      })
    );
  });
});
