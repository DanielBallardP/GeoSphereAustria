import { create } from "zustand";
import type {
  ClimateLayerId,
  ClimateLayerState,
  ClimateSurfaceResponse,
  GlacierCollectionResponse,
  GroundwaterBodyFeatureCollection,
  IngestionStatusResponse,
  MapHoverTooltipData,
  StationFeatureCollection,
} from "../types/layers";

export const INITIAL_CLIMATE_LAYERS: Record<ClimateLayerId, ClimateLayerState> = {
  temperature: {
    id: "temperature",
    title: "Air Temperature (Lapse-Rate)",
    shortTitle: "Temperature",
    unit: "°C",
    provenanceLabel: "Reanalysis",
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
    visible: true,
    opacity: 0.8,
    legendGradient:
      "linear-gradient(90deg, #e11d48 0%, #f59e0b 25%, #10b981 50%, #0ea5e9 75%, #2563eb 100%)",
    legendTicks: ["Very Low", "Low", "Normal", "High", "Very High"],
    description:
      "WISA porous aquifers & 3D well columns from eHYD, hydro.ooe.gv.at, Tirol, and Kärnten.",
  },
  aridity_spei: {
    id: "aridity_spei",
    title: "Aridity & Drought (SPEI-3)",
    shortTitle: "Aridity (SPEI)",
    unit: "SPEI",
    provenanceLabel: "Derived",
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
    visible: true,
    opacity: 0.85,
    legendGradient: "linear-gradient(90deg, #38bdf8 0%, #bae6fd 100%)",
    legendTicks: ["Glacier Margin", "Ice Extent"],
    description: "Multi-epoch Austrian Glacier Inventory footprints (1969, 1998, 2006, 2015, 2023).",
  },
};

export const LAYER_ORDER: ClimateLayerId[] = [
  "groundwater",
  "glaciers_gi5",
  "temperature",
  "precipitation",
  "aridity_spei",
  "snow_snowline",
];

interface LayerStoreState {
  layers: Record<ClimateLayerId, ClimateLayerState>;
  glacierEpoch: number;
  climateSurface: ClimateSurfaceResponse | null;
  groundwaterBodies: GroundwaterBodyFeatureCollection | null;
  glaciers: GlacierCollectionResponse | null;
  stations: StationFeatureCollection | null;
  ingestionStatus: IngestionStatusResponse | null;
  syncingLive: boolean;
  hoverTooltip: MapHoverTooltipData | null;

  toggleLayer: (id: ClimateLayerId) => void;
  setLayerOpacity: (id: ClimateLayerId, opacity: number) => void;
  setGlacierEpoch: (epoch: number) => void;
  setClimateSurface: (data: ClimateSurfaceResponse | null) => void;
  setGroundwaterBodies: (data: GroundwaterBodyFeatureCollection | null) => void;
  setGlaciers: (data: GlacierCollectionResponse | null) => void;
  setStations: (data: StationFeatureCollection | null) => void;
  setIngestionStatus: (data: IngestionStatusResponse | null) => void;
  setSyncingLive: (syncing: boolean) => void;
  setHoverTooltip: (tooltip: MapHoverTooltipData | null) => void;
}

export const useLayerStore = create<LayerStoreState>((set) => ({
  layers: INITIAL_CLIMATE_LAYERS,
  glacierEpoch: 2023,
  climateSurface: null,
  groundwaterBodies: null,
  glaciers: null,
  stations: null,
  ingestionStatus: null,
  syncingLive: false,
  hoverTooltip: null,

  toggleLayer: (id) =>
    set((state) => ({
      layers: {
        ...state.layers,
        [id]: { ...state.layers[id], visible: !state.layers[id].visible },
      },
    })),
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
  setGlaciers: (glaciers) => set({ glaciers }),
  setStations: (stations) => set({ stations }),
  setIngestionStatus: (ingestionStatus) => set({ ingestionStatus }),
  setSyncingLive: (syncingLive) => set({ syncingLive }),
  setHoverTooltip: (hoverTooltip) => set({ hoverTooltip }),
}));
