import { useLayerStore } from "../store/layerStore";

export function MapHoverTooltip() {
  const tooltip = useLayerStore((s) => s.hoverTooltip);
  if (!tooltip) return null;

  return (
    <div
      role="tooltip"
      style={{
        left: `${Math.min(tooltip.x + 14, window.innerWidth - 260)}px`,
        top: `${Math.min(tooltip.y + 14, window.innerHeight - 170)}px`,
      }}
      className="pointer-events-none fixed z-40 w-60 rounded-xl border border-slate-700/90 bg-slate-950/95 p-3 shadow-2xl backdrop-blur"
    >
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-xs font-semibold text-white">{tooltip.title}</h3>
        {tooltip.badge && (
          <span className="shrink-0 rounded-full border border-sky-500/30 bg-sky-500/15 px-2 py-0.5 text-[9px] font-medium text-sky-300">
            {tooltip.badge}
          </span>
        )}
      </div>
      <p className="mt-0.5 text-[10px] text-slate-400">{tooltip.subtitle}</p>
      <dl className="mt-2 space-y-1 border-t border-slate-800 pt-2 text-[11px]">
        {tooltip.metrics.map((metric) => (
          <div key={metric.label} className="flex items-center justify-between gap-2">
            <dt className="text-slate-400">{metric.label}</dt>
            <dd className="font-mono font-medium text-slate-100">{metric.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
