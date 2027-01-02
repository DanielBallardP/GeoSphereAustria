import { BookOpen, Pause, Play, Radio } from "lucide-react";
import { useEffect } from "react";
import { UI_STRINGS } from "../i18n/translations";
import { useLayerStore } from "../store/layerStore";
import { usePreferencesStore } from "../store/preferencesStore";
import {
  getTimeMode,
  HISTORICAL_MIN_YEAR,
  PROJECTION_MAX_YEAR,
  useTimeStore,
} from "../store/timeStore";
import type { ClimateScenarioId, EnsembleQuantile, SeasonId } from "../types/layers";

const SCENARIO_BUTTONS: Array<{
  id: ClimateScenarioId;
  label: string;
  activeClass: string;
}> = [
  {
    id: "gwl_1_5",
    label: "+1.5 °C",
    activeClass: "border-emerald-400/70 bg-emerald-500/25 text-emerald-200",
  },
  {
    id: "gwl_2_0",
    label: "+2.0 °C",
    activeClass: "border-sky-400/70 bg-sky-500/25 text-sky-200",
  },
  {
    id: "gwl_3_0",
    label: "+3.0 °C",
    activeClass: "border-amber-400/70 bg-amber-500/25 text-amber-200",
  },
  {
    id: "gwl_4_0",
    label: "+4.0 °C",
    activeClass: "border-rose-400/70 bg-rose-500/25 text-rose-200",
  },
];

const SEASON_BUTTONS: Array<{ id: SeasonId; label: string; title: string }> = [
  { id: "annual", label: "Yr", title: "Annual Mean" },
  { id: "winter", label: "DJF", title: "Winter (Dec–Feb)" },
  { id: "spring", label: "MAM", title: "Spring (Mar–May)" },
  { id: "summer", label: "JJA", title: "Summer (Jun–Aug)" },
  { id: "autumn", label: "SON", title: "Autumn (Sep–Nov)" },
];

const QUANTILES: EnsembleQuantile[] = ["p10", "p50", "p90"];

interface TimeSliderBarProps {
  onOpenMethodology: () => void;
}

