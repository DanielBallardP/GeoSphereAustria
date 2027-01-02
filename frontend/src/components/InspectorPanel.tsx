import {
  Check,
  Download,
  Droplets,
  Link2,
  MapPin,
  Mountain,
  Thermometer,
  X,
} from "lucide-react";
import { useState } from "react";
import { UI_STRINGS } from "../i18n/translations";
import { useInspectStore } from "../store/inspectStore";
import { useMapStore } from "../store/mapStore";
import { usePreferencesStore } from "../store/preferencesStore";
import { useTimeStore } from "../store/timeStore";
import type { TrajectoryMetricId } from "../types/inspect";
import {
  buildInspectCsv,
  serializeStateToQuery,
  triggerFileDownload,
} from "../utils/urlSync";
import { ClimateTrajectoryChart } from "./ClimateTrajectoryChart";

const METRIC_TABS: Array<{ id: TrajectoryMetricId; label: string }> = [
  { id: "temperature_c", label: "Temp" },
  { id: "spei_3m", label: "SPEI" },
  { id: "precip_anomaly_pct", label: "Precip %" },
];

const KPI_LABELS_DE: Record<string, string> = {
  mean_temp: "Mitteltemperatur",
  hot_days: "Hitzetage (≥ 30 °C)",
  frost_days: "Frosttage (< 0 °C)",
  snow_days: "Schneedeckentage",
  aridity_spei: "Trockenheit (SPEI-3)",
  precip_anomaly: "Niederschlag Δ",
};

const KPI_INTERPRETATIONS_DE: Record<string, string> = {
  "Strong warming shift": "Starke Erwärmung",
  "Moderate warming": "Spürbare Erwärmung",
  "Near/below 1991–2020 norm": "Nahe/unter 1991–2020-Norm",
  "Heat-stress escalation": "Deutlich mehr Hitzestress",
  "Alpine elevation buffer": "Alpiner Höhenpuffer",
  "Rising summer peaks": "Steigende Sommerspitzen",
  "Shorter winter freeze window": "Kürzere Frostperiode",
  "Alpine freeze regime": "Alpines Frostklima",
  "Severe drought risk": "Hohes Dürrerisiko",
  "Moderate drying": "Zunehmende Trockenheit",
  "Balanced moisture": "Ausgeglichene Feuchte",
  "Wetter regime": "Feuchterer Trend",
  "Drier regime": "Trockenerer Trend",
  "Near baseline": "Nahe Referenzwert",
};

function localizeKpiInterpretation(text: string, language: "en" | "de"): string {
  if (language !== "de") return text;
  if (KPI_INTERPRETATIONS_DE[text]) return KPI_INTERPRETATIONS_DE[text];
  if (text.startsWith("Snowline ")) {
    return text.replace(/^Snowline /, "Schneegrenze ");
  }
  return text;
}

function localizeAquiferType(type: string, language: "en" | "de"): string {
  const key = type.toLowerCase();
  if (language === "de") {
    if (key === "porous") return "Porengrundwasser";
    if (key === "karst_fractured" || key === "karst") return "Karst-/Kluftgrundwasser";
  } else {
    if (key === "porous") return "Porous";
    if (key === "karst_fractured" || key === "karst") return "Karst / Fractured";
  }
  return type.replace("_", " ");
}

function localizeAquiferStatus(status: string, language: "en" | "de"): string {
  const key = status.toLowerCase();
  const labels: Record<"en" | "de", Record<string, string>> = {
    en: {
      very_low: "Very Low",
      low: "Low",
      normal: "Normal",
      high: "High",
      very_high: "Very High",
      unknown: "No live station data yet",
    },
    de: {
      very_low: "Sehr niedrig",
      low: "Niedrig",
      normal: "Normal",
      high: "Hoch",
      very_high: "Sehr hoch",
      unknown: "Keine Live-Station im Gebiet",
    },
  };
  return labels[language][key] ?? status.replace("_", " ");
}

