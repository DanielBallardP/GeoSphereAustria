import type { LayerSpecification, SourceSpecification, StyleSpecification } from "maplibre-gl";
import { AUSTRIA_BORDER_GEOJSON, AUSTRIA_OUTER_MASK_GEOJSON } from "../data/austriaData";
import type { MapConfigResponse } from "../types/api";

export const TERRAIN_SOURCE_ID = "austria-terrain-dem";
export const OVERLAY_LABELS_SOURCE_ID = "basemap-overlay-labels";
export const OVERLAY_LABELS_LAYER_ID = "basemap-overlay-labels-layer";
export const BORDER_MASK_LAYER_ID = "austria-outer-mask-layer";
export const BORDER_LINE_LAYER_ID = "austria-border-line-layer";

export function basemapLayerId(basemapId: string): string {
  return `basemap-layer-${basemapId}`;
}

export function buildAustriaMapStyle(
  config: MapConfigResponse,
  initialBasemapId: string,
  showOverlayLabels: boolean,
  showBorders: boolean
): StyleSpecification {
  const defaultTerrain =
    config.terrain_providers.find((provider) => provider.is_default) ??
    config.terrain_providers[0];

  const sources: Record<string, SourceSpecification> = {};
  const layers: LayerSpecification[] = [
    {
      id: "background",
      type: "background",
      paint: {
        "background-color": "#020617",
      },
    },
  ];

  for (const bm of config.basemaps) {
    sources[bm.id] = {
      type: "raster",
      tiles: bm.tiles,
      tileSize: bm.tile_size,
      maxzoom: bm.maxzoom,
      attribution: bm.attribution,
    };

    layers.push({
      id: basemapLayerId(bm.id),
      type: "raster",
      source: bm.id,
      layout: {
        visibility: bm.id === initialBasemapId ? "visible" : "none",
      },
      paint: bm.dark_filter
        ? {
            "raster-brightness-max": 0.42,
            "raster-contrast": 0.25,
            "raster-saturation": -0.85,
          }
        : {
            "raster-opacity": 1,
          },
    });
  }

  sources[OVERLAY_LABELS_SOURCE_ID] = {
    type: "raster",
    tiles: config.overlay_labels_tiles,
    tileSize: 256,
    maxzoom: 19,
    attribution: "Grundkarte Overlay: basemap.at (CC BY 4.0)",
  };

  const activeBasemap = config.basemaps.find((b) => b.id === initialBasemapId);
  const overlayVisible = showOverlayLabels && (activeBasemap?.supports_overlay_labels ?? false);

  layers.push({
    id: OVERLAY_LABELS_LAYER_ID,
    type: "raster",
    source: OVERLAY_LABELS_SOURCE_ID,
    layout: {
      visibility: overlayVisible ? "visible" : "none",
    },
    paint: {
      "raster-opacity": 0.92,
    },
  });

  if (defaultTerrain) {
    sources[TERRAIN_SOURCE_ID] = {
      type: "raster-dem",
      tiles: defaultTerrain.tiles,
      tileSize: defaultTerrain.tile_size,
      maxzoom: defaultTerrain.maxzoom,
      encoding: defaultTerrain.encoding,
      attribution: defaultTerrain.attribution,
    };
  }

  sources["austria-outer-mask"] = {
    type: "geojson",
    data: AUSTRIA_OUTER_MASK_GEOJSON,
  };

  sources["austria-border"] = {
    type: "geojson",
    data: AUSTRIA_BORDER_GEOJSON,
  };

  layers.push(
    {
      id: BORDER_MASK_LAYER_ID,
      type: "fill",
      source: "austria-outer-mask",
      layout: {
        visibility: showBorders ? "visible" : "none",
      },
      paint: {
        "fill-color": "#020617",
        "fill-opacity": 0.48,
      },
    },
    {
      id: BORDER_LINE_LAYER_ID,
      type: "line",
      source: "austria-border",
      layout: {
        visibility: showBorders ? "visible" : "none",
      },
      paint: {
        "line-color": "#38bdf8",
        "line-width": 2,
        "line-opacity": 0.85,
      },
    }
  );

  return {
    version: 8,
    sources,
    layers,
    sky: {
      "sky-color": "#0f172a",
      "sky-horizon-blend": 0.45,
      "horizon-color": "#1e293b",
      "horizon-fog-blend": 0.65,
      "fog-color": "#0f172a",
      "fog-ground-blend": 0.25,
    },
  };
}
