import { useEffect, useState } from "react";
import { fetchHealth, fetchSources } from "./api/client";
import { AttributionModal } from "./components/AttributionModal";
import type { DataSource, HealthResponse } from "./types/api";

export default function App() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [sources, setSources] = useState<DataSource[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);

  useEffect(() => {
    const controller = new AbortController();

    async function loadInitialState() {
      try {
        const [healthData, sourceData] = await Promise.all([
          fetchHealth(controller.signal),
          fetchSources(controller.signal),
        ]);
        setHealth(healthData);
        setSources(sourceData.sources);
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
  }, []);

  return (
    <div className="flex min-h-screen flex-col bg-slate-950 text-slate-100">
      <header className="flex items-center justify-between border-b border-slate-800 bg-slate-900/80 px-6 py-4 backdrop-blur">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-sky-400 to-emerald-400 text-sm font-bold text-slate-950">
            AT
          </div>
          <div>
            <h1 className="text-base font-semibold tracking-tight text-white">
              GeoSphereAustria
            </h1>
            <p className="text-xs text-slate-400">
              3D Digital Climate Twin of Austria — Bootstrap Shell (PR #1)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span
            data-testid="health-badge"
            className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium ${
              health?.status === "ok"
                ? "border-emerald-500/30 bg-emerald-500/15 text-emerald-300"
                : error
                  ? "border-rose-500/30 bg-rose-500/15 text-rose-300"
                  : "border-slate-700 bg-slate-800 text-slate-300"
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                health?.status === "ok"
                  ? "bg-emerald-400"
                  : error
                    ? "bg-rose-400"
                    : "animate-pulse bg-slate-400"
              }`}
            />
            {loading
              ? "Checking API..."
              : health?.status === "ok"
                ? `API Online v${health.version}`
                : "API Offline"}
          </span>

          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="rounded-lg border border-sky-500/40 bg-sky-500/15 px-3.5 py-1.5 text-xs font-medium text-sky-300 transition hover:bg-sky-500/25"
          >
            Data Sources &amp; Attribution ({sources.length})
          </button>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 p-6">
        {error && (
          <div
            role="alert"
            className="rounded-xl border border-rose-500/40 bg-rose-950/40 px-4 py-3 text-sm text-rose-200"
          >
            Backend connection unavailable: {error}. Start the FastAPI server or run{" "}
            <code className="rounded bg-slate-900 px-1.5 py-0.5 text-xs">docker compose up</code>.
          </div>
        )}

        <section className="relative flex min-h-[360px] flex-col items-center justify-center overflow-hidden rounded-2xl border border-slate-800 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-slate-900 via-slate-950 to-slate-950 p-8 text-center">
          <span className="rounded-full border border-sky-500/30 bg-sky-500/10 px-3 py-1 text-xs font-medium text-sky-300">
            PR #2 Viewport Canvas — MapLibre GL JS v5 + deck.gl 3D Alps
          </span>
          <h2 className="mt-4 max-w-2xl text-2xl font-semibold tracking-tight text-white">
            Interactive 3D Topographic Climate Twin of Austria
          </h2>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-400">
            Foundation services, TimescaleDB/PostGIS stack, MinIO cloud-native geospatial storage,
            TiTiler raster engine, and the Austrian Open Government Data provenance registry are
            wired and ready for the 3D terrain &amp; live ingestion phases.
          </p>

          <div className="mt-8 grid w-full max-w-3xl grid-cols-1 gap-3 text-left sm:grid-cols-3">
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
              <p className="text-xs font-medium text-sky-400">Past (1961–Present)</p>
              <p className="mt-1 text-xs text-slate-400">
                SPARTACUS, WINFORE (SPEI), SNOWGRID-CL, HISTALP &amp; GI1–GI5 glaciers.
              </p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
              <p className="text-xs font-medium text-emerald-400">Live Digital Twin</p>
              <p className="mt-1 text-xs text-slate-400">
                TAWES 10-min stations, INCA 1 km hourly grids, eHYD &amp; hydro.ooe.gv.at.
              </p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
              <p className="text-xs font-medium text-amber-400">Future (+1.5 °C to +4.0 °C)</p>
              <p className="mt-1 text-xs text-slate-400">
                ÖKS15 / EURO-CORDEX calibrated with APCC AAR2 &amp; lapse-rate downscaling.
              </p>
            </div>
          </div>
        </section>

        <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {(health?.components ?? []).map((comp) => (
            <div
              key={comp.name}
              className="rounded-xl border border-slate-800 bg-slate-900/60 p-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                  {comp.name.replace("_", " ")}
                </h3>
                <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-emerald-300">
                  {comp.status}
                </span>
              </div>
              <p className="mt-2 text-xs text-slate-400">{comp.detail}</p>
            </div>
          ))}
        </section>
      </main>

      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 bg-slate-900/60 px-6 py-3 text-[11px] text-slate-400">
        <span>
          Open Government Data Austria (CC BY 4.0): GeoSphere Austria, eHYD/BMLUK, WISA, Land OÖ
          (hydro.ooe.gv.at), BEV, basemap.at, BFW, CCCA.
        </span>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="text-sky-400 hover:underline"
        >
          View full provenance registry
        </button>
      </footer>

      <AttributionModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        sources={sources}
      />
    </div>
  );
}
