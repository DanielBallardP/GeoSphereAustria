import { ArrowLeftRight, Sparkles, X } from "lucide-react";
import { useCallback, useRef } from "react";
import { UI_STRINGS } from "../i18n/translations";
import { COMPARE_PRESETS, useCompareStore } from "../store/compareStore";
import { usePreferencesStore } from "../store/preferencesStore";
import { getTimeMode, useTimeStore } from "../store/timeStore";
import type { ClimateScenarioId, SeasonId } from "../types/layers";

const SCENARIO_OPTIONS: Array<{ id: ClimateScenarioId; label: string }> = [
  { id: "gwl_1_5", label: "+1.5 °C" },
  { id: "gwl_2_0", label: "+2.0 °C" },
  { id: "gwl_3_0", label: "+3.0 °C" },
  { id: "gwl_4_0", label: "+4.0 °C" },
];

const SEASON_OPTIONS: Array<{ id: SeasonId; label: string }> = [
  { id: "annual", label: "Yr" },
  { id: "winter", label: "DJF" },
  { id: "spring", label: "MAM" },
  { id: "summer", label: "JJA" },
  { id: "autumn", label: "SON" },
];

const QUICK_YEARS = [1961, 1991, 2027, 2050, 2075, 2085, 2100];

function scenarioLabel(id: ClimateScenarioId): string {
  return SCENARIO_OPTIONS.find((s) => s.id === id)?.label ?? id;
}