export function TimeSliderBar({ onOpenMethodology }: TimeSliderBarProps) {
  const liveYear = useTimeStore((s) => s.liveYear);
  const year = useTimeStore((s) => s.year);
  const scenario = useTimeStore((s) => s.scenario);
  const season = useTimeStore((s) => s.season);
  const quantile = useTimeStore((s) => s.quantile);
  const deltaMode = useTimeStore((s) => s.deltaMode);
  const isPlaying = useTimeStore((s) => s.isPlaying);
  const playSpeed = useTimeStore((s) => s.playSpeed);

  const setYear = useTimeStore((s) => s.setYear);
  const snapToLive = useTimeStore((s) => s.snapToLive);
  const setScenario = useTimeStore((s) => s.setScenario);
  const setSeason = useTimeStore((s) => s.setSeason);
  const setQuantile = useTimeStore((s) => s.setQuantile);
  const toggleDeltaMode = useTimeStore((s) => s.toggleDeltaMode);
  const togglePlay = useTimeStore((s) => s.togglePlay);
  const cyclePlaySpeed = useTimeStore((s) => s.cyclePlaySpeed);
  const stepYear = useTimeStore((s) => s.stepYear);

  const climateSurface = useLayerStore((s) => s.climateSurface);
  const language = usePreferencesStore((s) => s.language);
  const t = UI_STRINGS[language];

  // Playback timer
  useEffect(() => {
    if (!isPlaying) return;
    const timer = window.setInterval(() => {
      stepYear();
    }, 650);
    return () => window.clearInterval(timer);
  }, [isPlaying, stepYear]);

  const timeMode = getTimeMode(year, liveYear);
  const milestoneYears = [1961, 1990, liveYear, 2050, 2075, 2100];
  const livePercent =
    ((liveYear - HISTORICAL_MIN_YEAR) / (PROJECTION_MAX_YEAR - HISTORICAL_MIN_YEAR)) * 100;

  const modeBadge =
    timeMode === "live"
      ? {
          text: t.liveAustria,
          classes: "border-emerald-500/40 bg-emerald-500/15 text-emerald-300",
        }
      : timeMode === "historical"
        ? {
            text: t.historicalArchive,
            classes: "border-sky-500/40 bg-sky-500/15 text-sky-300",
          }
        : {
            text: t.climateProjection,
            classes: "border-amber-500/40 bg-amber-500/15 text-amber-300",
          };

  const austriaDelta = climateSurface?.austria_mean_anomaly_c;

  return (
    <section
      aria-label="Unified Climate Timeline and Scenario Controls"
      className="pointer-events-auto mx-auto w-full max-w-3xl rounded-2xl border border-slate-700/85 bg-slate-900/92 px-4 py-3 shadow-2xl backdrop-blur-md"
    >
      {/* Top Row: Year, Mode, Scenario Pathway, Season, Quantile, Delta Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={togglePlay}
            aria-label={isPlaying ? "Pause timeline playback" : "Play timeline animation"}
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-sky-500/40 bg-sky-500/15 text-sky-300 transition hover:bg-sky-500/25"
          >
            {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          </button>

          <button
            type="button"
            onClick={cyclePlaySpeed}
            title={language === "de" ? "Abspielgeschwindigkeit" : "Animation speed"}
            className="rounded-md border border-slate-700 bg-slate-800 px-1.5 py-1 font-mono text-[10px] text-slate-300 hover:border-slate-500"
          >
            {playSpeed}x
          </button>

          <button
            type="button"
            onClick={snapToLive}
            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-semibold transition ${
              timeMode === "live"
                ? "border-emerald-400 bg-emerald-500/25 text-emerald-200"
                : "border-slate-700 bg-slate-800/80 text-slate-300 hover:border-emerald-500/50 hover:text-emerald-300"
            }`}
          >
            <Radio className="h-3 w-3" />
            LIVE
          </button>

          <span
            data-testid="timeline-year-readout"
            className="ml-1 font-mono text-lg font-bold tracking-tight text-white"
          >
            {year}
          </span>

          <span
            className={`rounded-full border px-2 py-0.5 text-[9px] font-semibold tracking-wide ${modeBadge.classes}`}
          >
            {modeBadge.text}
          </span>

          {typeof austriaDelta === "number" && (
            <span
              data-testid="austria-delta-badge"
              className="hidden rounded-full border border-slate-700 bg-slate-950/80 px-2 py-0.5 font-mono text-[10px] text-slate-200 sm:inline"
              title="Austria mean temperature anomaly relative to 1991–2020"
            >
              AT ΔT {austriaDelta >= 0 ? "+" : ""}
              {austriaDelta.toFixed(1)} °C
            </span>
          )}
        </div>

        {/* Scenario / Season / Quantile / Delta controls */}
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex items-center gap-1" role="group" aria-label="Warming Scenarios">
            {SCENARIO_BUTTONS.map((sc) => {
              const selected = scenario === sc.id;
              return (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => setScenario(sc.id)}
                  aria-pressed={selected}
                  className={`rounded-md border px-2 py-0.5 font-mono text-[10px] font-semibold transition ${
                    selected
                      ? sc.activeClass
                      : "border-slate-700/80 bg-slate-950/60 text-slate-400 hover:border-slate-500 hover:text-slate-200"
                  }`}
                >
                  {sc.label}
                </button>
              );
            })}
          </div>

          <div
            className="flex items-center rounded-md border border-slate-700/80 bg-slate-950/70 p-0.5"
            role="group"
            aria-label="Season Filter"
          >
            {SEASON_BUTTONS.map((s) => (
              <button
                key={s.id}
                type="button"
                title={t.seasons[s.id].full}
                onClick={() => setSeason(s.id)}
                aria-pressed={season === s.id}
                className={`rounded px-1.5 py-0.5 text-[10px] font-medium transition ${
                  season === s.id
                    ? "bg-sky-400 text-slate-950"
                    : "text-slate-400 hover:text-slate-100"
                }`}
              >
                {t.seasons[s.id].short}
              </button>
            ))}
          </div>

          <div
            className="hidden items-center rounded-md border border-slate-700/80 bg-slate-950/70 p-0.5 md:flex"
            role="group"
            aria-label="Ensemble Uncertainty Quantile"
          >
            {QUANTILES.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => setQuantile(q)}
                aria-pressed={quantile === q}
                className={`rounded px-1.5 py-0.5 font-mono text-[9px] uppercase transition ${
                  quantile === q
                    ? "bg-amber-400 text-slate-950 font-semibold"
                    : "text-slate-400 hover:text-slate-100"
                }`}
              >
                {q}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={toggleDeltaMode}
            aria-pressed={deltaMode}
            title={
              language === "de"
                ? "Abweichung gegenüber dem Referenzzeitraum 1991–2020 anzeigen"
                : "Show anomaly delta relative to 1991–2020 baseline"
            }
            className={`rounded-md border px-2 py-0.5 text-[10px] font-medium transition ${
              deltaMode
                ? "border-fuchsia-400/70 bg-fuchsia-500/20 text-fuchsia-200"
                : "border-slate-700 bg-slate-950/70 text-slate-300 hover:border-slate-500"
            }`}
          >
            {t.deltaBaseline}
          </button>

          <button
            type="button"
            onClick={onOpenMethodology}
            aria-label="Scientific Methodology"
            title={t.methodologyTooltip}
            className="rounded-md border border-slate-700 bg-slate-800/80 p-1 text-slate-300 hover:border-sky-400/60 hover:text-sky-300"
          >
            <BookOpen className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Bottom Row: Unified 1961 -> LIVE -> 2100 Scrubber Track */}
      <div className="mt-2.5">
        <div className="relative flex items-center">
          {/* 3-Zone Visual Track Background */}
          <div className="pointer-events-none absolute inset-x-0 h-1.5 overflow-hidden rounded-full bg-slate-800">
            <div
              className="absolute inset-y-0 left-0 bg-gradient-to-r from-sky-700 to-sky-400/80"
              style={{ width: `${livePercent}%` }}
            />
            <div
              className="absolute inset-y-0 right-0 bg-gradient-to-r from-amber-500/80 via-orange-500/80 to-rose-600"
              style={{ left: `${livePercent}%` }}
            />
            <div
              className="absolute inset-y-0 w-1 -translate-x-1/2 bg-emerald-400"
              style={{ left: `${livePercent}%` }}
            />
          </div>

          <input
            type="range"
            aria-label="Climate timeline year"
            min={HISTORICAL_MIN_YEAR}
            max={PROJECTION_MAX_YEAR}
            step={1}
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            className="relative z-10 h-4 w-full cursor-pointer appearance-none bg-transparent accent-white"
          />
        </div>

        <div className="relative mt-1 h-4 font-mono text-[10px] text-slate-400">
          {milestoneYears.map((mYear, idx) => {
            const pct =
              ((mYear - HISTORICAL_MIN_YEAR) / (PROJECTION_MAX_YEAR - HISTORICAL_MIN_YEAR)) * 100;
            const isFirst = idx === 0;
            const isLast = idx === milestoneYears.length - 1;
            const alignClass = isFirst
              ? ""
              : isLast
                ? "-translate-x-full"
                : "-translate-x-1/2";
            return (
              <button
                key={mYear}
                type="button"
                data-testid={mYear === liveYear ? "timeline-tick-live" : `timeline-tick-${mYear}`}
                style={{ left: `${pct.toFixed(2)}%` }}
                onClick={() => (mYear === liveYear ? snapToLive() : setYear(mYear))}
                className={`absolute top-0 whitespace-nowrap transition hover:text-white ${alignClass} ${
                  mYear === liveYear
                    ? "font-semibold text-emerald-400"
                    : year === mYear
                      ? "font-semibold text-white"
                      : ""
                }`}
              >
                {mYear === liveYear ? `${mYear} LIVE` : mYear}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
