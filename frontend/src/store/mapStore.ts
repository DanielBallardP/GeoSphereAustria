import { create } from "zustand";
import { DEFAULT_MAP_CONFIG } from "../data/austriaData";
import type { CursorTelemetry, MapConfigResponse } from "../types/api";

export interface FlyToRequest {
  longitude: number;
  latitude: number;
  zoom: number;
  pitch: number;
  bearing: number;
  nonce: number;
}

/**
 * Extensible client-side layer metadata slot for future PRs (PR #5+ climate overlays,
 * groundwater bodies, snowlines, glaciers, and future user-added datasets).
 */
export interface MapLayerSlot {
  id: string;
  title: string;
  category: string;
  visible: boolean;
  opacity: number;
  targetPr: string;
}

interface MapState {
  mapConfig: MapConfigResponse;
  basemapId: string;
  terrain3D: boolean;
  exaggeration: number;
  showOverlayLabels: boolean;
  showBorders: boolean;
  activePresetId: string | null;
  flyToRequest: FlyToRequest | null;
  cursorTelemetry: CursorTelemetry;
  layerSlots: MapLayerSlot[];

  setMapConfig: (config: MapConfigResponse) => void;
  setBasemapId: (basemapId: string) => void;
  setTerrain3D: (enabled: boolean) => void;
  setExaggeration: (value: number) => void;
  setShowOverlayLabels: (show: boolean) => void;
  setShowBorders: (show: boolean) => void;
  flyTo: (target: Omit<FlyToRequest, "nonce">, presetId?: string | null) => void;
  updateTelemetry: (telemetry: Partial<CursorTelemetry>) => void;
}

export const useMapStore = create<MapState>((set) => ({
  mapConfig: DEFAULT_MAP_CONFIG,
  basemapId: "bmapgelaende",
  terrain3D: true,
  exaggeration: DEFAULT_MAP_CONFIG.default_camera.exaggeration,
  showOverlayLabels: true,
  showBorders: true,
  activePresetId: "whole_austria",
  flyToRequest: null,
  cursorTelemetry: {
    longitude: null,
    latitude: null,
    elevationM: null,
    zoom: DEFAULT_MAP_CONFIG.default_camera.zoom,
    pitch: DEFAULT_MAP_CONFIG.default_camera.pitch,
    bearing: DEFAULT_MAP_CONFIG.default_camera.bearing,
  },
  layerSlots: [
    {
      id: "precip_inca",
      title: "Precipitation (INCA / SPARTACUS)",
      category: "meteorology",
      visible: false,
      opacity: 0.75,
      targetPr: "PR #5",
    },
    {
      id: "groundwater_wisa",
      title: "Groundwater Levels (eHYD / OÖ)",
      category: "hydrography",
      visible: false,
      opacity: 0.8,
      targetPr: "PR #5",
    },
    {
      id: "aridity_spei",
      title: "Aridity & Drought (WINFORE SPEI)",
      category: "meteorology",
      visible: false,
      opacity: 0.75,
      targetPr: "PR #5",
    },
    {
      id: "snow_glaciers",
      title: "Snowline & Glaciers (SNOWGRID / GI5)",
      category: "cryosphere",
      visible: false,
      opacity: 0.8,
      targetPr: "PR #5",
    },
  ],

  setMapConfig: (mapConfig) =>
    set((state) => {
      const hasCurrentBasemap = mapConfig.basemaps.some((b) => b.id === state.basemapId);
      return {
        mapConfig,
        basemapId: hasCurrentBasemap
          ? state.basemapId
          : (mapConfig.basemaps[0]?.id ?? state.basemapId),
      };
    }),
  setBasemapId: (basemapId) => set({ basemapId }),
  setTerrain3D: (terrain3D) => set({ terrain3D }),
  setExaggeration: (value) =>
    set({ exaggeration: Math.min(3.0, Math.max(0.5, Number(value.toFixed(2)))) }),
  setShowOverlayLabels: (showOverlayLabels) => set({ showOverlayLabels }),
  setShowBorders: (showBorders) => set({ showBorders }),
  flyTo: (target, presetId = null) =>
    set({
      activePresetId: presetId,
      flyToRequest: { ...target, nonce: Date.now() + Math.random() },
    }),
  updateTelemetry: (telemetry) =>
    set((state) => ({
      cursorTelemetry: { ...state.cursorTelemetry, ...telemetry },
    })),
}));
