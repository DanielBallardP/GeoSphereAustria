import { AlertTriangle, ExternalLink } from "lucide-react";
import { LAYER_CITIZEN_INFO, UI_STRINGS } from "../i18n/translations";
import { LAYER_ORDER, useLayerStore } from "../store/layerStore";
import { usePreferencesStore } from "../store/preferencesStore";
import { getTimeMode, useTimeStore } from "../store/timeStore";
import type { DataHonestyTier } from "../types/layers";

const TIER_BADGE_STYLE: Record<DataHonestyTier, string> = {
  live_observed: "border-emerald-500/35 bg-emerald-500/15 text-emerald-300",
  official_geodata: "border-sky-500/35 bg-sky-500/15 text-sky-300",
  simplified_model: "border-amber-500/35 bg-amber-500/15 text-amber-300",
};

const DELTA_TEMP_GRADIENT =
  "linear-gradient(90deg, #1e40af 0%, #38bdf8 22%, #e2e8f0 38%, #fbbf24 58%, #f97316 78%, #be123c 100%)";
const DELTA_PRECIP_GRADIENT =
  "linear-gradient(90deg, #9a3412 0%, #d97706 25%, #e2e8f0 50%, #14b8a6 75%, #2563eb 100%)";

export function ClimateLegend() {
  const layers = useLayerStore((s) => s.layers);
  const climateSurface = useLayerStore((s) => s.climateSurface);
  const riverGauges = useLayerStore((s) => s.riverGauges);
  const glaciers = useLayerStore((s) => s.glaciers);
  const horaFloodZones = useLayerStore((s) => s.horaFloodZones);
  const alpineHazards = useLayerStore((s) => s.alpineHazards);
  const forestVitality = useLayerStore((s) => s.forestVitality);
  const urbanHeat = useLayerStore((s) => s.urbanHeat);

  const liveYear = useTimeStore((s) => s.liveYear);
  const year = useTimeStore((s) => s.year);
  const deltaMode = useTimeStore((s) => s.deltaMode);
  const timeMode = getTimeMode(year, liveYear);

  const language = usePreferencesStore((s) => s.language);
  const t = UI_STRINGS[language];
  const layerGuide = LAYER_CITIZEN_INFO[language];

  const activeLayers = LAYER_ORDER.map((id) => layers[id]).filter((l) => l.visible);
  if (activeLayers.length === 0) return null;

  return (
    <section
      aria-label="Active climate layer legends"
      className="pointer-events-auto flex max-w-xs flex-col gap-2.5 rounded-2xl border border-slate-700/80 bg-slate-900/90 p-3 shadow-2xl backdrop-blur-md"
    >
      {activeLayers.map((layer) => {
        const isDeltaTemp = deltaMode && layer.id === "temperature";
        const isDeltaPrecip = deltaMode && layer.id === "precipitation";

        const title = isDeltaTemp
          ? language === "de"
            ? "Temp. Δ vs. 1991–2020"
            : "Temp Δ vs 1991–2020"
          : isDeltaPrecip
            ? language === "de"
              ? "Niederschlag Δ vs. 1991–2020"
              : "Precip Δ vs 1991–2020"
            : layerGuide[layer.id].shortTitle;

        const gradient = isDeltaTemp
          ? DELTA_TEMP_GRADIENT
          : isDeltaPrecip
            ? DELTA_PRECIP_GRADIENT
            : layer.legendGradient;

        const ticks = isDeltaTemp
          ? ["-3 °C", "0 °C", "+2 °C", "+4 °C", "+6 °C"]
          : isDeltaPrecip
            ? ["-40%", "-15%", "0%", "+15%", "+40%"]
            : layer.legendTicks;

        const effectiveTier: DataHonestyTier =
          timeMode === "projection" && layer.dataTier === "live_observed"
            ? "simplified_model"
            : layer.dataTier;
        const disclaimer = layerGuide[layer.id].hazardDisclaimer;

        return (
          <div key={layer.id} className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-slate-100">{title}</span>
              <span
                className={`rounded-full border px-2 py-0.5 text-[9px] font-medium ${TIER_BADGE_STYLE[effectiveTier]}`}
              >
                {t.dataTierLabels[effectiveTier].short}
              </span>
            </div>
            <div
              className="h-2 w-56 rounded-full border border-slate-700/80"
              style={{ background: gradient }}
            />
            <div className="flex justify-between font-mono text-[9px] text-slate-400">
              {ticks.map((tick) => (
                <span key={tick}>{tick}</span>
              ))}
            </div>

            {layer.id === "snow_snowline" && climateSurface && (
              <div className="text-[10px] text-cyan-300">
                {timeMode === "live" ? "Live" : `${year}`} 0 °C Iso-Contour: ~
                {climateSurface.snowline_0c_elevation_m} m ü. A.
              </div>
            )}

            {layer.id === "river_gauges" && riverGauges && (
              <div className="text-[10px] text-emerald-300">
                {riverGauges.total} {riverGauges.total > 20 ? "live" : "flagship"} river gauges
                {riverGauges.warning_count > 0
                  ? ` · ${riverGauges.warning_count} HQ1+ alert${riverGauges.warning_count > 1 ? "s" : ""}`
                  : riverGauges.by_tier.low_water
                    ? ` · ${riverGauges.by_tier.low_water} low-water`
                    : ""}
              </div>
            )}

            {layer.id === "glaciers_gi5" && glaciers && (
              <div className="text-[10px] text-sky-300">
                {glaciers.epoch_year}: {glaciers.total_area_km2.toFixed(1)} km²
                {glaciers.vanished_count > 0
                  ? ` · ${glaciers.vanished_count}/${glaciers.total_glaciers} ice-free`
                  : ` across ${glaciers.total_glaciers} glaciers`}
              </div>
            )}

            {layer.id === "hora_flood" && horaFloodZones?.features[0] && (
              <div className="text-[10px] text-violet-300">
                Heavy precip shift:{" "}
                {horaFloodZones.features[0].properties.heavy_precip_shift_pct >= 0 ? "+" : ""}
                {horaFloodZones.features[0].properties.heavy_precip_shift_pct.toFixed(1)}% · HQ100 →
                HQ{horaFloodZones.features[0].properties.projected_return_period_yr}
              </div>
            )}

            {layer.id === "alpine_hazards" && alpineHazards?.features[0] && (
              <div className="text-[10px] text-amber-300">
                Mode:{" "}
                {alpineHazards.features[0].properties.primary_mode === "permafrost_rockfall"
                  ? "Summer Permafrost & Rockfall"
                  : "Winter EAWS Avalanche Danger"}
              </div>
            )}

            {layer.id === "forest_vitality" && forestVitality && (
              <div className="text-[10px] text-amber-300">
                2-Gen Bark-Beetle Ceiling: ≤ {forestVitality.two_gen_ceiling_m} m ·{" "}
                {forestVitality.critical_zones_count}/{forestVitality.total} critical zones
              </div>
            )}

            {layer.id === "urban_heat" && urbanHeat && (
              <div className="text-[10px] text-rose-300">
                Peak: {urbanHeat.max_tropical_nights_yr.toFixed(0)} tropical nights/yr ·{" "}
                {urbanHeat.extreme_cities_count}/{urbanHeat.total} extreme cities
              </div>
            )}

            {disclaimer && (
              <div
                data-testid={`hazard-disclaimer-${layer.id}`}
                className="mt-1 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2 py-1.5 text-[9px] leading-snug text-amber-200"
              >
                <div className="flex items-start gap-1">
                  <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0 text-amber-400" />
                  <div>
                    <p>{disclaimer.text}</p>
                    <a
                      href={disclaimer.officialUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-0.5 inline-flex items-center gap-1 font-semibold text-sky-300 hover:underline"
                    >
                      {disclaimer.officialLabel}
                      <ExternalLink className="h-2.5 w-2.5" />
                    </a>
                  </div>
                </div>
              </div>
            )}
          </div>
        );
      })}
    </section>
  );
}
