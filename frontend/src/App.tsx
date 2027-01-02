import { Columns2, FlaskConical, Moon, Sun } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  fetchAlpineHazards,
  fetchClimateCubeStatus,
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
} from "./api/client";
import { AdaptationLabModal } from "./components/AdaptationLabModal";
import { AttributionModal } from "./components/AttributionModal";
import { AustriaMap3D } from "./components/AustriaMap3D";
import { CitizenModePanel } from "./components/CitizenModePanel";
import { ClimateLegend } from "./components/ClimateLegend";
import { CompareControlOverlay } from "./components/CompareControlOverlay";
import { InspectorPanel } from "./components/InspectorPanel";
import { LegalModal } from "./components/LegalModal";
import { MapControlsPanel } from "./components/MapControlsPanel";
import { MapHoverTooltip } from "./components/MapHoverTooltip";
import { MethodologyModal } from "./components/MethodologyModal";
import { PlaceSearchBar } from "./components/PlaceSearchBar";
import { SystemStatusModal } from "./components/SystemStatusModal";
import { TelemetryBar } from "./components/TelemetryBar";
import { TimeSliderBar } from "./components/TimeSliderBar";
import { useIsMobile } from "./hooks/useViewport";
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
  const [legalOpen, setLegalOpen] = useState(false);

  const setMapConfig = useMapStore((s) => s.setMapConfig);

  const layers = useLayerStore((s) => s.layers);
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
  const setCubeStatus = useLayerStore((s) => s.setCubeStatus);
  const setSyncingLive = useLayerStore((s) => s.setSyncingLive);
  const syncingLive = useLayerStore((s) => s.syncingLive);

  // Stable visibility fingerprint so we only lazy-fetch currently enabled layers
  const visibleLayersKey = useMemo(
    () =>
      Object.values(layers)
        .filter((l) => l.visible)
        .map((l) => l.id)
        .sort()
        .join(","),
    [layers]
  );
  const leftFetchedStampsRef = useRef<Record<string, string>>({});
  const rightFetchedStampsRef = useRef<Record<string, string>>({});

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
  const uiMode = usePreferencesStore((s) => s.uiMode);
  const setLanguage = usePreferencesStore((s) => s.setLanguage);
  const toggleTheme = usePreferencesStore((s) => s.toggleTheme);
  const setUiMode = usePreferencesStore((s) => s.setUiMode);
  const isMobile = useIsMobile(768);
  const isCitizenMode = uiMode === "citizen";
  const t = UI_STRINGS[language];

  // WebGL2 single-canvas guard: disable dual-context split compare on mobile phones (<768px)
  const effectiveCompareEnabled = compareEnabled && !isMobile && !isCitizenMode;

  useEffect(() => {
    if (isMobile && compareEnabled) {
      useCompareStore.getState().setEnabled(false);
    }
  }, [isMobile, compareEnabled]);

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
      usePreferencesStore.getState().setUiMode("expert");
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
    async (
      params: TemporalQueryParams,
      signal?: AbortSignal,
      forceAllVisible = false
    ) => {
      const currentLayers = useLayerStore.getState().layers;
      const stamp = `${params.year}|${params.scenario}|${params.season}|${params.quantile}`;
      const stamps = leftFetchedStampsRef.current;
      const needs = (key: string, enabled: boolean) =>
        enabled && (forceAllVisible || stamps[key] !== stamp);

      const tasks: Promise<void>[] = [];

      // Always keep lightweight climate-surface hydrated for AT ΔT readout + 4 raster/surface overlays
      if (forceAllVisible || stamps.climateSurface !== stamp) {
        tasks.push(
          fetchClimateSurface(params, signal).then((surface) => {
            setClimateSurface(surface);
            stamps.climateSurface = stamp;
          })
        );
      }
      if (needs("groundwater", currentLayers.groundwater.visible)) {
        tasks.push(
          fetchGroundwaterBodies(params, signal).then((gwBodies) => {
            setGroundwaterBodies(gwBodies);
            stamps.groundwater = stamp;
          })
        );
      }
      if (needs("river_gauges", currentLayers.river_gauges.visible)) {
        tasks.push(
          fetchRiverGauges(params, signal).then((riverGaugeData) => {
            setRiverGauges(riverGaugeData);
            stamps.river_gauges = stamp;
          })
        );
      }
      if (needs("glaciers_gi5", currentLayers.glaciers_gi5.visible)) {
        tasks.push(
          fetchGlaciers(
            { year: params.year, scenario: params.scenario, quantile: params.quantile },
            signal
          ).then((glacierData) => {
            setGlaciers(glacierData);
            stamps.glaciers_gi5 = stamp;
          })
        );
      }
      if (needs("soil_retention", currentLayers.soil_retention.visible)) {
        tasks.push(
          fetchSoilRetention(params, signal).then((soilData) => {
            setSoilRetention(soilData);
            stamps.soil_retention = stamp;
          })
        );
      }
      if (needs("hora_flood", currentLayers.hora_flood.visible)) {
        tasks.push(
          fetchHoraFloodZones(params, signal).then((floodData) => {
            setHoraFloodZones(floodData);
            stamps.hora_flood = stamp;
          })
        );
      }
      if (needs("alpine_hazards", currentLayers.alpine_hazards.visible)) {
        tasks.push(
          fetchAlpineHazards(params, signal).then((hazardData) => {
            setAlpineHazards(hazardData);
            stamps.alpine_hazards = stamp;
          })
        );
      }
      if (needs("forest_vitality", currentLayers.forest_vitality.visible)) {
        tasks.push(
          fetchForestVitality(params, signal).then((forestData) => {
            setForestVitality(forestData);
            stamps.forest_vitality = stamp;
          })
        );
      }
      if (needs("urban_heat", currentLayers.urban_heat.visible)) {
        tasks.push(
          fetchUrbanHeat(params, signal).then((urbanHeatData) => {
            setUrbanHeat(urbanHeatData);
            stamps.urban_heat = stamp;
          })
        );
      }
      if (needs("regional_summary", currentLayers.regional_summary.visible)) {
        tasks.push(
          fetchRegionalSummary(params, signal).then((regionalData) => {
            setRegionalSummary(regionalData);
            stamps.regional_summary = stamp;
          })
        );
      }

      if (tasks.length > 0) {
        await Promise.all(tasks);
      }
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
        const [healthData, sourceData, mapConfigData, catalogData, stationData, cubeStatusData] =
          await Promise.all([
            fetchHealth(controller.signal),
            fetchSources(controller.signal),
            fetchMapConfig(controller.signal),
            fetchScenariosCatalog(controller.signal),
            fetchStations(controller.signal),
            fetchClimateCubeStatus(controller.signal).catch(() => null),
          ]);
        setHealth(healthData);
        setSources(sourceData.sources);
        setMapConfig(mapConfigData);
        setCatalog(catalogData);
        setStations(stationData);
        if (cubeStatusData) setCubeStatus(cubeStatusData);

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
  }, [setMapConfig, setCatalog, setStations, setCubeStatus, refreshTemporalLayers]);

  // Debounced reactive temporal & scenario layer updates whenever Time Slider or visible layers change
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
  }, [year, scenario, season, quantile, visibleLayersKey, health, refreshTemporalLayers]);

  // Reactive Right-Pane & Austria Delta Summary fetch (lazy per visible layer) while Compare Mode is active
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
    const rightStamp = `${rightYear}|${rightScenario}|${rightSeason}|${rightQuantile}`;
    const compareStamp = `${year}|${scenario}|${season}|${quantile}::${rightStamp}`;

    const timeoutId = window.setTimeout(() => {
      const currentLayers = useLayerStore.getState().layers;
      const stamps = rightFetchedStampsRef.current;
      const patch: Parameters<typeof setRightLayerData>[0] = {};
      const tasks: Promise<void>[] = [];

      const needSurface =
        currentLayers.temperature.visible ||
        currentLayers.precipitation.visible ||
        currentLayers.aridity_spei.visible ||
        currentLayers.snow_snowline.visible;

      if (needSurface && stamps.climateSurface !== rightStamp) {
        tasks.push(
          fetchClimateSurface(rightParams, controller.signal).then((v) => {
            patch.climateSurface = v;
            stamps.climateSurface = rightStamp;
          })
        );
      }
      if (currentLayers.groundwater.visible && stamps.groundwater !== rightStamp) {
        tasks.push(
          fetchGroundwaterBodies(rightParams, controller.signal).then((v) => {
            patch.groundwaterBodies = v;
            stamps.groundwater = rightStamp;
          })
        );
      }
      if (currentLayers.river_gauges.visible && stamps.river_gauges !== rightStamp) {
        tasks.push(
          fetchRiverGauges(rightParams, controller.signal).then((v) => {
            patch.riverGauges = v;
            stamps.river_gauges = rightStamp;
          })
        );
      }
      if (currentLayers.glaciers_gi5.visible && stamps.glaciers_gi5 !== rightStamp) {
        tasks.push(
          fetchGlaciers(
            { year: rightYear, scenario: rightScenario, quantile: rightQuantile },
            controller.signal
          ).then((v) => {
            patch.glaciers = v;
            stamps.glaciers_gi5 = rightStamp;
          })
        );
      }
      if (currentLayers.soil_retention.visible && stamps.soil_retention !== rightStamp) {
        tasks.push(
          fetchSoilRetention(rightParams, controller.signal).then((v) => {
            patch.soilRetention = v;
            stamps.soil_retention = rightStamp;
          })
        );
      }
      if (currentLayers.hora_flood.visible && stamps.hora_flood !== rightStamp) {
        tasks.push(
          fetchHoraFloodZones(rightParams, controller.signal).then((v) => {
            patch.horaFloodZones = v;
            stamps.hora_flood = rightStamp;
          })
        );
      }
      if (currentLayers.alpine_hazards.visible && stamps.alpine_hazards !== rightStamp) {
        tasks.push(
          fetchAlpineHazards(rightParams, controller.signal).then((v) => {
            patch.alpineHazards = v;
            stamps.alpine_hazards = rightStamp;
          })
        );
      }
      if (currentLayers.forest_vitality.visible && stamps.forest_vitality !== rightStamp) {
        tasks.push(
          fetchForestVitality(rightParams, controller.signal).then((v) => {
            patch.forestVitality = v;
            stamps.forest_vitality = rightStamp;
          })
        );
      }
      if (currentLayers.urban_heat.visible && stamps.urban_heat !== rightStamp) {
        tasks.push(
          fetchUrbanHeat(rightParams, controller.signal).then((v) => {
            patch.urbanHeat = v;
            stamps.urban_heat = rightStamp;
          })
        );
      }
      if (currentLayers.regional_summary.visible && stamps.regional_summary !== rightStamp) {
        tasks.push(
          fetchRegionalSummary(rightParams, controller.signal).then((v) => {
            patch.regionalSummary = v;
            stamps.regional_summary = rightStamp;
          })
        );
      }
      if (stamps.compareSummary !== compareStamp) {
        tasks.push(
          fetchCompareSummary(leftParams, rightParams, controller.signal).then((v) => {
            patch.compareSummary = v;
            stamps.compareSummary = compareStamp;
          })
        );
      }

      if (tasks.length > 0) {
        Promise.all(tasks)
          .then(() => setRightLayerData(patch))
          .catch(() => {
            // Non-fatal during rapid slider scrubbing
          });
      }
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
    visibleLayersKey,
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

  // Read-only refresh of cached telemetry & visible layers (never triggers upstream OGD crawls)
  const handleRefreshCachedData = useCallback(async () => {
    setSyncingLive(true);
    try {
      const stationData = await fetchStations();
      setStations(stationData);
      const ts = useTimeStore.getState();
      await refreshTemporalLayers(
        {
          year: ts.year,
          scenario: ts.scenario,
          season: ts.season,
          quantile: ts.quantile,
        },
        undefined,
        true
      );
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to refresh Austrian telemetry snapshot");
    } finally {
      setSyncingLive(false);
    }
  }, [refreshTemporalLayers, setStations, setSyncingLive]);

  return (
    <div className="relative flex h-screen w-screen flex-col overflow-hidden bg-slate-950 text-slate-100">
      {/* Full-bleed 3D Austrian Terrain + deck.gl GPU Climate Viewport */}
      <div className="relative flex-1 overflow-hidden">
        <AustriaMap3D side="left" />

        {/* Optional Synchronized Right-Pane 3D Comparison Canvas (desktop expert mode only — WebGL2 mobile guard) */}
        {effectiveCompareEnabled && (
          <div
            className="absolute inset-0 z-[1]"
            style={{ clipPath: `inset(0 0 0 ${splitPercent}%)` }}
          >
            <AustriaMap3D side="right" />
          </div>
        )}

        {effectiveCompareEnabled && <CompareControlOverlay />}

        {/* Top Floating Scientific HUD Bar */}
        <header className="pointer-events-none absolute inset-x-0 top-0 z-20 flex flex-wrap items-center justify-between gap-2 p-2.5 lg:flex-nowrap">
          <div className="pointer-events-auto flex shrink-0 items-center gap-2 rounded-2xl border border-slate-700/80 bg-slate-900/90 px-2.5 py-1.5 shadow-xl backdrop-blur-md">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-sky-400 to-emerald-400 text-xs font-bold text-slate-950">
              AT
            </div>
            <div>
              <h1 className="text-sm font-semibold leading-tight tracking-tight text-white">
                {t.brandTitle}
              </h1>
              <p className="text-[11px] text-slate-400">{t.appSubtitle}</p>
            </div>

            {/* Easy-to-find Citizen/Expert Switch, DE/EN Language & Light/Dark Theme */}
            <div className="ml-1 flex items-center gap-1.5 border-l border-slate-700/80 pl-2.5">
              <div
                data-testid="ui-mode-switcher"
                role="group"
                aria-label="Citizen or Expert Mode"
                className="flex overflow-hidden rounded-lg border border-slate-700 bg-slate-950/80 p-0.5 text-[10px] font-semibold"
              >
                <button
                  type="button"
                  onClick={() => setUiMode("citizen")}
                  aria-pressed={isCitizenMode}
                  className={`rounded px-2 py-0.5 transition ${
                    isCitizenMode
                      ? "bg-emerald-400 text-slate-950"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  {language === "de" ? "Bürger" : "Citizen"}
                </button>
                <button
                  type="button"
                  onClick={() => setUiMode("expert")}
                  aria-pressed={!isCitizenMode}
                  className={`rounded px-2 py-0.5 transition ${
                    !isCitizenMode
                      ? "bg-sky-400 text-slate-950"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  {language === "de" ? "Experte" : "Expert"}
                </button>
              </div>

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

          <div className="pointer-events-auto flex min-w-0 flex-1 justify-center px-1">
            <PlaceSearchBar />
          </div>

          <div className="pointer-events-auto flex shrink-0 items-center gap-1.5 rounded-2xl border border-slate-700/80 bg-slate-900/90 px-2.5 py-1.5 shadow-xl backdrop-blur-md">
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

            {!isCitizenMode && !isMobile && (
              <button
                type="button"
                data-testid="compare-toggle"
                onClick={toggleCompare}
                aria-pressed={effectiveCompareEnabled}
                title={t.compare}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                  effectiveCompareEnabled
                    ? "border-amber-400/60 bg-amber-500/20 text-amber-200 shadow-sm"
                    : "border-slate-700 bg-slate-800/90 text-slate-200 hover:border-slate-500 hover:text-white"
                }`}
              >
                <Columns2 className="h-3.5 w-3.5" />
                {t.compare}
              </button>
            )}

            {!isCitizenMode && (
              <button
                type="button"
                data-testid="sector-lab-toggle"
                onClick={() => setAdaptationLabOpen(true)}
                title={t.sectorLabTitle}
                className="hidden items-center gap-1.5 rounded-lg border border-violet-500/40 bg-violet-500/15 px-2.5 py-1 text-[11px] font-medium text-violet-200 transition hover:bg-violet-500/25 sm:inline-flex"
              >
                <FlaskConical className="h-3.5 w-3.5" />
                {t.sectorLab}
              </button>
            )}

            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="rounded-lg border border-sky-500/40 bg-sky-500/15 px-3 py-1 text-[11px] font-medium text-sky-300 transition hover:bg-sky-500/25"
            >
              {t.dataSources} ({sources.length})
            </button>
          </div>
        </header>

        {/* Left Panel: Guided Citizen Entry Mode OR Full 13-Layer Expert GIS Drawer */}
        <div className="pointer-events-none absolute left-3 top-20 z-30">
          {isCitizenMode ? (
            <CitizenModePanel isMobile={isMobile} />
          ) : (
            <MapControlsPanel
              isMobile={isMobile}
              onRefreshLive={() => void handleRefreshCachedData()}
            />
          )}
        </div>

        {/* Top-Right Inspector Drawer OR Floating Color Ramp Legends (zero overlap) */}
        <div
          className={`pointer-events-none absolute right-3 z-10 flex flex-col items-end gap-2 ${
            isMobile ? "bottom-14 left-3 right-3 items-stretch" : "top-20"
          }`}
        >
          {error && (
            <div
              role="status"
              className="pointer-events-auto max-w-xs rounded-xl border border-amber-500/40 bg-slate-900/95 px-3.5 py-2 text-[11px] text-amber-200 shadow-lg backdrop-blur"
            >
              Backend API notice ({error}). Start FastAPI to stream live Austrian climate layers.
            </div>
          )}
          {!isCitizenMode && inspectTarget ? (
            <InspectorPanel />
          ) : !isMobile ? (
            <>
              <ClimateLegend />
              <div className="rounded-full border border-slate-700/70 bg-slate-900/80 px-3 py-1 text-[10px] text-slate-400 backdrop-blur">
                {t.clickToInspectHint}
              </div>
            </>
          ) : null}
        </div>

        {/* Bottom Unified Time Slider & Scenario Picker (Expert Mode only; Citizen Mode uses 4 simple horizon buttons) */}
        {!isCitizenMode && (
          <div
            className={`pointer-events-none absolute bottom-3 left-2 right-12 z-20 flex justify-center lg:left-[21.5rem] ${
              inspectTarget ? "xl:right-[24.5rem]" : "lg:right-14"
            }`}
          >
            <TimeSliderBar onOpenMethodology={() => setMethodologyOpen(true)} />
          </div>
        )}
      </div>

      {/* Bottom Live Telemetry, Attribution & Austrian Legal Bar */}
      <TelemetryBar
        onOpenAttribution={() => setModalOpen(true)}
        onOpenLegal={() => setLegalOpen(true)}
      />

      <MapHoverTooltip />
      <MethodologyModal open={methodologyOpen} onClose={() => setMethodologyOpen(false)} />
      <AdaptationLabModal open={adaptationLabOpen} onClose={() => setAdaptationLabOpen(false)} />
      <SystemStatusModal
        open={statusModalOpen}
        onClose={() => setStatusModalOpen(false)}
        onRefreshCached={handleRefreshCachedData}
        refreshing={syncingLive}
      />
      <AttributionModal open={modalOpen} onClose={() => setModalOpen(false)} sources={sources} />
      <LegalModal open={legalOpen} onClose={() => setLegalOpen(false)} />
    </div>
  );
}
