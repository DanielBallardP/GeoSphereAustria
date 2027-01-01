import { useCallback, useEffect, useState } from "react";
import {
  fetchAlpineHazards,
  fetchClimateSurface,
  fetchGlaciers,
  fetchGroundwaterBodies,
  fetchHealth,
  fetchHoraFloodZones,
  fetchMapConfig,
  fetchScenariosCatalog,
  fetchSoilRetention,
  fetchSources,
  fetchStations,
  inspectLocation,
  syncAllLiveProviders,
} from "./api/client";
import { AttributionModal } from "./components/AttributionModal";
import { AustriaMap3D } from "./components/AustriaMap3D";
import { ClimateLegend } from "./components/ClimateLegend";
import { InspectorPanel } from "./components/InspectorPanel";
import { MapControlsPanel } from "./components/MapControlsPanel";
import { MapHoverTooltip } from "./components/MapHoverTooltip";
import { MethodologyModal } from "./components/MethodologyModal";
import { PlaceSearchBar } from "./components/PlaceSearchBar";
import { SystemStatusModal } from "./components/SystemStatusModal";
import { TelemetryBar } from "./components/TelemetryBar";
import { TimeSliderBar } from "./components/TimeSliderBar";
import { useInspectStore } from "./store/inspectStore";
import { useLayerStore } from "./store/layerStore";
import { useMapStore } from "./store/mapStore";
import { useTimeStore } from "./store/timeStore";
import type { DataSource, HealthResponse } from "./types/api";
import type { TemporalQueryParams } from "./types/layers";
import { parseStateFromQuery } from "./utils/urlSync";

