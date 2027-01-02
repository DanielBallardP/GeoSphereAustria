import { MapLibreOverlay } from "@deck.gl/maplibre";
import {
  Map as MapLibreMap,
  NavigationControl,
  ScaleControl,
  setWorkerUrl,
  type ImageSource,
  type LngLat,
  type MapMouseEvent,
} from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import maplibreWorkerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import { useEffect, useRef, useState } from "react";

// Ensure Vite dev and production builds resolve MapLibre GL v6's ESM Web Worker reliably.
setWorkerUrl(maplibreWorkerUrl);
import {
  buildClimateRasterUrl,
  fetchBezirkeGeoJson,
  fetchBundeslaenderGeoJson,
  type DrapedRasterVariable,
} from "../api/client";
import { buildClimateDeckLayers } from "../layers/deckLayerFactory";
import {
  basemapLayerId,
  BORDER_LINE_LAYER_ID,
  BORDER_MASK_LAYER_ID,
  buildAustriaMapStyle,
  OVERLAY_LABELS_LAYER_ID,
  TERRAIN_SOURCE_ID,
} from "../map/styleBuilder";
import { useCompareStore } from "../store/compareStore";
import { useInspectStore } from "../store/inspectStore";
import { useLayerStore } from "../store/layerStore";
import { useMapStore } from "../store/mapStore";
import { usePreferencesStore } from "../store/preferencesStore";
import { getTimeMode, useTimeStore } from "../store/timeStore";

const activeMapInstances: Partial<Record<"left" | "right", MapLibreMap>> = {};
let syncingCamera = false;

const DRAPED_RASTER_VARIABLES: readonly DrapedRasterVariable[] = [
  "temperature",
  "precipitation",
  "aridity_spei",
  "snow_snowline",
];

const AUSTRIA_RASTER_COORDS: [
  [number, number],
  [number, number],
  [number, number],
  [number, number],
] = [
  [9.5, 49.05],
  [17.2, 49.05],
  [17.2, 46.35],
  [9.5, 46.35],
];

interface AustriaMap3DProps {
  /** Which comparison pane this 3D canvas renders ("left" is always the primary canvas). */
  side?: "left" | "right";
  /** Extension hook for future PRs (time-slider shaders, click-to-inspect). */
  onMapReady?: (map: MapLibreMap) => void;
}

