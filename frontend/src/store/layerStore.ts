import { create } from "zustand";
import type { ClimateCubeStatusResponse } from "../types/api";
import type {
  AlpineHazardCollectionResponse,
  BundeslandSummaryCollection,
  ClimateLayerId,
  ClimateLayerState,
  ClimateSurfaceResponse,
  ForestVitalityCollectionResponse,
  GlacierCollectionResponse,
  GroundwaterBodyFeatureCollection,
  HoraFloodCollectionResponse,
  IngestionStatusResponse,
  MapHoverTooltipData,
  RiverGaugeCollectionResponse,
  SoilRetentionCollectionResponse,
  StationFeatureCollection,
  UrbanHeatCollectionResponse,
} from "../types/layers";

export const INITIAL_CLIMATE_LAYERS: Record<ClimateLayerId, ClimateLayerState> = {
  temperature: {
    id: "temperature",
    title: "Air Temperature (Lapse-Rate)",
    shortTitle: "Temperature",
    unit: "°C",
    provenanceLabel: "Reanalysis",
    dataTier: "simplified_model",
    visible: false,
    opacity: 0.7,
    legendGradient:
      "linear-gradient(90deg, #312e81 0%, #2563eb 25%, #38bdf8 40%, #10b981 62%, #f59e0b 82%, #e11d48 100%)",
    legendTicks: ["-15 °C", "0 °C", "12 °C", "22 °C", "32 °C"],
    description: "Elevation-aware Alpine thermal field derived from live GeoSphere TAWES stations.",
  },
  precipitation: {
    id: "precipitation",
    title: "Precipitation (INCA / TAWES)",
    shortTitle: "Precipitation",
    unit: "mm",
    provenanceLabel: "Reanalysis",
    dataTier: "simplified_model",
    visible: false,
    opacity: 0.75,
    legendGradient: "linear-gradient(90deg, #38bdf8 0%, #0ea5e9 35%, #2563eb 70%, #7c3aed 100%)",
    legendTicks: ["0.2 mm", "1.5 mm", "3.0 mm", "6+ mm"],
    description: "Spatial rainfall & snowfall intensity over Austrian mountain & valley corridors.",
  },
  groundwater: {
    id: "groundwater",
    title: "Groundwater & WISA Aquifers",
    shortTitle: "Groundwater",
    unit: "Percentile",
    provenanceLabel: "Observed",
    dataTier: "live_observed",
    visible: true,
    opacity: 0.8,
    legendGradient:
      "linear-gradient(90deg, #e11d48 0%, #f59e0b 25%, #10b981 50%, #0ea5e9 75%, #2563eb 100%)",
    legendTicks: ["Very Low", "Low", "Normal", "High", "Very High"],
    description:
      "WISA porous aquifers & 3D well columns from eHYD, hydro.ooe.gv.at, Tirol, and Kärnten.",
  },
  river_gauges: {
    id: "river_gauges",
    title: "River Discharge & Flood Gauges",
    shortTitle: "River Gauges",
    unit: "m³/s",
    provenanceLabel: "Observed",
    dataTier: "live_observed",
    visible: false,
    opacity: 0.9,
    legendGradient:
      "linear-gradient(90deg, #f59e0b 0%, #10b981 24%, #0ea5e9 46%, #f97316 68%, #e11d48 85%, #9333ea 100%)",
    legendTicks: ["Low", "Mean", "Elev", "HQ1", "HQ10", "HQ30+"],
    description:
      "Live Austrian river discharge (Q m³/s), stage (W cm), and HQ1–HQ30 flood alert tiers across all 9 states.",
  },
  aridity_spei: {
    id: "aridity_spei",
    title: "Aridity & Drought (SPEI-3)",
    shortTitle: "Aridity (SPEI)",
    unit: "SPEI",
    provenanceLabel: "Derived",
    dataTier: "simplified_model",
    visible: false,
    opacity: 0.7,
    legendGradient:
      "linear-gradient(90deg, #9a3412 0%, #d97706 25%, #e2e8f0 50%, #14b8a6 75%, #0369a1 100%)",
    legendTicks: ["-2.0 Dry", "-1.0", "0.0", "+1.0", "+2.0 Wet"],
    description: "Standardized Precipitation Evapotranspiration Index highlighting drought zones.",
  },
  snow_snowline: {
    id: "snow_snowline",
    title: "Snowpack & 0 °C Snowline",
    shortTitle: "Snow & Snowline",
    unit: "cm",
    provenanceLabel: "Reanalysis",
    dataTier: "simplified_model",
    visible: false,
    opacity: 0.8,
    legendGradient: "linear-gradient(90deg, rgba(125,211,252,0.4) 0%, #7dd3fc 40%, #f8fafc 100%)",
    legendTicks: ["2 cm", "60 cm", "120 cm", "180+ cm"],
    description: "Alpine snow cover depth and dynamic live 0 °C isotherm altitude.",
  },
  glaciers_gi5: {
    id: "glaciers_gi5",
    title: "Austrian Glaciers (GI1–GI5)",
    shortTitle: "Glaciers",
    unit: "km²",
    provenanceLabel: "Observed",
    dataTier: "simplified_model",
    visible: true,
    opacity: 0.85,
    legendGradient: "linear-gradient(90deg, #38bdf8 0%, #bae6fd 100%)",
    legendTicks: ["Glacier Margin", "Ice Extent"],
    description: "Multi-epoch Austrian Glacier Inventory footprints (1969, 1998, 2006, 2015, 2023).",
  },
  soil_retention: {
    id: "soil_retention",
    title: "eBOD Soil Water Retention",
    shortTitle: "Soil Retention",
    unit: "nFK mm",
    provenanceLabel: "Derived",
    dataTier: "simplified_model",
    visible: false,
    opacity: 0.72,
    legendGradient:
      "linear-gradient(90deg, #10b981 0%, #eab308 35%, #f97316 70%, #be123c 100%)",
    legendTicks: ["Low Risk", "Moderate", "High", "Extreme"],
    description:
      "BFW eBOD usable field capacity (nFK) & CORINE land-cover agricultural drought vulnerability.",
  },
  hora_flood: {
    id: "hora_flood",
    title: "HORA Flood Risk Corridors",
    shortTitle: "HORA Floods",
    unit: "HQ yr",
    provenanceLabel: "Derived",
    dataTier: "simplified_model",
    visible: false,
    opacity: 0.78,
    legendGradient:
      "linear-gradient(90deg, #0ea5e9 0%, #2563eb 45%, #7c3aed 78%, #db2777 100%)",
    legendTicks: ["HQ100", "HQ75", "HQ50", "≤HQ35"],
    description:
      "BMLUK HORA riverine corridors showing HQ100 return-period compression under heavy-precip shifts.",
  },
  alpine_hazards: {
    id: "alpine_hazards",
    title: "EAWS Avalanche & Permafrost",
    shortTitle: "Alpine Hazards",
    unit: "EAWS 1–5",
    provenanceLabel: "Derived",
    dataTier: "simplified_model",
    visible: false,
    opacity: 0.75,
    legendGradient:
      "linear-gradient(90deg, #ccff66 0%, #ffff00 25%, #ff9900 50%, #ff0000 75%, #800080 100%)",
    legendTicks: ["1 Low", "2 Mod", "3 Cons", "4 High", "5 V.High"],
    description:
      "Seasonal European EAWS winter avalanche danger (1–5) & summer Alpine permafrost rockfall stress.",
  },
  forest_vitality: {
    id: "forest_vitality",
    title: "Forest & Bark-Beetle Risk (BFW)",
    shortTitle: "Forest Vitality",
    unit: "Gen/yr",
    provenanceLabel: "Derived",
    dataTier: "simplified_model",
    visible: false,
    opacity: 0.72,
    legendGradient:
      "linear-gradient(90deg, #16a34a 0%, #a3e635 34%, #f59e0b 68%, #b91c1c 100%)",
    legendTicks: ["Low", "Moderate", "High (2+)", "Critical"],
    description:
      "BFW PHENIPS spruce bark-beetle (Ips typographus) annual generations & drought resin vitality.",
  },
  urban_heat: {
    id: "urban_heat",
    title: "Urban Heat & Tropical Nights",
    shortTitle: "Urban Heat (UHI)",
    unit: "Nights/yr",
    provenanceLabel: "Derived",
    dataTier: "simplified_model",
    visible: false,
    opacity: 0.9,
    legendGradient:
      "linear-gradient(90deg, #facc15 0%, #f97316 35%, #ef4444 70%, #be123c 100%)",
    legendTicks: ["<10", "10–21", "22–39", "40+ Nights"],
    description:
      "3D Urban Heat Island columns showing nocturnal UHI excess & Tropical Nights (Tmin ≥ 20 °C).",
  },
  regional_summary: {
    id: "regional_summary",
    title: "Bundesländer Climate Scorecard",
    shortTitle: "9 States Summary",
    unit: "Stress",
    provenanceLabel: "Derived",
    dataTier: "official_geodata",
    visible: false,
    opacity: 0.65,
    legendGradient:
      "linear-gradient(90deg, #10b981 0%, #eab308 35%, #f97316 70%, #e11d48 100%)",
    legendTicks: ["Low", "Moderate", "Elevated", "Severe"],
    description:
      "Official BEV / Statistik Austria 9-Bundesländer polygons with regional warming, SPEI & station metrics.",
  },
};

