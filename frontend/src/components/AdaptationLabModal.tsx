import {
  Download,
  FlaskConical,
  MapPin,
  Snowflake,
  Sprout,
  X,
  Zap,
} from "lucide-react";
import { useEffect, useState } from "react";
import { fetchSectorAdaptation } from "../api/client";
import { useInspectStore } from "../store/inspectStore";
import { useMapStore } from "../store/mapStore";
import { useTimeStore } from "../store/timeStore";
import type { SectorAdaptationResponse, SectorStatusTier } from "../types/adaptation";
import { triggerFileDownload } from "../utils/urlSync";

interface AdaptationLabModalProps {
  open: boolean;
  onClose: () => void;
}

type SectorTab = "hydropower" | "snowmaking" | "agriculture";

const TIER_BADGE: Record<SectorStatusTier, { label: string; className: string }> = {
  resilient: {
    label: "Resilient",
    className: "border-emerald-500/40 bg-emerald-500/15 text-emerald-300",
  },
  shifting: {
    label: "Shifting",
    className: "border-amber-500/40 bg-amber-500/15 text-amber-300",
  },
  vulnerable: {
    label: "Vulnerable",
    className: "border-rose-500/40 bg-rose-500/15 text-rose-300",
  },
};

export function AdaptationLabModal({ open, onClose }: AdaptationLabModalProps) {
  const [activeTab, setActiveTab] = useState<SectorTab>("hydropower");
  const [adaptationLevel, setAdaptationLevel] = useState(0);
  const [report, setReport] = useState<SectorAdaptationResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const year = useTimeStore((s) => s.year);
  const scenario = useTimeStore((s) => s.scenario);
  const quantile = useTimeStore((s) => s.quantile);
  const flyTo = useMapStore((s) => s.flyTo);
  const setInspectTarget = useInspectStore((s) => s.setTarget);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setLoading(true);
    const tid = window.setTimeout(() => {
      fetchSectorAdaptation(
        { year, scenario, quantile, adaptationLevelPct: adaptationLevel },
        controller.signal
      )
        .then((data) => {
          setReport(data);
          setError(null);
        })
        .catch((err) => {
          if (!controller.signal.aborted) {
            setError(err instanceof Error ? err.message : "Failed to load sector adaptation model");
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }, 60);

    return () => {
      window.clearTimeout(tid);
      controller.abort();
    };
  }, [open, year, scenario, quantile, adaptationLevel]);

  if (!open) return null;

  const focusSite = (lat: number, lon: number, elevM: number | null = null) => {
    flyTo({ longitude: lon, latitude: lat, zoom: 10.8, pitch: 58, bearing: -12 }, null);
    setInspectTarget({ latitude: lat, longitude: lon, elevationM: elevM });
    onClose();
  };

  const handleExportJson = () => {
    if (!report) return;
    triggerFileDownload(
      JSON.stringify(report, null, 2),
      `geosphere_austria_sector_lab_${report.year}_${report.scenario}_adapt${report.adaptation_level_pct}.json`,
      "application/json;charset=utf-8"
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Austrian Sector Adaptation Lab"
    >
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-violet-500/40 bg-violet-500/15 text-violet-300">
              <FlaskConical className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-white">
                Austria Climate Adaptation &amp; Sector Lab
              </h2>
              <p className="text-xs text-slate-400">
                Hydropower runoff shifts, Alpine snowmaking reliability &amp; agricultural
                irrigation deficits · {year} ({scenario.replace("gwl_", "+").replace("_", ".")} °C ·{" "}
                {quantile.toUpperCase()})
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {report && (
              <button
                type="button"
                onClick={handleExportJson}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 transition hover:bg-slate-700"
              >
                <Download className="h-3.5 w-3.5" />
                Export JSON
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="rounded-lg border border-slate-700 p-1.5 text-slate-300 transition hover:bg-slate-800 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Interactive What-If Adaptation Lever & Portfolio Summary */}
        <div className="border-b border-slate-800 bg-slate-950/60 px-6 py-3.5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex min-w-[16rem] flex-1 flex-col gap-1">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="adaptation-slider" className="font-medium text-slate-200">
                  “What-If” Adaptation Investment Lever
                </label>
                <span className="font-mono font-semibold text-violet-300">
                  {adaptationLevel}%{" "}
                  <span className="font-sans text-[10px] font-normal text-slate-400">
                    (
                    {adaptationLevel === 0
                      ? "Baseline / No New Policy"
                      : adaptationLevel >= 75
                        ? "High Pumped-Storage + Drip + Snow Tech"
                        : "Moderate Sector Adaptation"}
                    )
                  </span>
                </span>
              </div>
              <input
                id="adaptation-slider"
                type="range"
                min={0}
                max={100}
                step={10}
                value={adaptationLevel}
                onChange={(e) => setAdaptationLevel(Number(e.target.value))}
                className="w-full accent-violet-400"
              />
            </div>

            {report && (
              <div className="grid grid-cols-3 gap-2.5 text-center">
                <div className="rounded-xl border border-slate-800 bg-slate-900/90 px-3 py-1.5">
                  <div className="text-[9px] uppercase tracking-wider text-slate-400">
                    Hydropower Shift
                  </div>
                  <div className="font-mono text-sm font-bold text-sky-300">
                    {report.summary.hydro_annual_shift_pct >= 0 ? "+" : ""}
                    {report.summary.hydro_annual_shift_pct.toFixed(1)}%
                  </div>
                  <div className="text-[9px] text-slate-500">
                    {(report.summary.total_hydro_projected_gwh / 1000).toFixed(1)} TWh/yr
                  </div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-900/90 px-3 py-1.5">
                  <div className="text-[9px] uppercase tracking-wider text-slate-400">
                    Ski Snowmaking
                  </div>
                  <div className="font-mono text-sm font-bold text-cyan-300">
                    {report.summary.mean_snowmaking_reliability_pct}%
                  </div>
                  <div className="text-[9px] text-slate-500">
                    {report.summary.viable_ski_regions}/{report.summary.total_ski_regions} resilient
                  </div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-900/90 px-3 py-1.5">
                  <div className="text-[9px] uppercase tracking-wider text-slate-400">
                    Agri Deficit
                  </div>
                  <div className="font-mono text-sm font-bold text-amber-300">
                    {report.summary.mean_irrigation_deficit_mm} mm
                  </div>
                  <div className="text-[9px] text-slate-500">
                    {report.summary.severe_agri_regions} vulnerable basins
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Sector Tabs */}
          <div className="mt-3 flex gap-2">
            {(
              [
                { id: "hydropower", label: "Hydropower (8 Systems)", icon: Zap },
                { id: "snowmaking", label: "Alpine Snowmaking (8 Ski Areas)", icon: Snowflake },
                { id: "agriculture", label: "Agriculture & Irrigation (7 Basins)", icon: Sprout },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
                    active
                      ? "border-violet-400/70 bg-violet-500/20 text-white"
                      : "border-slate-800 bg-slate-900/70 text-slate-400 hover:text-slate-200"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Sector Data Table */}
        <div className="flex-1 overflow-y-auto px-6 py-4">
          {error && (
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
              {error}
            </div>
          )}

          {loading && !report ? (
            <div className="py-12 text-center text-xs text-slate-400">
              Computing Austrian sector adaptation portfolio...
            </div>
          ) : report ? (
            <div className="overflow-hidden rounded-xl border border-slate-800">
              {activeTab === "hydropower" && (
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-800 bg-slate-950/80 text-[10px] uppercase tracking-wider text-slate-400">
                    <tr>
                      <th className="px-3.5 py-2.5">Hydro System</th>
                      <th className="px-3 py-2.5 text-right">Glacier %</th>
                      <th className="px-3 py-2.5 text-right">Winter Δ</th>
                      <th className="px-3 py-2.5 text-right">Summer Δ</th>
                      <th className="px-3 py-2.5 text-right">Projected GWh</th>
                      <th className="px-3 py-2.5">Status</th>
                      <th className="px-3 py-2.5 text-right">3D Map</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80 bg-slate-900/40">
                    {report.hydropower.map((h) => {
                      const badge = TIER_BADGE[h.status_tier];
                      return (
                        <tr key={h.site_id} className="hover:bg-slate-800/40">
                          <td className="px-3.5 py-2.5">
                            <div className="font-medium text-slate-100">{h.name}</div>
                            <div className="text-[10px] text-slate-400">
                              {h.operator} · {h.bundesland} · {h.adaptation_note}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono text-slate-300">
                            {h.glacier_dependency_pct}%
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono text-sky-300">
                            {h.winter_shift_pct >= 0 ? "+" : ""}
                            {h.winter_shift_pct.toFixed(1)}%
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono text-amber-300">
                            {h.summer_shift_pct >= 0 ? "+" : ""}
                            {h.summer_shift_pct.toFixed(1)}%
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono font-semibold text-white">
                            {Math.round(h.projected_gwh_yr).toLocaleString()}
                          </td>
                          <td className="px-3 py-2.5">
                            <span
                              className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-medium ${badge.className}`}
                            >
                              {badge.label}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() => focusSite(h.latitude, h.longitude)}
                              className="inline-flex items-center gap-1 rounded-md border border-sky-500/40 bg-sky-500/15 px-2 py-1 text-[10px] text-sky-300 hover:bg-sky-500/25"
                            >
                              <MapPin className="h-3 w-3" />
                              Fly
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}

              {activeTab === "snowmaking" && (
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-800 bg-slate-950/80 text-[10px] uppercase tracking-wider text-slate-400">
                    <tr>
                      <th className="px-3.5 py-2.5">Ski Area &amp; Elevation</th>
                      <th className="px-3 py-2.5 text-right">Snow Days</th>
                      <th className="px-3 py-2.5 text-right">Nov–Dec ≤−2 °C hrs</th>
                      <th className="px-3 py-2.5 text-right">Reliability</th>
                      <th className="px-3 py-2.5">Status</th>
                      <th className="px-3 py-2.5 text-right">3D Map</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80 bg-slate-900/40">
                    {report.snowmaking.map((s) => {
                      const badge = TIER_BADGE[s.status_tier];
                      return (
                        <tr key={s.site_id} className="hover:bg-slate-800/40">
                          <td className="px-3.5 py-2.5">
                            <div className="font-medium text-slate-100">
                              {s.name}{" "}
                              <span className="font-mono text-[10px] text-slate-400">
                                ({s.base_elevation_m}–{s.summit_elevation_m} m)
                              </span>
                            </div>
                            <div className="text-[10px] text-slate-400">
                              {s.bundesland} · {s.adaptation_note}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono text-slate-200">
                            {s.projected_snow_days}d{" "}
                            <span className="text-[10px] text-slate-500">
                              (base {s.baseline_snow_days}d)
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono text-cyan-300">
                            {s.snowmaking_hours_nov_dec} h
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono font-semibold text-white">
                            {s.reliability_pct}%
                          </td>
                          <td className="px-3 py-2.5">
                            <span
                              className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-medium ${badge.className}`}
                            >
                              {badge.label}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                focusSite(
                                  s.latitude,
                                  s.longitude,
                                  Math.round((s.base_elevation_m + s.summit_elevation_m) * 0.5)
                                )
                              }
                              className="inline-flex items-center gap-1 rounded-md border border-sky-500/40 bg-sky-500/15 px-2 py-1 text-[10px] text-sky-300 hover:bg-sky-500/25"
                            >
                              <MapPin className="h-3 w-3" />
                              Fly
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}

              {activeTab === "agriculture" && (
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-800 bg-slate-950/80 text-[10px] uppercase tracking-wider text-slate-400">
                    <tr>
                      <th className="px-3.5 py-2.5">Agricultural Basin</th>
                      <th className="px-3 py-2.5 text-right">GDD (10 °C)</th>
                      <th className="px-3 py-2.5 text-right">Irrigation Deficit</th>
                      <th className="px-3 py-2.5 text-right">Hot Days</th>
                      <th className="px-3 py-2.5">Status</th>
                      <th className="px-3 py-2.5 text-right">3D Map</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80 bg-slate-900/40">
                    {report.agriculture.map((a) => {
                      const badge = TIER_BADGE[a.status_tier];
                      return (
                        <tr key={a.region_id} className="hover:bg-slate-800/40">
                          <td className="px-3.5 py-2.5">
                            <div className="font-medium text-slate-100">{a.name}</div>
                            <div className="text-[10px] text-slate-400">
                              {a.bundesland} · {a.dominant_crops} — {a.adaptation_note}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono text-emerald-300">
                            {a.projected_gdd_10c}
                            <span className="block text-[9px] text-slate-500">
                              base {a.baseline_gdd_10c}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono font-semibold text-amber-300">
                            {a.projected_irrigation_deficit_mm} mm
                            <span className="block text-[9px] text-slate-400">
                              {a.delta_irrigation_mm >= 0 ? "+" : ""}
                              {a.delta_irrigation_mm} mm
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono text-rose-300">
                            {a.heat_stress_days_yr.toFixed(0)}d
                          </td>
                          <td className="px-3 py-2.5">
                            <span
                              className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-medium ${badge.className}`}
                            >
                              {badge.label}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() => focusSite(a.latitude, a.longitude)}
                              className="inline-flex items-center gap-1 rounded-md border border-sky-500/40 bg-sky-500/15 px-2 py-1 text-[10px] text-sky-300 hover:bg-sky-500/25"
                            >
                              <MapPin className="h-3 w-3" />
                              Fly
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          ) : null}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-800 bg-slate-950/60 px-6 py-3 text-[11px] text-slate-400">
          <span>{report?.attribution ?? "Calibrated to APCC AAR2 & ÖKS15 (CC BY 4.0)"}</span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1 text-xs font-medium text-slate-200 hover:bg-slate-700"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
