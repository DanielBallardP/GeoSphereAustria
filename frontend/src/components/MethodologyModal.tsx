import { useLayerStore } from "../store/layerStore";
import { usePreferencesStore } from "../store/preferencesStore";
import { useTimeStore } from "../store/timeStore";

interface MethodologyModalProps {
  open: boolean;
  onClose: () => void;
}

export function MethodologyModal({ open, onClose }: MethodologyModalProps) {
  const catalog = useTimeStore((s) => s.catalog);
  const cubeStatus = useLayerStore((s) => s.cubeStatus);
  const language = usePreferencesStore((s) => s.language);
  const isDe = language === "de";

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="methodology-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
    >
      <div className="flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl">
        <div className="flex items-start justify-between border-b border-slate-800 px-6 py-4">
          <div>
            <h2 id="methodology-modal-title" className="text-lg font-semibold text-white">
              {isDe
                ? "Wissenschaftliche Methodik & Modelltransparenz"
                : "Scientific Methodology & Climate Modeling Transparency"}
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              {isDe ? "Referenzperiode" : "Reference period"}:{" "}
              {catalog?.reference_period ?? "1991-2020"} ·{" "}
              {isDe ? "Österreich-Erwärmungsfaktor" : "Austrian warming amplification"}: ~
              {catalog?.austria_amplification_factor ?? 1.95}×{" "}
              {isDe ? "globales Mittel" : "global mean"}.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white"
          >
            {isDe ? "Schließen" : "Close"}
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-6 py-4">
          {cubeStatus && (
            <div
              data-testid="methodology-cube-status"
              className="rounded-xl border border-sky-500/35 bg-sky-500/10 p-3.5 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-white">
                  {isDe
                    ? "Aktive Daten- & Raster-Engine (ÖKS15 / ÖKS26-kompatibel)"
                    : "Active Gridded Engine (ÖKS15 / ÖKS26 Ready)"}
                </span>
                <span className="rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] text-emerald-300">
                  Schema {cubeStatus.schema_version}
                </span>
              </div>
              <div className="mt-2 grid grid-cols-1 gap-1.5 text-[11px] text-slate-300 sm:grid-cols-3">
                <div>
                  <span className="text-slate-400">DEM:</span>{" "}
                  <strong className="text-slate-100">
                    {cubeStatus.real_dem_active
                      ? isDe
                        ? "Echtes 1 km Österreich-DGM"
                        : "Real 1 km Austria DEM"
                      : "Parametric"}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-400">{isDe ? "Klimawürfel" : "Scenario Cube"}:</span>{" "}
                  <strong className="text-slate-100">
                    {cubeStatus.cube_active
                      ? `${cubeStatus.ensemble_generation} (${cubeStatus.engine})`
                      : isDe
                        ? "Kalibriertes Modell (ÖKS26-bereit)"
                        : "Calibrated Fallback (ÖKS26-ready)"}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-400">TiTiler COGs:</span>{" "}
                  <strong className="text-slate-100">
                    {cubeStatus.cog_streaming_active
                      ? isDe
                        ? "Aktiv (1 km GeoSphere)"
                        : "Active (1 km GeoSphere)"
                      : isDe
                        ? "Dynamische 1 km PNGs"
                        : "Dynamic 1 km PNGs"}
                  </strong>
                </div>
              </div>
            </div>
          )}

          {catalog?.scenarios && (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {catalog.scenarios.map((sc) => (
                <div
                  key={sc.id}
                  className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-white">{sc.name}</span>
                    <span
                      className="rounded-full px-2 py-0.5 font-mono text-[10px] font-bold text-slate-950"
                      style={{ backgroundColor: sc.color_hex }}
                    >
                      AT +{sc.austria_warming_2100_vs_preindustrial_c.toFixed(1)} °C
                    </span>
                  </div>
                  <p className="mt-1 text-[10px] text-sky-300">{sc.pathway_reference}</p>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
                    {sc.description}
                  </p>
                </div>
              ))}
            </div>
          )}

          <div className="space-y-3">
            {(catalog?.methodology ?? []).map((item) => (
              <article
                key={item.topic}
                className="rounded-xl border border-slate-800 bg-slate-950/60 p-4"
              >
                <h3 className="text-sm font-semibold text-slate-100">{item.topic}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-300">{item.summary}</p>
                <p className="mt-2 text-[11px] text-amber-300/90">
                  <strong className="font-semibold">
                    {isDe ? "Wissenschaftlicher Hinweis:" : "Scientific Caveat:"}
                  </strong>{" "}
                  {item.caveat}
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {item.sources.map((src) => (
                    <span
                      key={src}
                      className="rounded-full border border-slate-700 bg-slate-800 px-2 py-0.5 text-[10px] text-slate-300"
                    >
                      {src}
                    </span>
                  ))}
                </div>
              </article>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