export const LAYER_ORDER: ClimateLayerId[] = [
  "groundwater",
  "river_gauges",
  "glaciers_gi5",
  "temperature",
  "precipitation",
  "aridity_spei",
  "snow_snowline",
  "soil_retention",
  "hora_flood",
  "alpine_hazards",
  "forest_vitality",
  "urban_heat",
  "regional_summary",
];

interface LayerStoreState {
  layers: Record<ClimateLayerId, ClimateLayerState>;
  glacierEpoch: number;
  climateSurface: ClimateSurfaceResponse | null;
  groundwaterBodies: GroundwaterBodyFeatureCollection | null;
  riverGauges: RiverGaugeCollectionResponse | null;
  glaciers: GlacierCollectionResponse | null;
  soilRetention: SoilRetentionCollectionResponse | null;
  horaFloodZones: HoraFloodCollectionResponse | null;
  alpineHazards: AlpineHazardCollectionResponse | null;
  forestVitality: ForestVitalityCollectionResponse | null;
  urbanHeat: UrbanHeatCollectionResponse | null;
  regionalSummary: BundeslandSummaryCollection | null;
  stations: StationFeatureCollection | null;
  ingestionStatus: IngestionStatusResponse | null;
  cubeStatus: ClimateCubeStatusResponse | null;
  syncingLive: boolean;
  hoverTooltip: MapHoverTooltipData | null;