export default function App() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [sources, setSources] = useState<DataSource[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [methodologyOpen, setMethodologyOpen] = useState(false);
  const [statusModalOpen, setStatusModalOpen] = useState(false);

  const setMapConfig = useMapStore((s) => s.setMapConfig);

  const setClimateSurface = useLayerStore((s) => s.setClimateSurface);
  const setGroundwaterBodies = useLayerStore((s) => s.setGroundwaterBodies);
  const setGlaciers = useLayerStore((s) => s.setGlaciers);
  const setSoilRetention = useLayerStore((s) => s.setSoilRetention);
  const setHoraFloodZones = useLayerStore((s) => s.setHoraFloodZones);
  const setAlpineHazards = useLayerStore((s) => s.setAlpineHazards);
  const setStations = useLayerStore((s) => s.setStations);
  const setIngestionStatus = useLayerStore((s) => s.setIngestionStatus);
  const setSyncingLive = useLayerStore((s) => s.setSyncingLive);
  const syncingLive = useLayerStore((s) => s.syncingLive);

  const year = useTimeStore((s) => s.year);
  const scenario = useTimeStore((s) => s.scenario);
  const season = useTimeStore((s) => s.season);
  const quantile = useTimeStore((s) => s.quantile);
  const setCatalog = useTimeStore((s) => s.setCatalog);

  const inspectTarget = useInspectStore((s) => s.target);
  const setInspectData = useInspectStore((s) => s.setData);
  const setInspectLoading = useInspectStore((s) => s.setLoading);
  const setInspectError = useInspectStore((s) => s.setError);

  // Restore shareable permalink query params once on mount
  useEffect(() => {
    if (!window.location.search) return;
    const parsed = parseStateFromQuery(window.location.search);
    if (parsed.scenario) useTimeStore.setState({ scenario: parsed.scenario });
    if (parsed.year) useTimeStore.setState({ year: parsed.year });
    if (parsed.season) useTimeStore.setState({ season: parsed.season });
    if (parsed.quantile) useTimeStore.setState({ quantile: parsed.quantile });
    if (parsed.deltaMode !== undefined) useTimeStore.setState({ deltaMode: parsed.deltaMode });
    if (parsed.basemapId) useMapStore.getState().setBasemapId(parsed.basemapId);
    if (parsed.inspectTarget) useInspectStore.getState().setTarget(parsed.inspectTarget);
  }, []);

  const refreshTemporalLayers = useCallback(
    async (params: TemporalQueryParams, signal?: AbortSignal) => {
      const [surface, gwBodies, glacierData, soilData, floodData, hazardData] = await Promise.all([
        fetchClimateSurface(params, signal),
        fetchGroundwaterBodies(params, signal),
        fetchGlaciers(
          { year: params.year, scenario: params.scenario, quantile: params.quantile },
          signal
        ),
        fetchSoilRetention(params, signal),
        fetchHoraFloodZones(params, signal),
        fetchAlpineHazards(params, signal),
      ]);
      setClimateSurface(surface);
      setGroundwaterBodies(gwBodies);
      setGlaciers(glacierData);
      setSoilRetention(soilData);
      setHoraFloodZones(floodData);
      setAlpineHazards(hazardData);
    },
    [
      setClimateSurface,
      setGroundwaterBodies,
      setGlaciers,
      setSoilRetention,
      setHoraFloodZones,
      setAlpineHazards,
    ]
  );

  // Initial bootstrap load (health, sources, map config, scenarios catalog, stations)
  useEffect(() => {
    const controller = new AbortController();

    async function loadInitialState() {
      try {
        const [healthData, sourceData, mapConfigData, catalogData, stationData] =
          await Promise.all([
            fetchHealth(controller.signal),
            fetchSources(controller.signal),
            fetchMapConfig(controller.signal),
            fetchScenariosCatalog(controller.signal),
            fetchStations(controller.signal),
          ]);
        setHealth(healthData);
        setSources(sourceData.sources);
        setMapConfig(mapConfigData);
        setCatalog(catalogData);
        setStations(stationData);

        const ts = useTimeStore.getState();
        await refreshTemporalLayers(
          {
            year: ts.year,
            scenario: ts.scenario,
            season: ts.season,
            quantile: ts.quantile,
          },
          controller.signal
        );
        setError(null);
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(err instanceof Error ? err.message : "Failed to connect to backend API");
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    void loadInitialState();
    return () => controller.abort();
  }, [setMapConfig, setCatalog, setStations, refreshTemporalLayers]);

  // Debounced reactive temporal & scenario layer updates whenever Time Slider changes
  useEffect(() => {
    if (!health) return;
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => {
      refreshTemporalLayers({ year, scenario, season, quantile }, controller.signal).catch(
        () => {
          // Non-fatal during rapid slider scrubbing
        }
      );
    }, 90);

    return () => {
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [year, scenario, season, quantile, health, refreshTemporalLayers]);

  // Reactive point/regional climate inspection whenever target or timeline state changes
  useEffect(() => {
    if (!inspectTarget || !health) return;
    const controller = new AbortController();
    setInspectLoading(true);

    const timeoutId = window.setTimeout(() => {
      inspectLocation(
        {
          latitude: inspectTarget.latitude,
          longitude: inspectTarget.longitude,
          elevation_m: inspectTarget.elevationM,
          year,
          scenario,
          season,
          quantile,
        },
        controller.signal
      )
        .then((result) => {
          setInspectData(result);
          setInspectError(null);
        })
        .catch((err) => {
          if (!controller.signal.aborted) {
            setInspectError(err instanceof Error ? err.message : "Failed to inspect location");
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) {
            setInspectLoading(false);
          }
        });
    }, 80);

    return () => {
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [
    inspectTarget,
    year,
    scenario,
    season,
    quantile,
    health,
    setInspectData,
    setInspectLoading,
    setInspectError,
  ]);

  const handleSyncLive = useCallback(async () => {
    setSyncingLive(true);
    try {
      const status = await syncAllLiveProviders();
      setIngestionStatus(status);
      const stationData = await fetchStations();
      setStations(stationData);
      useTimeStore.getState().snapToLive();
      const ts = useTimeStore.getState();
      await refreshTemporalLayers({
        year: ts.year,
        scenario: ts.scenario,
        season: ts.season,
        quantile: ts.quantile,
      });
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Live Austrian open-data sync failed");
    } finally {
      setSyncingLive(false);
    }
  }, [refreshTemporalLayers, setIngestionStatus, setStations, setSyncingLive]);

  const handleProviderSynced = useCallback(async () => {
    const stationData = await fetchStations();
    setStations(stationData);
    const ts = useTimeStore.getState();
    await refreshTemporalLayers({
      year: ts.year,
      scenario: ts.scenario,
      season: ts.season,
      quantile: ts.quantile,
    });
  }, [refreshTemporalLayers, setStations]);

  return (
    <div className="relative flex h-screen w-screen flex-col overflow-hidden bg-slate-950 text-slate-100">
      {/* Full-bleed 3D Austrian Terrain + deck.gl GPU Climate Viewport */}
      <div className="relative flex-1 overflow-hidden">
        <AustriaMap3D />

        {/* Top Floating Scientific HUD Bar */}
        <header className="pointer-events-none absolute inset-x-0 top-0 z-20 flex flex-wrap items-center justify-between gap-3 p-3">
          <div className="pointer-events-auto flex items-center gap-3 rounded-2xl border border-slate-700/80 bg-slate-900/90 px-3.5 py-2 shadow-xl backdrop-blur-md">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-sky-400 to-emerald-400 text-xs font-bold text-slate-950">
              AT
            </div>
            <div>
              <h1 className="text-sm font-semibold leading-tight tracking-tight text-white">
                GeoSphereAustria
              </h1>
              <p className="text-[11px] text-slate-400">3D Digital Climate Twin</p>
            </div>
          </div>

          <div className="pointer-events-auto flex flex-1 justify-center px-2">
            <PlaceSearchBar />
          </div>

          <div className="pointer-events-auto flex items-center gap-2 rounded-2xl border border-slate-700/80 bg-slate-900/90 px-3 py-1.5 shadow-xl backdrop-blur-md">
            <button
              type="button"
              data-testid="health-badge"
              onClick={() => setStatusModalOpen(true)}
              title="Inspect system health & live ingestion freshness"
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition hover:brightness-110 ${
                health?.status === "ok"
                  ? "border-emerald-500/30 bg-emerald-500/15 text-emerald-300"
                  : error
                    ? "border-amber-500/30 bg-amber-500/15 text-amber-300"
                    : "border-slate-700 bg-slate-800 text-slate-300"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  health?.status === "ok"
                    ? "bg-emerald-400"
                    : error
                      ? "bg-amber-400"
                      : "animate-pulse bg-slate-400"
                }`}
              />
              {loading
                ? "Syncing..."
                : health?.status === "ok"
                  ? `API v${health.version}`
                  : "Standalone Map"}
            </button>

            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="rounded-lg border border-sky-500/40 bg-sky-500/15 px-3 py-1 text-[11px] font-medium text-sky-300 transition hover:bg-sky-500/25"
            >
              Data Sources ({sources.length})
            </button>
          </div>
        </header>

        {/* Left Collapsible Climate & Terrain Control Drawer */}
        <div className="pointer-events-none absolute left-3 top-20 z-10">
          <MapControlsPanel onSyncLive={() => void handleSyncLive()} />
        </div>

        {/* Top-Right Inspector Drawer OR Floating Color Ramp Legends (zero overlap) */}
        <div className="pointer-events-none absolute right-3 top-20 z-10 flex flex-col items-end gap-2">
          {error && (
            <div
              role="status"
              className="pointer-events-auto max-w-xs rounded-xl border border-amber-500/40 bg-slate-900/95 px-3.5 py-2 text-[11px] text-amber-200 shadow-lg backdrop-blur"
            >
              Backend API notice ({error}). Start FastAPI to stream live Austrian climate layers.
            </div>
          )}
          {inspectTarget ? (
            <InspectorPanel />
          ) : (
            <>
              <ClimateLegend />
              <div className="rounded-full border border-slate-700/70 bg-slate-900/80 px-3 py-1 text-[10px] text-slate-400 backdrop-blur">
                Click anywhere in Austria to inspect 1961–2100 trends
              </div>
            </>
          )}
        </div>

        {/* Bottom Unified Time Slider & Scenario Picker (clears left drawer & right nav controls) */}
        <div className="pointer-events-none absolute bottom-3 left-3 right-14 z-20 flex justify-center lg:left-[21.5rem]">
          <TimeSliderBar onOpenMethodology={() => setMethodologyOpen(true)} />
        </div>
      </div>

      {/* Bottom Live Telemetry & Attribution Bar */}
      <TelemetryBar onOpenAttribution={() => setModalOpen(true)} />

      <MapHoverTooltip />
      <MethodologyModal open={methodologyOpen} onClose={() => setMethodologyOpen(false)} />
      <SystemStatusModal
        open={statusModalOpen}
        onClose={() => setStatusModalOpen(false)}
        onSyncAll={handleSyncLive}
        onProviderSynced={handleProviderSynced}
        syncingAll={syncingLive}
      />
      <AttributionModal open={modalOpen} onClose={() => setModalOpen(false)} sources={sources} />
    </div>
  );
}
