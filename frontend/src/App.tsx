import { useEffect, useState } from "react";
import { fetchHealth, fetchMapConfig, fetchSources } from "./api/client";
import { AttributionModal } from "./components/AttributionModal";
import { AustriaMap3D } from "./components/AustriaMap3D";
import { MapControlsPanel } from "./components/MapControlsPanel";
import { PlaceSearchBar } from "./components/PlaceSearchBar";
import { TelemetryBar } from "./components/TelemetryBar";
import { useMapStore } from "./store/mapStore";
import type { DataSource, HealthResponse } from "./types/api";

export default function App() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [sources, setSources] = useState<DataSource[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);

  const setMapConfig = useMapStore((s) => s.setMapConfig);

  useEffect(() => {
    const controller = new AbortController();

    async function loadInitialState() {
      try {
        const [healthData, sourceData, mapConfigData] = await Promise.all([
          fetchHealth(controller.signal),
          fetchSources(controller.signal),
          fetchMapConfig(controller.signal),
        ]);
        setHealth(healthData);
        setSources(sourceData.sources);
        setMapConfig(mapConfigData);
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
  }, [setMapConfig]);

  return (
    <div className="relative flex h-screen w-screen flex-col overflow-hidden bg-slate-950 text-slate-100">
      {/* Full-bleed 3D Austrian Terrain Viewport */}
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
            <span
              data-testid="health-badge"
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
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
            </span>

            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="rounded-lg border border-sky-500/40 bg-sky-500/15 px-3 py-1 text-[11px] font-medium text-sky-300 transition hover:bg-sky-500/25"
            >
              Data Sources ({sources.length})
            </button>
          </div>
        </header>

        {/* Left Collapsible Terrain & Layer Control Drawer */}
        <div className="pointer-events-none absolute left-3 top-20 z-10">
          <MapControlsPanel />
        </div>

        {/* Non-blocking API offline notice */}
        {error && (
          <div
            role="status"
            className="pointer-events-auto absolute right-3 top-20 z-10 max-w-xs rounded-xl border border-amber-500/40 bg-slate-900/95 px-3.5 py-2 text-[11px] text-amber-200 shadow-lg backdrop-blur"
          >
            Backend API unreachable ({error}). Running 3D map with built-in Austrian defaults.
          </div>
        )}
      </div>

      {/* Bottom Live Telemetry & Attribution Bar */}
      <TelemetryBar onOpenAttribution={() => setModalOpen(true)} />

      <AttributionModal open={modalOpen} onClose={() => setModalOpen(false)} sources={sources} />
    </div>
  );
}