  toggleLayer: (id: ClimateLayerId) => void;
  setVisibleLayers: (visibleIds: ClimateLayerId[]) => void;
  setLayerOpacity: (id: ClimateLayerId, opacity: number) => void;
  setGlacierEpoch: (epoch: number) => void;
  setClimateSurface: (data: ClimateSurfaceResponse | null) => void;
  setGroundwaterBodies: (data: GroundwaterBodyFeatureCollection | null) => void;
  setRiverGauges: (data: RiverGaugeCollectionResponse | null) => void;
  setGlaciers: (data: GlacierCollectionResponse | null) => void;
  setSoilRetention: (data: SoilRetentionCollectionResponse | null) => void;
  setHoraFloodZones: (data: HoraFloodCollectionResponse | null) => void;
  setAlpineHazards: (data: AlpineHazardCollectionResponse | null) => void;
  setForestVitality: (data: ForestVitalityCollectionResponse | null) => void;
  setUrbanHeat: (data: UrbanHeatCollectionResponse | null) => void;
  setRegionalSummary: (data: BundeslandSummaryCollection | null) => void;
  setStations: (data: StationFeatureCollection | null) => void;
  setIngestionStatus: (data: IngestionStatusResponse | null) => void;
  setCubeStatus: (status: ClimateCubeStatusResponse | null) => void;
  setSyncingLive: (syncing: boolean) => void;
  setHoverTooltip: (tooltip: MapHoverTooltipData | null) => void;
}