export function CompareControlOverlay() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);

  const language = usePreferencesStore((s) => s.language);
  const t = UI_STRINGS[language];

  const enabled = useCompareStore((s) => s.enabled);
  const splitPercent = useCompareStore((s) => s.splitPercent);
  const rightYear = useCompareStore((s) => s.rightYear);
  const rightScenario = useCompareStore((s) => s.rightScenario);
  const rightSeason = useCompareStore((s) => s.rightSeason);
  const compareSummary = useCompareStore((s) => s.compareSummary);

  const setEnabled = useCompareStore((s) => s.setEnabled);
  const setSplitPercent = useCompareStore((s) => s.setSplitPercent);
  const setRightYear = useCompareStore((s) => s.setRightYear);
  const setRightScenario = useCompareStore((s) => s.setRightScenario);
  const setRightSeason = useCompareStore((s) => s.setRightSeason);

  const leftYear = useTimeStore((s) => s.year);
  const leftScenario = useTimeStore((s) => s.scenario);
  const leftSeason = useTimeStore((s) => s.season);

  const updatePercentFromClientX = useCallback(
    (clientX: number) => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect || rect.width <= 0) return;
      const pct = ((clientX - rect.left) / rect.width) * 100;
      setSplitPercent(pct);
    },
    [setSplitPercent]
  );

  if (!enabled) return null;

  const leftMode = getTimeMode(leftYear);
  const rightMode = getTimeMode(rightYear);

  const applyPreset = (presetId: string) => {
    const preset = COMPARE_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    useTimeStore.setState({
      year: preset.left.year,
      scenario: preset.left.scenario,
      season: preset.left.season,
      isPlaying: false,
    });
    setRightYear(preset.right.year);
    setRightScenario(preset.right.scenario);
    setRightSeason(preset.right.season);
  };

  const delta = compareSummary?.delta;

  return (
    <div
      ref={containerRef}
      data-testid="compare-curtain-overlay"
      className="pointer-events-none absolute inset-0 z-15 overflow-hidden"
    >
      {/* Draggable Vertical Curtain Line */}
      <div
        className="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 bg-gradient-to-b from-sky-400/90 via-white/95 to-amber-400/90 shadow-[0_0_14px_rgba(56,189,248,0.65)]"
        style={{ left: `${splitPercent}%` }}
      >
        {/* Center Interactive Drag Handle */}
        <div
          role="slider"
          tabIndex={0}
          aria-label="Split-screen climate comparison slider"
          aria-valuemin={10}
          aria-valuemax={90}
          aria-valuenow={Math.round(splitPercent)}
          onPointerDown={(e) => {
            draggingRef.current = true;
            e.currentTarget.setPointerCapture(e.pointerId);
            updatePercentFromClientX(e.clientX);
          }}
          onPointerMove={(e) => {
            if (!draggingRef.current) return;
            updatePercentFromClientX(e.clientX);
          }}
          onPointerUp={(e) => {
            draggingRef.current = false;
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft") setSplitPercent(splitPercent - 4);
            if (e.key === "ArrowRight") setSplitPercent(splitPercent + 4);
          }}
          className="pointer-events-auto absolute left-1/2 top-1/2 flex h-10 w-10 -translate-x-1/2 -translate-y-1/2 cursor-ew-resize items-center justify-center rounded-full border-2 border-white/90 bg-slate-900/95 text-sky-300 shadow-2xl transition hover:scale-105 hover:border-sky-300 focus:outline-none focus:ring-2 focus:ring-sky-400"
        >
          <ArrowLeftRight className="h-4 w-4" />
        </div>

        {/* Flanking Left / Right State Badges gliding alongside the center drag handle */}
        <div className="pointer-events-none absolute right-7 top-1/2 -translate-y-1/2 whitespace-nowrap rounded-lg border border-sky-400/60 bg-slate-950/90 px-2.5 py-1 text-[10px] font-semibold text-sky-200 shadow-lg backdrop-blur">
          {t.leftPanePrefix} · {leftYear}{" "}
          {leftMode === "projection" ? scenarioLabel(leftScenario) : leftMode.toUpperCase()} ·{" "}
          {t.seasons[leftSeason].short}
        </div>
        <div className="pointer-events-none absolute left-7 top-1/2 -translate-y-1/2 whitespace-nowrap rounded-lg border border-amber-400/60 bg-slate-950/90 px-2.5 py-1 text-[10px] font-semibold text-amber-200 shadow-lg backdrop-blur">
          {t.rightPanePrefix} · {rightYear}{" "}
          {rightMode === "projection" ? scenarioLabel(rightScenario) : rightMode.toUpperCase()} ·{" "}
          {t.seasons[rightSeason].short}
        </div>
      </div>

      {/* Top-Center Floating Comparison Control & Austria Delta Strip */}
      <div className="pointer-events-auto absolute left-1/2 top-[4.65rem] z-20 w-[34rem] max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-2xl border border-slate-700/90 bg-slate-900/92 px-3.5 py-2.5 shadow-2xl backdrop-blur-md">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-amber-300" />
            <span className="text-[11px] font-semibold tracking-wide text-slate-100">
              {t.rightPaneTitle}
            </span>
            <select
              aria-label="Comparison preset"
              defaultValue=""
              onChange={(e) => {
                if (e.target.value) applyPreset(e.target.value);
              }}
              className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-0.5 text-[10px] text-slate-200 focus:border-sky-400 focus:outline-none"
            >
              <option value="" disabled>
                {t.quickPresets}
              </option>
              {COMPARE_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <select
              aria-label="Right comparison year"
              value={rightYear}
              onChange={(e) => setRightYear(Number(e.target.value))}
              className="rounded-lg border border-amber-500/40 bg-slate-950 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-200 focus:border-amber-400 focus:outline-none"
            >
              {QUICK_YEARS.includes(rightYear) ? null : (
                <option value={rightYear}>{rightYear}</option>
              )}
              {QUICK_YEARS.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>

            <div className="flex overflow-hidden rounded-lg border border-slate-700 bg-slate-950">
              {SCENARIO_OPTIONS.map((sc) => (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => {
                    setRightScenario(sc.id);
                    if (rightYear <= 2027) setRightYear(2085);
                  }}
                  className={`px-1.5 py-0.5 text-[10px] font-medium transition ${
                    rightScenario === sc.id
                      ? "bg-amber-500/30 text-amber-200"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {sc.label}
                </button>
              ))}
            </div>

            <div className="flex overflow-hidden rounded-lg border border-slate-700 bg-slate-950">
              {SEASON_OPTIONS.map((sn) => (
                <button
                  key={sn.id}
                  type="button"
                  onClick={() => setRightSeason(sn.id)}
                  className={`px-1.5 py-0.5 text-[10px] font-medium transition ${
                    rightSeason === sn.id
                      ? "bg-sky-500/30 text-sky-200"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {t.seasons[sn.id].short}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setEnabled(false)}
              aria-label={t.exitCompare}
              className="rounded-lg border border-slate-700 p-1 text-slate-400 transition hover:bg-slate-800 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Live Austria Delta KPI Strip */}
        {delta && (
          <div
            data-testid="compare-delta-strip"
            className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-1.5 font-mono text-[10px]"
          >
            <span className="text-slate-400">
              ΔT{" "}
              <strong className={delta.temp_delta_c >= 0 ? "text-rose-300" : "text-sky-300"}>
                {delta.temp_delta_c >= 0 ? "+" : ""}
                {delta.temp_delta_c.toFixed(1)} °C
              </strong>
            </span>
            <span className="text-slate-400">
              Snowline{" "}
              <strong className={delta.snowline_shift_m >= 0 ? "text-amber-300" : "text-cyan-300"}>
                {delta.snowline_shift_m >= 0 ? "+" : ""}
                {delta.snowline_shift_m} m
              </strong>
            </span>
            <span className="text-slate-400">
              Glaciers{" "}
              <strong
                className={delta.glacier_area_change_pct <= 0 ? "text-rose-300" : "text-sky-300"}
              >
                {delta.glacier_area_change_pct >= 0 ? "+" : ""}
                {delta.glacier_area_change_pct.toFixed(0)}%
              </strong>
            </span>
            <span className="text-slate-400">
              HORA HQ100{" "}
              <strong className="text-violet-300">
                HQ{compareSummary.left.hora_hq100_projected_yr}→HQ
                {compareSummary.right.hora_hq100_projected_yr}
              </strong>
            </span>
            <span className="text-slate-400">
              SPEI{" "}
              <strong className={delta.spei_delta < 0 ? "text-amber-300" : "text-emerald-300"}>
                {delta.spei_delta >= 0 ? "+" : ""}
                {delta.spei_delta.toFixed(2)}
              </strong>
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
