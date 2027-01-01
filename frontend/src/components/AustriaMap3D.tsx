import {
  Map as MapLibreMap,
  NavigationControl,
  ScaleControl,
  type LngLat,
  type MapMouseEvent,
} from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef, useState } from "react";
import {
  basemapLayerId,
  BORDER_LINE_LAYER_ID,
  BORDER_MASK_LAYER_ID,
  buildAustriaMapStyle,
  OVERLAY_LABELS_LAYER_ID,
  TERRAIN_SOURCE_ID,
} from "../map/styleBuilder";
import { useMapStore } from "../store/mapStore";

interface AustriaMap3DProps {
  /** Extension hook for PR #5+ (deck.gl MapboxOverlay & future custom layer plugins). */
  onMapReady?: (map: MapLibreMap) => void;
}

export function AustriaMap3D({ onMapReady }: AustriaMap3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const [mapLoaded, setMapLoaded] = useState(false);

  const mapConfig = useMapStore((s) => s.mapConfig);
  const basemapId = useMapStore((s) => s.basemapId);
  const terrain3D = useMapStore((s) => s.terrain3D);
  const exaggeration = useMapStore((s) => s.exaggeration);
  const showOverlayLabels = useMapStore((s) => s.showOverlayLabels);
  const showBorders = useMapStore((s) => s.showBorders);
  const flyToRequest = useMapStore((s) => s.flyToRequest);
  const updateTelemetry = useMapStore((s) => s.updateTelemetry);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || mapRef.current) return;

    const initialState = useMapStore.getState();
    const { default_camera: cam, max_bounds: maxBounds } = initialState.mapConfig;

    const map = new MapLibreMap({
      container,
      style: buildAustriaMapStyle(
        initialState.mapConfig,
        initialState.basemapId,
        initialState.showOverlayLabels,
        initialState.showBorders
      ),
      center: [cam.longitude, cam.latitude],
      zoom: cam.zoom,
      pitch: cam.pitch,
      bearing: cam.bearing,
      maxPitch: 80,
      minZoom: 6.2,
      maxZoom: 17.5,
      maxBounds: [
        [maxBounds[0], maxBounds[1]],
        [maxBounds[2], maxBounds[3]],
      ],
      attributionControl: false,
    });

    map.addControl(new NavigationControl({ visualizePitch: true }), "bottom-right");
    map.addControl(new ScaleControl({ maxWidth: 120, unit: "metric" }), "bottom-right");

    let rafId: number | null = null;
    let pendingLngLat: LngLat | null = null;

    const flushCursorTelemetry = () => {
      rafId = null;
      if (!pendingLngLat || !mapRef.current) return;
      const elevationRaw = mapRef.current.queryTerrainElevation(pendingLngLat);
      updateTelemetry({
        longitude: pendingLngLat.lng,
        latitude: pendingLngLat.lat,
        elevationM:
          typeof elevationRaw === "number" && Number.isFinite(elevationRaw)
            ? Math.round(elevationRaw)
            : null,
      });
    };

    map.on("load", () => {
      const state = useMapStore.getState();
      if (state.terrain3D && map.getSource(TERRAIN_SOURCE_ID)) {
        map.setTerrain({
          source: TERRAIN_SOURCE_ID,
          exaggeration: state.exaggeration,
        });
      }
      setMapLoaded(true);
      onMapReady?.(map);
    });

    map.on("mousemove", (event: MapMouseEvent) => {
      pendingLngLat = event.lngLat;
      if (rafId === null) {
        rafId = window.requestAnimationFrame(flushCursorTelemetry);
      }
    });

    map.on("move", () => {
      updateTelemetry({
        zoom: map.getZoom(),
        pitch: map.getPitch(),
        bearing: map.getBearing(),
      });
    });

    mapRef.current = map;

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      map.remove();
      mapRef.current = null;
      setMapLoaded(false);
    };
  }, [onMapReady, updateTelemetry]);

  // Reactive basemap + overlay label visibility
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoaded) return;

    for (const bm of mapConfig.basemaps) {
      const layerId = basemapLayerId(bm.id);
      if (map.getLayer(layerId)) {
        map.setLayoutProperty(layerId, "visibility", bm.id === basemapId ? "visible" : "none");
      }
    }

    const activeBasemap = mapConfig.basemaps.find((b) => b.id === basemapId);
    const shouldShowOverlay = showOverlayLabels && (activeBasemap?.supports_overlay_labels ?? false);
    if (map.getLayer(OVERLAY_LABELS_LAYER_ID)) {
      map.setLayoutProperty(
        OVERLAY_LABELS_LAYER_ID,
        "visibility",
        shouldShowOverlay ? "visible" : "none"
      );
    }
  }, [basemapId, showOverlayLabels, mapConfig.basemaps, mapLoaded]);

  // Reactive Austrian border & vignette mask
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoaded) return;

    const visibility = showBorders ? "visible" : "none";
    if (map.getLayer(BORDER_MASK_LAYER_ID)) {
      map.setLayoutProperty(BORDER_MASK_LAYER_ID, "visibility", visibility);
    }
    if (map.getLayer(BORDER_LINE_LAYER_ID)) {
      map.setLayoutProperty(BORDER_LINE_LAYER_ID, "visibility", visibility);
    }
  }, [showBorders, mapLoaded]);

  // Reactive 3D terrain & vertical exaggeration
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoaded || !map.getSource(TERRAIN_SOURCE_ID)) return;

    if (terrain3D) {
      map.setTerrain({ source: TERRAIN_SOURCE_ID, exaggeration });
    } else {
      map.setTerrain(null);
    }
  }, [terrain3D, exaggeration, mapLoaded]);

  // Smooth 3D fly-to transitions
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoaded || !flyToRequest) return;

    map.flyTo({
      center: [flyToRequest.longitude, flyToRequest.latitude],
      zoom: flyToRequest.zoom,
      pitch: flyToRequest.pitch,
      bearing: flyToRequest.bearing,
      duration: 1400,
      essential: true,
    });
  }, [flyToRequest, mapLoaded]);

  return (
    <div
      ref={containerRef}
      data-testid="austria-map-3d"
      className="h-full w-full"
      aria-label="Interactive 3D topographic map of Austria"
    />
  );
}