export const useLayerStore = create<LayerStoreState>((set) => ({
  layers: INITIAL_CLIMATE_LAYERS,
  glacierEpoch: 2023,
  climateSurface: null,
  groundwaterBodies: null,
  riverGauges: null,
  glaciers: null,
  soilRetention: null,
  horaFloodZones: null,
  alpineHazards: null,
  forestVitality: null,
  urbanHeat: null,
  regionalSummary: null,
  stations: null,
  ingestionStatus: null,
  cubeStatus: null,
  syncingLive: false,
  hoverTooltip: null,

  toggleLayer: (id) =>
    set((state) => ({
      layers: {
        ...state.layers,
        [id]: { ...state.layers[id], visible: !state.layers[id].visible },
      },
    })),
  setVisibleLayers: (visibleIds) =>
    set((state) => {
      const targetSet = new Set(visibleIds);
      const next = { ...state.layers };
      for (const id of LAYER_ORDER) {
        next[id] = { ...next[id], visible: targetSet.has(id) };
      }
      return { layers: next };
    }),
  setLayerOpacity: (id, opacity) =>
    set((state) => ({
      layers: {
        ...state.layers,
        [id]: {
          ...state.layers[id],
          opacity: Math.max(0.1, Math.min(1.0, Number(opacity.toFixed(2)))),
        },
      },
    })),
  setGlacierEpoch: (glacierEpoch) => set({ glacierEpoch }),
  setClimateSurface: (climateSurface) => set({ climateSurface }),
  setGroundwaterBodies: (groundwaterBodies) => set({ groundwaterBodies }),
  setRiverGauges: (riverGauges) => set({ riverGauges }),
  setGlaciers: (glaciers) => set({ glaciers }),
  setSoilRetention: (soilRetention) => set({ soilRetention }),
  setHoraFloodZones: (horaFloodZones) => set({ horaFloodZones }),
  setAlpineHazards: (alpineHazards) =>
    set((state) => ({
      alpineHazards,
      layers: {
        ...state.layers,
        alpine_hazards: {
          ...state.layers.alpine_hazards,
          dataTier:
            (alpineHazards?.total ?? 0) >= 50 ? "official_geodata" : "simplified_model",
        },
      },
    })),
  setForestVitality: (forestVitality) => set({ forestVitality }),
  setUrbanHeat: (urbanHeat) => set({ urbanHeat }),
  setRegionalSummary: (regionalSummary) => set({ regionalSummary }),
  setStations: (stations) => set({ stations }),
  setIngestionStatus: (ingestionStatus) => set({ ingestionStatus }),
  setCubeStatus: (cubeStatus) =>
    set((state) => {
      const rasterTier = cubeStatus?.gridded_rasters_official
        ? "official_geodata"
        : "simplified_model";
      return {
        cubeStatus,
        layers: {
          ...state.layers,
          temperature: { ...state.layers.temperature, dataTier: rasterTier },
          precipitation: { ...state.layers.precipitation, dataTier: rasterTier },
          aridity_spei: { ...state.layers.aridity_spei, dataTier: rasterTier },
          snow_snowline: { ...state.layers.snow_snowline, dataTier: rasterTier },
        },
      };
    }),
  setSyncingLive: (syncingLive) => set({ syncingLive }),
  setHoverTooltip: (hoverTooltip) => set({ hoverTooltip }),
}));