export function AustriaMap3D({ side = "left", onMapReady }: AustriaMap3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const deckOverlayRef = useRef<MapLibreOverlay | null>(null);
  const lastRasterUrlsRef = useRef<Partial<Record<DrapedRasterVariable, string>>>({});
  const [mapLoaded, setMapLoaded] = useState(false);

  const mapConfig = useMapStore((s) => s.mapConfig);
  const basemapId = useMapStore((s) => s.basemapId);
  const terrain3D = useMapStore((s) => s.terrain3D);
  const exaggeration = useMapStore((s) => s.exaggeration);
  const showOverlayLabels = useMapStore((s) => s.showOverlayLabels);
  const showBorders = useMapStore((s) => s.showBorders);
  const showAdminBorders = useMapStore((s) => s.showAdminBorders);
  const flyToRequest = useMapStore((s) => s.flyToRequest);
  const updateTelemetry = useMapStore((s) => s.updateTelemetry);

  const layers = useLayerStore((s) => s.layers);
  const leftClimateSurface = useLayerStore((s) => s.climateSurface);
  const leftGroundwaterBodies = useLayerStore((s) => s.groundwaterBodies);
  const leftRiverGauges = useLayerStore((s) => s.riverGauges);
  const leftGlaciers = useLayerStore((s) => s.glaciers);
  const leftSoilRetention = useLayerStore((s) => s.soilRetention);
  const leftHoraFloodZones = useLayerStore((s) => s.horaFloodZones);
  const leftAlpineHazards = useLayerStore((s) => s.alpineHazards);
  const leftForestVitality = useLayerStore((s) => s.forestVitality);
  const leftUrbanHeat = useLayerStore((s) => s.urbanHeat);
  const leftRegionalSummary = useLayerStore((s) => s.regionalSummary);
  const stations = useLayerStore((s) => s.stations);
  const setHoverTooltip = useLayerStore((s) => s.setHoverTooltip);

  const rightClimateSurface = useCompareStore((s) => s.rightClimateSurface);
  const rightGroundwaterBodies = useCompareStore((s) => s.rightGroundwaterBodies);
  const rightRiverGauges = useCompareStore((s) => s.rightRiverGauges);
  const rightGlaciers = useCompareStore((s) => s.rightGlaciers);
  const rightSoilRetention = useCompareStore((s) => s.rightSoilRetention);
  const rightHoraFloodZones = useCompareStore((s) => s.rightHoraFloodZones);
  const rightAlpineHazards = useCompareStore((s) => s.rightAlpineHazards);
  const rightForestVitality = useCompareStore((s) => s.rightForestVitality);
  const rightUrbanHeat = useCompareStore((s) => s.rightUrbanHeat);
  const rightRegionalSummary = useCompareStore((s) => s.rightRegionalSummary);
  const rightYear = useCompareStore((s) => s.rightYear);
  const rightScenario = useCompareStore((s) => s.rightScenario);
  const rightSeason = useCompareStore((s) => s.rightSeason);
  const rightQuantile = useCompareStore((s) => s.rightQuantile);

  const leftYear = useTimeStore((s) => s.year);
  const leftScenario = useTimeStore((s) => s.scenario);
  const leftSeason = useTimeStore((s) => s.season);
  const leftQuantile = useTimeStore((s) => s.quantile);
  const deltaMode = useTimeStore((s) => s.deltaMode);

  const activeYear = side === "right" ? rightYear : leftYear;
  const activeScenario = side === "right" ? rightScenario : leftScenario;
  const activeSeason = side === "right" ? rightSeason : leftSeason;
  const activeQuantile = side === "right" ? rightQuantile : leftQuantile;
  const isLiveMode = getTimeMode(activeYear) === "live";
  const climateSurface = side === "right" ? rightClimateSurface : leftClimateSurface;
  const groundwaterBodies = side === "right" ? rightGroundwaterBodies : leftGroundwaterBodies;
  const riverGauges = side === "right" ? rightRiverGauges : leftRiverGauges;
  const glaciers = side === "right" ? rightGlaciers : leftGlaciers;
  const soilRetention = side === "right" ? rightSoilRetention : leftSoilRetention;
  const horaFloodZones = side === "right" ? rightHoraFloodZones : leftHoraFloodZones;
  const alpineHazards = side === "right" ? rightAlpineHazards : leftAlpineHazards;
  const forestVitality = side === "right" ? rightForestVitality : leftForestVitality;
  const urbanHeat = side === "right" ? rightUrbanHeat : leftUrbanHeat;
  const regionalSummary = side === "right" ? rightRegionalSummary : leftRegionalSummary;

  const inspectTarget = useInspectStore((s) => s.target);
  const setInspectTarget = useInspectStore((s) => s.setTarget);
  const language = usePreferencesStore((s) => s.language);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || mapRef.current) return;

    const initialState = useMapStore.getState();
    const { default_camera: cam, max_bounds: maxBounds } = initialState.mapConfig;
    const peerOnMount = side === "right" ? activeMapInstances.left : undefined;
    const initialCenter: [number, number] = peerOnMount
      ? [peerOnMount.getCenter().lng, peerOnMount.getCenter().lat]
      : [cam.longitude, cam.latitude];
    const initialZoom = peerOnMount ? peerOnMount.getZoom() : cam.zoom;
    const initialPitch = peerOnMount ? peerOnMount.getPitch() : cam.pitch;
    const initialBearing = peerOnMount ? peerOnMount.getBearing() : cam.bearing;

    const map = new MapLibreMap({
      container,
      style: buildAustriaMapStyle(
        initialState.mapConfig,
        initialState.basemapId,
        initialState.showOverlayLabels,
        initialState.showBorders
      ),
      center: initialCenter,
      zoom: initialZoom,
      pitch: initialPitch,
      bearing: initialBearing,
      maxPitch: 80,
      minZoom: 6.2,
      maxZoom: 17.5,
      maxBounds: [
        [maxBounds[0], maxBounds[1]],
        [maxBounds[2], maxBounds[3]],
      ],
      attributionControl: false,
    });

    try {
      const deckOverlay = new MapLibreOverlay({
        interleaved: false,
        layers: [],
      });
      map.addControl(deckOverlay);
      deckOverlayRef.current = deckOverlay;
    } catch (err) {
      console.error("Failed to initialize deck.gl MapLibreOverlay:", err);
    }

    if (side === "left") {
      map.addControl(new NavigationControl({ visualizePitch: true }), "bottom-right");
      map.addControl(new ScaleControl({ maxWidth: 120, unit: "metric" }), "bottom-right");
    }

    activeMapInstances[side] = map;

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
      if (side === "left") {
        updateTelemetry({
          zoom: map.getZoom(),
          pitch: map.getPitch(),
          bearing: map.getBearing(),
        });
      }
      if (!syncingCamera) {
        const peer = activeMapInstances[side === "left" ? "right" : "left"];
        if (peer) {
          syncingCamera = true;
          peer.jumpTo({
            center: map.getCenter(),
            zoom: map.getZoom(),
            pitch: map.getPitch(),
            bearing: map.getBearing(),
          });
          syncingCamera = false;
        }
      }
    });

    map.on("click", (event: MapMouseEvent) => {
      const { lng, lat } = event.lngLat;
      if (lat < 45.4 || lat > 49.9 || lng < 8.2 || lng > 18.4) return;
      const elevRaw = map.queryTerrainElevation(event.lngLat);
      const elevationM =
        typeof elevRaw === "number" && Number.isFinite(elevRaw) ? Math.round(elevRaw) : null;
      setInspectTarget({ latitude: lat, longitude: lng, elevationM });
    });

    mapRef.current = map;

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      if (activeMapInstances[side] === map) {
        delete activeMapInstances[side];
      }
      if (deckOverlayRef.current) {
        map.removeControl(deckOverlayRef.current);
        deckOverlayRef.current = null;
      }
      map.remove();
      mapRef.current = null;
      setMapLoaded(false);
    };
  }, [side, onMapReady, setInspectTarget, updateTelemetry]);

  // Synchronize deck.gl WebGL2 climate & hydrography layers
  useEffect(() => {
    const overlay = deckOverlayRef.current;
    if (!overlay || !mapLoaded) return;

    const deckLayers = buildClimateDeckLayers({
      layers,
      climateSurface,
      groundwaterBodies,
      riverGauges,
      glaciers,
      soilRetention,
      horaFloodZones,
      alpineHazards,
      forestVitality,
      urbanHeat,
      regionalSummary,
      stations,
      terrainExaggeration: terrain3D ? exaggeration : 0,
      deltaMode,
      isLiveMode,
      drapedRasterActive: true,
      inspectTarget,
      language,
      onHover: setHoverTooltip,
    });
    overlay.setProps({ layers: deckLayers });
  }, [
    layers,
    climateSurface,
    groundwaterBodies,
    riverGauges,
    glaciers,
    soilRetention,
    horaFloodZones,
    alpineHazards,
    forestVitality,
    urbanHeat,
    regionalSummary,
    stations,
    terrain3D,
    exaggeration,
    deltaMode,
    isLiveMode,
    inspectTarget,
    language,
    setHoverTooltip,
    mapLoaded,
  ]);

  // Smooth 1 km terrain-draped RGBA climate rasters directly on MapLibre 3D DEM mesh
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoaded) return;

    const beforeLayerId = map.getLayer(OVERLAY_LABELS_LAYER_ID)
      ? OVERLAY_LABELS_LAYER_ID
      : map.getLayer(BORDER_LINE_LAYER_ID)
        ? BORDER_LINE_LAYER_ID
        : undefined;

    const revisionKey =
      isLiveMode && climateSurface?.station_sample_count
        ? `${climateSurface.station_sample_count}`
        : undefined;

    for (const variable of DRAPED_RASTER_VARIABLES) {
      const layerState = layers[variable];
      const sourceId = `climate-draped-src-${variable}`;
      const layerId = `climate-draped-layer-${variable}`;

      if (!layerState.visible) {
        if (map.getLayer(layerId)) {
          map.setLayoutProperty(layerId, "visibility", "none");
        }
        continue;
      }

      const url = buildClimateRasterUrl(
        variable,
        {
          year: activeYear,
          scenario: activeScenario,
          season: activeSeason,
          quantile: activeQuantile,
        },
        deltaMode,
        revisionKey
      );

      const existingSrc = map.getSource(sourceId) as ImageSource | undefined;
      if (!existingSrc) {
        map.addSource(sourceId, {
          type: "image",
          url,
          coordinates: AUSTRIA_RASTER_COORDS,
        });
        map.addLayer(
          {
            id: layerId,
            type: "raster",
            source: sourceId,
            layout: { visibility: "visible" },
            paint: {
              "raster-opacity": Math.min(0.95, layerState.opacity * 0.92),
              "raster-resampling": "linear",
              "raster-fade-duration": 100,
            },
          },
          beforeLayerId
        );
        lastRasterUrlsRef.current[variable] = url;
      } else {
        if (lastRasterUrlsRef.current[variable] !== url) {
          existingSrc.updateImage({ url, coordinates: AUSTRIA_RASTER_COORDS });
          lastRasterUrlsRef.current[variable] = url;
        }
        if (map.getLayer(layerId)) {
          map.setLayoutProperty(layerId, "visibility", "visible");
          map.setPaintProperty(
            layerId,
            "raster-opacity",
            Math.min(0.95, layerState.opacity * 0.92)
          );
        }
      }
    }
  }, [
    layers,
    activeYear,
    activeScenario,
    activeSeason,
    activeQuantile,
    deltaMode,
    isLiveMode,
    climateSurface?.station_sample_count,
    mapLoaded,
  ]);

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

  // Load official BEV / Statistik Austria Bundesländer (9) & Bezirke (117) draped vector borders
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoaded) return;

    const controller = new AbortController();
    Promise.all([
      fetchBundeslaenderGeoJson(controller.signal),
      fetchBezirkeGeoJson(controller.signal),
    ])
      .then(([statesGeo, bezirkeGeo]) => {
        if (controller.signal.aborted || !mapRef.current) return;
        const m = mapRef.current;
        const vis = useMapStore.getState().showAdminBorders ? "visible" : "none";

        if (!m.getSource("official-bezirke-src")) {
          m.addSource("official-bezirke-src", { type: "geojson", data: bezirkeGeo });
          m.addLayer({
            id: "official-bezirke-lines",
            type: "line",
            source: "official-bezirke-src",
            layout: { visibility: vis },
            paint: {
              "line-color": "#cbd5e1",
              "line-width": ["interpolate", ["linear"], ["zoom"], 7.5, 0.45, 11, 1.15],
              "line-opacity": ["interpolate", ["linear"], ["zoom"], 7.6, 0.0, 8.6, 0.45, 11, 0.65],
            },
          });
        }

        if (!m.getSource("official-bundeslaender-src")) {
          m.addSource("official-bundeslaender-src", { type: "geojson", data: statesGeo });
          m.addLayer({
            id: "official-bundeslaender-lines",
            type: "line",
            source: "official-bundeslaender-src",
            layout: { visibility: vis },
            paint: {
              "line-color": "#7dd3fc",
              "line-width": ["interpolate", ["linear"], ["zoom"], 6, 1.3, 10, 2.2],
              "line-opacity": 0.78,
              "line-dasharray": [4, 2],
            },
          });
        }
      })
      .catch(() => {
        // Standalone map fallback if API is offline
      });

    return () => controller.abort();
  }, [mapLoaded]);

  // Reactive official Bundesländer & Bezirke border visibility
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoaded) return;
    const visibility = showAdminBorders ? "visible" : "none";
    if (map.getLayer("official-bundeslaender-lines")) {
      map.setLayoutProperty("official-bundeslaender-lines", "visibility", visibility);
    }
    if (map.getLayer("official-bezirke-lines")) {
      map.setLayoutProperty("official-bezirke-lines", "visibility", visibility);
    }
  }, [showAdminBorders, mapLoaded]);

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

  // Smooth 3D fly-to transitions (left canvas drives right canvas automatically via move sync)
  useEffect(() => {
    const map = mapRef.current;
    if (side !== "left" || !map || !mapLoaded || !flyToRequest) return;

    map.flyTo({
      center: [flyToRequest.longitude, flyToRequest.latitude],
      zoom: flyToRequest.zoom,
      pitch: flyToRequest.pitch,
      bearing: flyToRequest.bearing,
      duration: 1400,
      essential: true,
    });
  }, [side, flyToRequest, mapLoaded]);

  return (
    <div
      ref={containerRef}
      data-testid={side === "right" ? "austria-map-3d-compare" : "austria-map-3d"}
      className="h-full w-full"
      aria-label={
        side === "right"
          ? "Right comparison 3D topographic map of Austria"
          : "Interactive 3D topographic map of Austria"
      }
    />
  );
}
