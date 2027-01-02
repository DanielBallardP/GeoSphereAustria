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

interface MapState {
  mapConfig: MapConfigResponse;
  basemapId: string;
  terrain3D: boolean;
  exaggeration: number;
  showOverlayLabels: boolean;
  showBorders: boolean;
  showAdminBorders: boolean;
  activePresetId: string | null;
  flyToRequest: FlyToRequest | null;
  cursorTelemetry: CursorTelemetry;

  setMapConfig: (config: MapConfigResponse) => void;
  setBasemapId: (basemapId: string) => void;
  setTerrain3D: (enabled: boolean) => void;
  setExaggeration: (value: number) => void;
  setShowOverlayLabels: (show: boolean) => void;
  setShowBorders: (show: boolean) => void;
  setShowAdminBorders: (show: boolean) => void;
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
  showAdminBorders: true,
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
  setShowAdminBorders: (showAdminBorders) => set({ showAdminBorders }),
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