export function InspectorPanel() {
  const [copiedLink, setCopiedLink] = useState(false);
  const language = usePreferencesStore((s) => s.language);
  const t = UI_STRINGS[language];

  const target = useInspectStore((s) => s.target);
  const data = useInspectStore((s) => s.data);
  const loading = useInspectStore((s) => s.loading);
  const error = useInspectStore((s) => s.error);
  const activeMetric = useInspectStore((s) => s.activeMetric);
  const setActiveMetric = useInspectStore((s) => s.setActiveMetric);
  const closeInspector = useInspectStore((s) => s.closeInspector);

  const year = useTimeStore((s) => s.year);
  const scenario = useTimeStore((s) => s.scenario);
  const season = useTimeStore((s) => s.season);
  const quantile = useTimeStore((s) => s.quantile);
  const deltaMode = useTimeStore((s) => s.deltaMode);
  const basemapId = useMapStore((s) => s.basemapId);

  if (!target) return null;

  function handleCopyPermalink() {
    const query = serializeStateToQuery({
      year,
      scenario,
      season,
      quantile,
      deltaMode,
      basemapId,
      inspectTarget: target,
    });
    const shareUrl = `${window.location.origin}/share${query}`;
    window.history.replaceState(null, "", query);
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(shareUrl);
    }
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 1800);
  }

  function handleExportCsv() {
    if (!data) return;
    const slug = data.location_label.toLowerCase().replace(/[^a-z0-9]+/g, "_");
    triggerFileDownload(
      buildInspectCsv(data),
      `klimaatlas3d_${slug}_${data.scenario}.csv`,
      "text/csv;charset=utf-8"
    );
  }

  function handleExportJson() {
    if (!data) return;
    const slug = data.location_label.toLowerCase().replace(/[^a-z0-9]+/g, "_");
    triggerFileDownload(
      JSON.stringify(data, null, 2),
      `klimaatlas3d_${slug}_${data.scenario}.json`,
      "application/json;charset=utf-8"
    );
  }

  return (
    <aside
      aria-label="Regional Climate Drill-Down Inspector"
      data-testid="inspector-panel"
      className="pointer-events-auto flex max-h-[52vh] w-[calc(100vw-1.5rem)] flex-col overflow-hidden rounded-2xl border border-slate-700/85 bg-slate-900/94 shadow-2xl backdrop-blur-md sm:max-h-[calc(100vh-16.5rem)] sm:w-[23rem]"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2 border-b border-slate-800 px-4 py-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <MapPin className="h-4 w-4 shrink-0 text-sky-400" />
            <h2 className="truncate text-sm font-semibold text-white">
              {data?.location_label ??
                (language === "de" ? "Standort wird analysiert …" : "Inspecting location...")}
            </h2>
          </div>
          <p className="mt-0.5 font-mono text-[10px] text-slate-400">
            {data ? `${data.bundesland} · ` : ""}
            {target.latitude.toFixed(4)}°N, {target.longitude.toFixed(4)}°E ·{" "}
            {data
              ? `${Math.round(data.elevation_m)} m ü. A.`
              : target.elevationM !== null
                ? `${Math.round(target.elevationM)} m ü. A.`
                : "—"}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={handleCopyPermalink}
            title="Copy shareable permalink URL"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 px-2 py-1 text-[10px] text-slate-200 hover:border-sky-400/60 hover:text-sky-300"
          >
            {copiedLink ? (
              <>
                <Check className="h-3 w-3 text-emerald-400" />
                {t.inspectorCopied}
              </>
            ) : (
              <>
                <Link2 className="h-3 w-3" />
                {t.inspectorShare}
              </>
            )}
          </button>
          <button
            type="button"
            onClick={closeInspector}
            aria-label="Close location inspector"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 space-y-4 overflow-y-auto px-4 py-3">
        {loading && !data && (
          <p className="py-6 text-center text-xs text-slate-400">
            {language === "de"
              ? "Berechne lokale Klimadaten 1961–2100 für Österreich …"
              : "Computing localized 1961–2100 Austrian climate diagnostics..."}
          </p>
        )}

        {error && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 p-3 text-xs text-rose-200">
            {language === "de" ? "Analysefehler" : "Inspection error"}: {error}
          </div>
        )}

        {data && (
          <>
            {/* Multi-Scenario 1961–2100 Fan Chart */}
            <section className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-slate-200">
                  {t.inspectorTrajectory}
                </span>
                <div className="flex gap-1" role="tablist" aria-label="Chart metric selector">
                  {METRIC_TABS.map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={activeMetric === tab.id}
                      onClick={() => setActiveMetric(tab.id)}
                      className={`whitespace-nowrap rounded px-2 py-0.5 text-[10px] font-medium transition ${
                        activeMetric === tab.id
                          ? "bg-sky-400 text-slate-950"
                          : "bg-slate-800 text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      {tab.id === "temperature_c"
                        ? t.inspectorMetricTemp
                        : tab.id === "precip_anomaly_pct"
                          ? t.inspectorMetricPrecip
                          : tab.label}
                    </button>
                  ))}
                </div>
              </div>

              <ClimateTrajectoryChart
                points={data.trajectories[activeMetric]}
                metric={activeMetric}
                activeYear={year}
                activeScenario={scenario}
              />
            </section>

            {/* KPI Delta Cards (1991–2020 Baseline vs. Selected Year/Scenario) */}
            <section>
              <div className="mb-2 flex items-center justify-between text-[10px] uppercase tracking-wider text-slate-400">
                <span>{t.inspectorLocalShift(data.year)}</span>
                <span className="font-mono text-sky-300">
                  {t.inspectorSnowline} ~{data.snowline_0c_elevation_m} m
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {data.kpis.map((kpi) => {
                  const sign = kpi.delta > 0 ? "+" : "";
                  const kpiTitle =
                    language === "de" ? (KPI_LABELS_DE[kpi.id] ?? kpi.label) : kpi.label;
                  const kpiUnit =
                    language === "de" && kpi.unit === "days/yr" ? "Tage/J" : kpi.unit;
                  return (
                    <div
                      key={kpi.id}
                      className="rounded-xl border border-slate-800 bg-slate-950/60 p-2.5"
                    >
                      <div className="text-[10px] text-slate-400">{kpiTitle}</div>
                      <div className="mt-1 flex items-baseline justify-between gap-1">
                        <span className="font-mono text-sm font-bold text-white">
                          {kpi.selected_value}
                          <span className="ml-0.5 text-[10px] font-normal text-slate-400">
                            {kpiUnit}
                          </span>
                        </span>
                        <span className="font-mono text-[10px] font-semibold text-amber-300">
                          {sign}
                          {kpi.delta}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[9px] text-slate-400">
                        {language === "de" ? "Basis" : "Base"}: {kpi.baseline_1991_2020} ·{" "}
                        {localizeKpiInterpretation(kpi.interpretation, language)}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Climate Analog City Storytelling Card */}
            {data.climate_analog && (
              <section
                data-testid="inspector-climate-analog"
                className="rounded-xl border border-sky-500/35 bg-sky-500/10 p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-sky-300">
                    {language === "de" ? "Klimazwilling-Stadt" : "Climate Analog City"}
                  </span>
                  <span className="rounded-full border border-sky-500/40 bg-sky-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-sky-200">
                    ≈ {data.climate_analog.city_name} ({data.climate_analog.similarity_score_pct}%)
                  </span>
                </div>
                <p className="mt-1 text-[11px] leading-snug text-slate-200">
                  {language === "de"
                    ? data.climate_analog.summary_de
                    : data.climate_analog.summary_en}
                </p>
              </section>
            )}

            {/* Enclosing WISA Groundwater Body */}
            {data.enclosing_aquifer && (
              <section
                data-testid="inspector-aquifer-card"
                className="rounded-xl border border-emerald-500/30 bg-emerald-950/20 p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-emerald-200">
                    <Droplets className="h-3.5 w-3.5 text-emerald-400" />
                    {data.enclosing_aquifer.name}
                  </span>
                  <span className="rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 text-[9px] font-semibold text-emerald-300">
                    {localizeAquiferType(data.enclosing_aquifer.aquifer_type, language)}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-slate-300">
                  {language === "de" ? "Stand" : "Status"}:{" "}
                  <strong className="text-white">
                    {localizeAquiferStatus(data.enclosing_aquifer.status_class, language)}
                  </strong>
                  {data.enclosing_aquifer.mean_anomaly_cm !== null
                    ? ` (${data.enclosing_aquifer.mean_anomaly_cm >= 0 ? "+" : ""}${data.enclosing_aquifer.mean_anomaly_cm} cm)`
                    : ""}
                  {data.enclosing_aquifer.model_r2 !== null
                    ? ` · ${language === "de" ? "Modell" : "Model"} R²=${data.enclosing_aquifer.model_r2}`
                    : ""}
                </p>
                {!data.enclosing_aquifer.interpolation_allowed && (
                  <p className="mt-1 text-[10px] text-amber-300">
                    {language === "de"
                      ? "Alpines Karst-/Kluftmassiv: flächige 2D-Grundwasser-Interpolation deaktiviert."
                      : "Karst/fractured Alpine massif: 2D groundwater table interpolation disabled."}
                  </p>
                )}
              </section>
            )}

            {/* Nearest Live Austrian Stations */}
            {(data.nearest_weather_station || data.nearest_hydro_station) && (
              <section className="space-y-2">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">
                  {t.inspectorNearestStations}
                </div>
                {data.nearest_weather_station && (
                  <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2 text-[11px]">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 font-medium text-slate-100">
                        <Thermometer className="h-3.5 w-3.5 text-sky-400" />
                        <span className="truncate">{data.nearest_weather_station.name}</span>
                      </div>
                      <div className="text-[10px] text-slate-400">
                        GeoSphere TAWES · {data.nearest_weather_station.distance_km} km
                        {typeof data.nearest_weather_station.daily_anomaly_c === "number" && (
                          <span
                            className={`ml-1.5 font-mono font-semibold ${
                              data.nearest_weather_station.daily_anomaly_c >= 0
                                ? "text-amber-300"
                                : "text-sky-300"
                            }`}
                          >
                            ({data.nearest_weather_station.daily_anomaly_c >= 0 ? "+" : ""}
                            {data.nearest_weather_station.daily_anomaly_c.toFixed(1)} °C{" "}
                            {language === "de" ? "vs. 1991–2020" : "vs norm"})
                          </span>
                        )}
                      </div>
                    </div>
                    <span className="shrink-0 font-mono text-xs font-semibold text-sky-300">
                      {data.nearest_weather_station.primary_value !== null
                        ? `${data.nearest_weather_station.primary_value} ${data.nearest_weather_station.primary_unit ?? ""}`
                        : "Online"}
                    </span>
                  </div>
                )}

                {data.nearest_hydro_station && (
                  <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2 text-[11px]">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 font-medium text-slate-100">
                        <Mountain className="h-3.5 w-3.5 text-emerald-400" />
                        <span className="truncate">{data.nearest_hydro_station.name}</span>
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {data.nearest_hydro_station.provider} ·{" "}
                        {data.nearest_hydro_station.distance_km}{" "}
                        {language === "de" ? "km entfernt" : "km away"}
                      </div>
                    </div>
                    <span className="shrink-0 font-mono text-xs font-semibold text-emerald-300">
                      {data.nearest_hydro_station.primary_value !== null
                        ? `${data.nearest_hydro_station.primary_value} ${data.nearest_hydro_station.primary_unit ?? ""}`
                        : "Online"}
                    </span>
                  </div>
                )}
              </section>
            )}

            {/* Export Row */}
            <div className="flex items-center justify-between gap-2 border-t border-slate-800 pt-3">
              <span className="text-[9px] text-slate-500">{t.inspectorExportLabel}</span>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-[10px] font-medium text-slate-200 hover:border-sky-400/60 hover:text-sky-300"
                >
                  <Download className="h-3 w-3" />
                  CSV
                </button>
                <button
                  type="button"
                  onClick={handleExportJson}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-[10px] font-medium text-slate-200 hover:border-sky-400/60 hover:text-sky-300"
                >
                  <Download className="h-3 w-3" />
                  JSON
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </aside>
  );
}
