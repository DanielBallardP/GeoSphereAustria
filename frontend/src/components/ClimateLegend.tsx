import { LAYER_ORDER, useLayerStore } from "../store/layerStore";

const PROVENANCE_STYLE: Record<string, string> = {
  Observed: "border-emerald-500/30 bg-emerald-500/15 text-emerald-300",
  Reanalysis: "border-sky-500/30 bg-sky-500/15 text-sky-300",
  Derived: "border-amber-500/30 bg-amber-500/15 text-amber-300",
};

export function ClimateLegend() {
  const layers = useLayerStore((s) => s.layers);
  const climateSurface = useLayerStore((s) => s.climateSurface);
  const glaciers = useLayerStore((s) => s.glaciers);

  const activeLayers = LAYER_ORDER.map((id) => layers[id]).filter((l) => l.visible);
  if (activeLayers.length === 0) return null;

  return (
    <section
      aria-label="Active climate layer legends"
      className="pointer-events-auto flex max-w-xs flex-col gap-2.5 rounded-2xl border border-slate-700/80 bg-slate-900/90 p-3 shadow-2xl backdrop-blur-md"
    >
      {activeLayers.map((layer) => (
        <div key={layer.id} className="space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-slate-100">{layer.shortTitle}</span>
            <span
              className={`rounded-full border px-2 py-0.5 text-[9px] font-medium ${PROVENANCE_STYLE[layer.provenanceLabel]}`}
            >
              {layer.provenanceLabel}
            </span>
          </div>
          <div
            className="h-2 w-56 rounded-full border border-slate-700/80"
            style={{ background: layer.legendGradient }}
          />
          <div className="flex justify-between font-mono text-[9px] text-slate-400">
            {layer.legendTicks.map((tick) => (
              <span key={tick}>{tick}</span>
            ))}
          </div>

          {layer.id === "snow_snowline" && climateSurface && (
            <div className="text-[10px] text-cyan-300">
              Live 0 °C Snowline: ~{climateSurface.snowline_0c_elevation_m} m ü. A.
            </div>
          )}

          {layer.id === "glaciers_gi5" && glaciers && (
            <div className="text-[10px] text-sky-300">
              Epoch {glaciers.epoch_year}: {glaciers.total_area_km2.toFixed(1)} km² across{" "}
              {glaciers.total_glaciers} major glaciers
            </div>
          )}
        </div>
      ))}
    </section>
  );
}
