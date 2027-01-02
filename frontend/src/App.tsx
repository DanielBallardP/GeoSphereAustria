import { Columns2, FlaskConical, Moon, Sun } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import {
  fetchAlpineHazards,
  fetchClimateSurface,
  fetchCompareSummary,
  fetchForestVitality,
  fetchGlaciers,
  fetchGroundwaterBodies,
  fetchHealth,
  fetchHoraFloodZones,
  fetchMapConfig,
  fetchRegionalSummary,
  fetchRiverGauges,
  fetchScenariosCatalog,
  fetchSoilRetention,
  fetchSources,
  fetchStations,
  fetchUrbanHeat,
  inspectLocation,
  syncAllLiveProviders,
} from "./api/client";
import { AdaptationLabModal } from "./components/AdaptationLabModal";
import { AttributionModal } from "./components/AttributionModal";
import { AustriaMap3D } from "./components/AustriaMap3D";
import { ClimateLegend } from "./components/ClimateLegend";
import { CompareControlOverlay } from "./components/CompareControlOverlay";
import { InspectorPanel } from "./components/InspectorPanel";
import { MapControlsPanel } from "./components/MapControlsPanel";
import { MapHoverTooltip } from "./components/MapHoverTooltip";
import { MethodologyModal } from "./components/MethodologyModal";
import { PlaceSearchBar } from "./components/PlaceSearchBar";
import { SystemStatusModal } from "./components/SystemStatusModal";
import { TelemetryBar } from "./components/TelemetryBar";
import { TimeSliderBar } from "./components/TimeSliderBar";
import { UI_STRINGS } from "./i18n/translations";
import { useCompareStore } from "./store/compareStore";
import { useInspectStore } from "./store/inspectStore";
import { useLayerStore } from "./store/layerStore";
import { useMapStore } from "./store/mapStore";
import { usePreferencesStore } from "./store/preferencesStore";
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
  const [adaptationLabOpen, setAdaptationLabOpen] = useState(false);

  const setMapConfig = useMapStore((s) => s.setMapConfig);

  const setClimateSurface = useLayerStore((s) => s.setClimateSurface);
  const setGroundwaterBodies = useLayerStore((s) => s.setGroundwaterBodies);
  const setRiverGauges = useLayerStore((s) => s.setRiverGauges);
  const setGlaciers = useLayerStore((s) => s.setGlaciers);
  const setSoilRetention = useLayerStore((s) => s.setSoilRetention);
  const setHoraFloodZones = useLayerStore((s) => s.setHoraFloodZones);
  const setAlpineHazards = useLayerStore((s) => s.setAlpineHazards);
  const setForestVitality = useLayerStore((s) => s.setForestVitality);
  const setUrbanHeat = useLayerStore((s) => s.setUrbanHeat);
  const setRegionalSummary = useLayerStore((s) => s.setRegionalSummary);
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

  const compareEnabled = useCompareStore((s) => s.enabled);
  const splitPercent = useCompareStore((s) => s.splitPercent);
  const rightYear = useCompareStore((s) => s.rightYear);
  const rightScenario = useCompareStore((s) => s.rightScenario);
  const rightSeason = useCompareStore((s) => s.rightSeason);
  const rightQuantile = useCompareStore((s) => s.rightQuantile);
  const toggleCompare = useCompareStore((s) => s.toggleEnabled);
  const setRightLayerData = useCompareStore((s) => s.setRightLayerData);

  const language = usePreferencesStore((s) => s.language);
  const theme = usePreferencesStore((s) => s.theme);
  const setLanguage = usePreferencesStore((s) => s.setLanguage);
  const toggleTheme = usePreferencesStore((s) => s.toggleTheme);
  const t = UI_STRINGS[language];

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
    if (parsed.compareEnabled) {
      useCompareStore.setState({
        enabled: true,
        ...(parsed.rightYear !== undefined ? { rightYear: parsed.rightYear } : {}),
        ...(parsed.rightScenario ? { rightScenario: parsed.rightScenario } : {}),
        ...(parsed.rightSeason ? { rightSeason: parsed.rightSeason } : {}),
        ...(parsed.rightQuantile ? { rightQuantile: parsed.rightQuantile } : {}),
        ...(parsed.splitPercent !== undefined ? { splitPercent: parsed.splitPercent } : {}),
      });
    }
  }, []);

  const refreshTemporalLayers = useCallback(
    async (params: TemporalQueryParams, signal?: AbortSignal) => {
      const [
        surface,
        gwBodies,
        riverGaugeData,
        glacierData,
        soilData,
        floodData,
        hazardData,
        forestData,
        urbanHeatData,
        regionalData,
      ] = await Promise.all([
        fetchClimateSurface(params, signal),
        fetchGroundwaterBodies(params, signal),
        fetchRiverGauges(params, signal),
        fetchGlaciers(
          { year: params.year, scenario: params.scenario, quantile: params.quantile },
          signal
        ),
        fetchSoilRetention(params, signal),
        fetchHoraFloodZones(params, signal),
        fetchAlpineHazards(params, signal),
        fetchForestVitality(params, signal),
        fetchUrbanHeat(params, signal),
        fetchRegionalSummary(params, signal),
      ]);
      setClimateSurface(surface);
      setGroundwaterBodies(gwBodies);
      setRiverGauges(riverGaugeData);
      setGlaciers(glacierData);
      setSoilRetention(soilData);
      setHoraFloodZones(floodData);
      setAlpineHazards(hazardData);
      setForestVitality(forestData);
      setUrbanHeat(urbanHeatData);
      setRegionalSummary(regionalData);
    },
    [
      setClimateSurface,
      setGroundwaterBodies,
      setRiverGauges,
      setGlaciers,
      setSoilRetention,
      setHoraFloodZones,
      setAlpineHazards,
      setForestVitality,
      setUrbanHeat,
      setRegionalSummary,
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

  // Reactive Right-Pane & Austria Delta Summary fetch while 3D Split Compare Mode is active
  useEffect(() => {
    if (!compareEnabled || !health) return;
    const controller = new AbortController();
    const rightParams: TemporalQueryParams = {
      year: rightYear,
      scenario: rightScenario,
      season: rightSeason,
      quantile: rightQuantile,
    };
    const leftParams: TemporalQueryParams = { year, scenario, season, quantile };

    const timeoutId = window.setTimeout(() => {
      Promise.all([
        fetchClimateSurface(rightParams, controller.signal),
        fetchGroundwaterBodies(rightParams, controller.signal),
        fetchRiverGauges(rightParams, controller.signal),
        fetchGlaciers(
          { year: rightYear, scenario: rightScenario, quantile: rightQuantile },
          controller.signal
        ),
        fetchSoilRetention(rightParams, controller.signal),
        fetchHoraFloodZones(rightParams, controller.signal),
        fetchAlpineHazards(rightParams, controller.signal),
        fetchForestVitality(rightParams, controller.signal),
        fetchUrbanHeat(rightParams, controller.signal),
        fetchRegionalSummary(rightParams, controller.signal),
        fetchCompareSummary(leftParams, rightParams, controller.signal),
      ])
        .then(
          ([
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
            compareSummary,
          ]) => {
            setRightLayerData({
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
              compareSummary,
            });
          }
        )
        .catch(() => {
          // Non-fatal during rapid slider scrubbing
        });
    }, 90);

    return () => {
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [
    compareEnabled,
    health,
    year,
    scenario,
    season,
    quantile,
    rightYear,
    rightScenario,
    rightSeason,
    rightQuantile,
    setRightLayerData,
  ]);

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
        <AustriaMap3D side="left" />

        {/* Optional Synchronized Right-Pane 3D Comparison Canvas (clipped by curtain) */}
        {compareEnabled && (
          <div
            className="absolute inset-0 z-[1]"
            style={{ clipPath: `inset(0 0 0 ${splitPercent}%)` }}
          >
            <AustriaMap3D side="right" />
          </div>
        )}

        <CompareControlOverlay />

        {/* Top Floating Scientific HUD Bar */}
        <header className="pointer-events-none absolute inset-x-0 top-0 z-20 flex flex-wrap items-center justify-between gap-2 p-3">
          <div className="pointer-events-auto flex items-center gap-2.5 rounded-2xl border border-slate-700/80 bg-slate-900/90 px-3 py-2 shadow-xl backdrop-blur-md">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-sky-400 to-emerald-400 text-xs font-bold text-slate-950">
              AT
            </div>
            <div>
              <h1 className="text-sm font-semibold leading-tight tracking-tight text-white">
                GeoSphereAustria
              </h1>
              <p className="text-[11px] text-slate-400">{t.appSubtitle}</p>
            </div>

            {/* Easy-to-find DE / EN Language Switcher & Light / Dark Theme Switch */}
            <div className="ml-1 flex items-center gap-1.5 border-l border-slate-700/80 pl-2.5">
              <div
                data-testid="language-switcher"
                role="group"
                aria-label="Language switcher"
                className="flex overflow-hidden rounded-lg border border-slate-700 bg-slate-950/80 p-0.5 text-[10px] font-semibold"
              >
                <button
                  type="button"
                  onClick={() => setLanguage("de")}
                  aria-pressed={language === "de"}
                  className={`rounded px-1.5 py-0.5 transition ${
                    language === "de"
                      ? "bg-sky-400 text-slate-950"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  DE
                </button>
                <button
                  type="button"
                  onClick={() => setLanguage("en")}
                  aria-pressed={language === "en"}
                  className={`rounded px-1.5 py-0.5 transition ${
                    language === "en"
                      ? "bg-sky-400 text-slate-950"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  EN
                </button>
              </div>

              <button
                type="button"
                data-testid="theme-switcher"
                onClick={toggleTheme}
                aria-label={theme === "dark" ? t.switchToLight : t.switchToDark}
                title={theme === "dark" ? t.switchToLight : t.switchToDark}
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-700 bg-slate-800/90 text-amber-300 transition hover:border-sky-400/60 hover:text-white"
              >
                {theme === "dark" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              </button>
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
              title={t.systemHealthTitle}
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
                ? t.syncing
                : health?.status === "ok"
                  ? `API v${health.version}`
                  : t.standaloneMap}
            </button>

            <button
              type="button"
              data-testid="compare-toggle"
              onClick={toggleCompare}
              aria-pressed={compareEnabled}
              title={t.compare}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                compareEnabled
                  ? "border-amber-400/60 bg-amber-500/20 text-amber-200 shadow-sm"
                  : "border-slate-700 bg-slate-800/90 text-slate-200 hover:border-slate-500 hover:text-white"
              }`}
            >
              <Columns2 className="h-3.5 w-3.5" />
              {t.compare}
            </button>

            <button
              type="button"
              data-testid="sector-lab-toggle"
              onClick={() => setAdaptationLabOpen(true)}
              title={t.sectorLabTitle}
              className="inline-flex items-center gap-1.5 rounded-lg border border-violet-500/40 bg-violet-500/15 px-2.5 py-1 text-[11px] font-medium text-violet-200 transition hover:bg-violet-500/25"
            >
              <FlaskConical className="h-3.5 w-3.5" />
              {t.sectorLab}
            </button>

            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="rounded-lg border border-sky-500/40 bg-sky-500/15 px-3 py-1 text-[11px] font-medium text-sky-300 transition hover:bg-sky-500/25"
            >
              {t.dataSources} ({sources.length})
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
                {t.clickToInspectHint}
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
      <AdaptationLabModal open={adaptationLabOpen} onClose={() => setAdaptationLabOpen(false)} />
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
