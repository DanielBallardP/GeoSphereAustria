import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Compass,
  Droplets,
  Flame,
  Link2,
  MapPin,
  Snowflake,
  Sparkles,
  Sun,
  Waves,
} from "lucide-react";
import { useState } from "react";
import { useInspectStore } from "../store/inspectStore";
import { useLayerStore } from "../store/layerStore";
import { useMapStore } from "../store/mapStore";
import { usePreferencesStore } from "../store/preferencesStore";
import { useTimeStore } from "../store/timeStore";
import type { ClimateLayerId, ClimateScenarioId, SeasonId } from "../types/layers";
import { serializeStateToQuery } from "../utils/urlSync";

interface CitizenStory {
  id: string;
  icon: "glacier" | "drought" | "heat" | "flood";
  titleDe: string;
  titleEn: string;
  subtitleDe: string;
  subtitleEn: string;
  lat: number;
  lon: number;
  zoom: number;
  pitch: number;
  bearing: number;
  year: number;
  scenario: ClimateScenarioId;
  season: SeasonId;
  layers: ClimateLayerId[];
}

const CITIZEN_STORIES: CitizenStory[] = [
  {
    id: "pasterze",
    icon: "glacier",
    titleDe: "Pasterze & Großglockner",
    titleEn: "Pasterze & Großglockner",
    subtitleDe: "Gletscherschmelze 1969 → 2075 (+3 °C)",
    subtitleEn: "Glacier retreat 1969 → 2075 (+3 °C)",
    lat: 47.078,
    lon: 12.715,
    zoom: 11.8,
    pitch: 64,
    bearing: -32,
    year: 2075,
    scenario: "gwl_3_0",
    season: "summer",
    layers: ["glaciers_gi5", "snow_snowline"],
  },
  {
    id: "marchfeld",
    icon: "drought",
    titleDe: "Marchfeld & Seewinkel",
    titleEn: "Marchfeld & Seewinkel",
    subtitleDe: "Sommerdürre & Grundwasserstress 2050",
    subtitleEn: "Summer drought & groundwater stress 2050",
    lat: 48.21,
    lon: 16.68,
    zoom: 9.6,
    pitch: 48,
    bearing: 8,
    year: 2050,
    scenario: "gwl_3_0",
    season: "summer",
    layers: ["groundwater", "aridity_spei"],
  },
  {
    id: "wien_heat",
    icon: "heat",
    titleDe: "Wien & Graz — Tropennächte",
    titleEn: "Vienna & Graz — Tropical Nights",
    subtitleDe: "Städtische Hitzeinseln bis 2075 (+3 °C)",
    subtitleEn: "Urban Heat Islands by 2075 (+3 °C)",
    lat: 48.2082,
    lon: 16.3738,
    zoom: 9.4,
    pitch: 56,
    bearing: -15,
    year: 2075,
    scenario: "gwl_3_0",
    season: "summer",
    layers: ["urban_heat"],
  },
  {
    id: "donau_flood",
    icon: "flood",
    titleDe: "Donau & Traun — Hochwasser",
    titleEn: "Danube & Traun — Flood Risk",
    subtitleDe: "Live-Flusspegel & Starkregen-Korridore",
    subtitleEn: "Live river gauges & heavy-rain corridors",
    lat: 48.22,
    lon: 14.28,
    zoom: 9.4,
    pitch: 50,
    bearing: 12,
    year: 2050,
    scenario: "gwl_2_0",
    season: "annual",
    layers: ["river_gauges", "hora_flood"],
  },
];

const QUICK_TOWNS = [
  { plz: "4710", name: "Grieskirchen", lat: 48.2356, lon: 13.8231, elev: 335 },
  { plz: "1010", name: "Wien", lat: 48.2082, lon: 16.3738, elev: 171 },
  { plz: "6020", name: "Innsbruck", lat: 47.2692, lon: 11.4041, elev: 574 },
  { plz: "8010", name: "Graz", lat: 47.0707, lon: 15.4395, elev: 353 },
];

function StoryIcon({ kind }: { kind: CitizenStory["icon"] }) {
  switch (kind) {
    case "glacier":
      return <Snowflake className="h-4 w-4 text-cyan-300" />;
    case "drought":
      return <Droplets className="h-4 w-4 text-amber-300" />;
    case "heat":
      return <Flame className="h-4 w-4 text-rose-400" />;
    case "flood":
      return <Waves className="h-4 w-4 text-sky-400" />;
  }
}

interface CitizenModePanelProps {
  isMobile: boolean;
}

export function CitizenModePanel({ isMobile }: CitizenModePanelProps) {
  const [sheetMinimized, setSheetMinimized] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [activeStoryId, setActiveStoryId] = useState<string | null>(null);

  const language = usePreferencesStore((s) => s.language);
  const setUiMode = usePreferencesStore((s) => s.setUiMode);
  const isDe = language === "de";

  const target = useInspectStore((s) => s.target);
  const data = useInspectStore((s) => s.data);
  const loading = useInspectStore((s) => s.loading);
  const setTarget = useInspectStore((s) => s.setTarget);
  const closeInspector = useInspectStore((s) => s.closeInspector);

  const liveYear = useTimeStore((s) => s.liveYear);
  const year = useTimeStore((s) => s.year);
  const scenario = useTimeStore((s) => s.scenario);
  const season = useTimeStore((s) => s.season);
  const quantile = useTimeStore((s) => s.quantile);
  const deltaMode = useTimeStore((s) => s.deltaMode);
  const basemapId = useMapStore((s) => s.basemapId);
  const flyTo = useMapStore((s) => s.flyTo);
  const setVisibleLayers = useLayerStore((s) => s.setVisibleLayers);

  const horizons: Array<{
    id: string;
    label: string;
    year: number;
    scenario: ClimateScenarioId;
  }> = [
    { id: "live", label: isDe ? `Heute (${liveYear})` : `Today (${liveYear})`, year: liveYear, scenario: "gwl_2_0" },
    { id: "2050_2c", label: "2050 (+2 °C)", year: 2050, scenario: "gwl_2_0" },
    { id: "2050_3c", label: "2050 (+3 °C)", year: 2050, scenario: "gwl_3_0" },
    { id: "2085_3c", label: "2085 (+3 °C)", year: 2085, scenario: "gwl_3_0" },
  ];

  function selectQuickTown(town: (typeof QUICK_TOWNS)[number]) {
    setActiveStoryId(null);
    flyTo(
      {
        longitude: town.lon,
        latitude: town.lat,
        zoom: 11.2,
        pitch: 52,
        bearing: -6,
      },
      null
    );
    setTarget({ latitude: town.lat, longitude: town.lon, elevationM: town.elev });
    setSheetMinimized(false);
  }

  function launchStory(story: CitizenStory) {
    setActiveStoryId(story.id);
    setVisibleLayers(story.layers);
    useTimeStore.setState({
      year: story.year,
      scenario: story.scenario,
      season: story.season,
      isPlaying: false,
    });
    flyTo(
      {
        longitude: story.lon,
        latitude: story.lat,
        zoom: story.zoom,
        pitch: story.pitch,
        bearing: story.bearing,
      },
      null
    );
    setTarget({ latitude: story.lat, longitude: story.lon, elevationM: null });
    setSheetMinimized(false);
  }

  function handleShare() {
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

  const kpiMap = new Map((data?.kpis ?? []).map((k) => [k.id, k]));
  const hotDays = kpiMap.get("hot_days");
  const snowDays = kpiMap.get("snow_days");
  const meanTemp = kpiMap.get("mean_temp");
  const spei = kpiMap.get("aridity_spei");

  const speiSummary =
    spei && spei.selected_value <= -1.2
      ? isDe
        ? "Erhöhte Dürregefahr"
        : "Elevated drought risk"
      : spei && spei.selected_value <= -0.5
        ? isDe
          ? "Merklich trockener"
          : "Noticeably drier"
        : isDe
          ? "Ausgeglichene Feuchte"
          : "Balanced moisture";

  const containerClass = isMobile
    ? "pointer-events-auto fixed inset-x-2.5 bottom-12 z-30 flex max-h-[58vh] flex-col overflow-hidden rounded-2xl border border-slate-700/85 bg-slate-900/95 shadow-2xl backdrop-blur-md"
    : "pointer-events-auto flex max-h-[calc(100vh-8.5rem)] w-[23.5rem] flex-col overflow-hidden rounded-2xl border border-slate-700/85 bg-slate-900/94 shadow-2xl backdrop-blur-md";

  return (
    <aside
      data-testid="citizen-mode-panel"
      aria-label={isDe ? "Mein Ort im Klimawandel" : "My Town in a Changing Climate"}
      className={containerClass}
    >
      {/* Header / Mobile Bottom-Sheet Handle */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-800 px-4 py-3">
        <div className="flex min-w-0 items-center gap-2">
          <Sparkles className="h-4 w-4 shrink-0 text-sky-400" />
          <div className="min-w-0">
            <h2 className="truncate text-xs font-semibold text-white">
              {target && data
                ? data.location_label
                : isDe
                  ? "Mein Ort im Klimawandel"
                  : "My Town in a Changing Climate"}
            </h2>
            <p className="truncate text-[10px] text-slate-400">
              {target && data
                ? `${data.bundesland} · ~${Math.round(data.elevation_m)} m ü. A.`
                : isDe
                  ? "Alle 2.118 Gemeinden Österreichs · PLZ oben eingeben"
                  : "All 2,118 Austrian municipalities · Enter PLZ above"}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {target && (
            <button
              type="button"
              onClick={() => {
                setActiveStoryId(null);
                closeInspector();
              }}
              className="rounded-lg border border-slate-700 bg-slate-800/80 px-2 py-1 text-[10px] text-slate-300 hover:text-white"
            >
              {isDe ? "Übersicht" : "Overview"}
            </button>
          )}
          {isMobile && (
            <button
              type="button"
              onClick={() => setSheetMinimized((v) => !v)}
              aria-label={sheetMinimized ? "Expand panel" : "Minimize panel"}
              className="rounded-lg border border-slate-700 p-1 text-slate-300 hover:bg-slate-800"
            >
              {sheetMinimized ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
            </button>
          )}
        </div>
      </div>

      {!sheetMinimized && (
        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-3.5">
          {target ? (
            /* State B: Selected Municipality Plain-Language Climate Card */
            <>
              {/* Simple 4-Option Citizen Time Horizon Selector */}
              <div className="space-y-1.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  {isDe ? "Zeitpunkt & Klimapfad wählen" : "Choose Time Horizon"}
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {horizons.map((h) => {
                    const active =
                      year === h.year && (h.year === liveYear || scenario === h.scenario);
                    return (
                      <button
                        key={h.id}
                        type="button"
                        onClick={() =>
                          useTimeStore.setState({
                            year: h.year,
                            scenario: h.scenario,
                            season: "annual",
                            isPlaying: false,
                          })
                        }
                        className={`rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold transition ${
                          active
                            ? "border-sky-400/70 bg-sky-500/20 text-white"
                            : "border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-600"
                        }`}
                      >
                        {h.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {loading && !data ? (
                <p className="py-6 text-center text-xs text-slate-400">
                  {isDe
                    ? "Berechne lokale Klimadaten für Ihren Ort…"
                    : "Computing local climate summary…"}
                </p>
              ) : data ? (
                <>
                  {/* 4 Clear Citizen KPI Tiles */}
                  <div className="grid grid-cols-2 gap-2" data-testid="citizen-kpi-grid">
                    {hotDays && (
                      <div className="rounded-xl border border-slate-800 bg-slate-950/65 p-2.5">
                        <div className="flex items-center gap-1 text-[10px] font-medium text-amber-300">
                          <Sun className="h-3.5 w-3.5" />
                          {isDe ? "Hitzetage ≥ 30 °C" : "Hot Days ≥ 30 °C"}
                        </div>
                        <div className="mt-1 font-mono text-base font-bold text-white">
                          {Math.round(hotDays.selected_value)}{" "}
                          <span className="text-[10px] font-normal text-slate-400">
                            {isDe ? "Tage/Jahr" : "days/yr"}
                          </span>
                        </div>
                        <div className="mt-0.5 text-[10px] text-slate-400">
                          {isDe ? "Früher" : "1991–2020"}: {Math.round(hotDays.baseline_1991_2020)}{" "}
                          ({hotDays.delta >= 0 ? "+" : ""}
                          {Math.round(hotDays.delta)})
                        </div>
                      </div>
                    )}

                    {snowDays && (
                      <div className="rounded-xl border border-slate-800 bg-slate-950/65 p-2.5">
                        <div className="flex items-center gap-1 text-[10px] font-medium text-cyan-300">
                          <Snowflake className="h-3.5 w-3.5" />
                          {isDe ? "Schneetage" : "Snow Cover"}
                        </div>
                        <div className="mt-1 font-mono text-base font-bold text-white">
                          {Math.round(snowDays.selected_value)}{" "}
                          <span className="text-[10px] font-normal text-slate-400">
                            {isDe ? "Tage/Jahr" : "days/yr"}
                          </span>
                        </div>
                        <div className="mt-0.5 text-[10px] text-slate-400">
                          0 °C: ~{data.snowline_0c_elevation_m} m
                        </div>
                      </div>
                    )}

                    {meanTemp && (
                      <div className="rounded-xl border border-slate-800 bg-slate-950/65 p-2.5">
                        <div className="flex items-center gap-1 text-[10px] font-medium text-rose-300">
                          <Flame className="h-3.5 w-3.5" />
                          {isDe ? "Temperatur" : "Mean Temp"}
                        </div>
                        <div className="mt-1 font-mono text-base font-bold text-white">
                          {meanTemp.selected_value.toFixed(1)} °C
                        </div>
                        <div className="mt-0.5 text-[10px] text-amber-300">
                          {meanTemp.delta >= 0 ? "+" : ""}
                          {meanTemp.delta.toFixed(1)} °C {isDe ? "ggü. 1991–2020" : "vs 1991–2020"}
                        </div>
                      </div>
                    )}

                    {spei && (
                      <div className="rounded-xl border border-slate-800 bg-slate-950/65 p-2.5">
                        <div className="flex items-center gap-1 text-[10px] font-medium text-emerald-300">
                          <Droplets className="h-3.5 w-3.5" />
                          {isDe ? "Trockenheit" : "Drought Balance"}
                        </div>
                        <div className="mt-1 font-mono text-base font-bold text-white">
                          {spei.selected_value.toFixed(2)}
                        </div>
                        <div className="mt-0.5 text-[10px] text-slate-400">{speiSummary}</div>
                      </div>
                    )}
                  </div>

                  {/* Climate Analog City Storytelling Card ("Klimazwilling-Stadt") */}
                  {data.climate_analog && (
                    <div
                      data-testid="citizen-climate-analog"
                      className="rounded-xl border border-sky-500/40 bg-sky-500/10 p-3 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-sky-300">
                          {isDe ? "Klimazwilling-Stadt" : "Climate Analog City"}
                        </span>
                        <span className="rounded-full border border-sky-500/40 bg-sky-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-sky-200">
                          ≈ {data.climate_analog.city_name}
                        </span>
                      </div>
                      <p className="mt-1 leading-snug text-slate-200">
                        {isDe ? data.climate_analog.summary_de : data.climate_analog.summary_en}
                      </p>
                    </div>
                  )}

                  {/* Live Weather vs 1991–2020 Daily Norm Context */}
                  {data.nearest_weather_station &&
                    data.nearest_weather_station.primary_value !== null &&
                    typeof data.nearest_weather_station.daily_anomaly_c === "number" && (
                      <div
                        data-testid="citizen-daily-anomaly"
                        className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 text-[11px] text-slate-200"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium">
                            {isDe ? "Heute live" : "Live today"} ({data.nearest_weather_station.name}):{" "}
                            <strong className="font-mono text-white">
                              {data.nearest_weather_station.primary_value} °C
                            </strong>
                          </span>
                          <span
                            className={`font-mono text-[10px] font-semibold ${
                              data.nearest_weather_station.daily_anomaly_c >= 0
                                ? "text-amber-300"
                                : "text-sky-300"
                            }`}
                          >
                            {data.nearest_weather_station.daily_anomaly_c >= 0 ? "+" : ""}
                            {data.nearest_weather_station.daily_anomaly_c.toFixed(1)} °C{" "}
                            {isDe ? "vs. Mittel" : "vs norm"}
                          </span>
                        </div>
                      </div>
                    )}

                  {/* Honest Model Note */}
                  <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[10px] text-amber-200">
                    {isDe
                      ? "Vereinfachtes Klimamodell (kalibriert an ÖKS15 / APCC AAR2) — zeigt langjährige Trends, keine Tageswetter-Vorhersage."
                      : "Simplified climate model (calibrated to ÖKS15 / APCC AAR2) — shows multi-decade trends, not daily weather forecasts."}
                  </p>

                  {/* Actions: Share & Deep-Dive Expert Mode */}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleShare}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/80 px-3 py-2 text-xs font-medium text-slate-200 transition hover:border-sky-400/60 hover:text-sky-300"
                    >
                      {copiedLink ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-400" />
                          {isDe ? "Link kopiert" : "Copied"}
                        </>
                      ) : (
                        <>
                          <Link2 className="h-3.5 w-3.5" />
                          {isDe ? "Teilen" : "Share"}
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      data-testid="citizen-to-expert-btn"
                      onClick={() => setUiMode("expert")}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-sky-400/60 bg-sky-500/20 px-3 py-2 text-xs font-semibold text-sky-200 transition hover:bg-sky-500/30"
                    >
                      {isDe ? "Im Expertenmodus vertiefen" : "Open in Expert Mode"}
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </>
              ) : null}
            </>
          ) : (
            /* State A: Welcoming Citizen Entry Card + 4 Austrian Climate Stories */
            <>
              <div className="space-y-2">
                <p className="text-xs leading-relaxed text-slate-300">
                  {isDe
                    ? "Geben Sie oben Ihre PLZ oder Gemeinde ein — oder klicken Sie direkt auf die 3D-Karte — um Hitzetage, Schneegrenze und Trockenheit für Ihren Wohnort zu sehen."
                    : "Enter your postal code or Austrian municipality above — or click anywhere on the 3D map — to explore local heat days, snowline, and drought trends."}
                </p>

                <div className="flex flex-wrap gap-1.5">
                  {QUICK_TOWNS.map((town) => (
                    <button
                      key={town.plz}
                      type="button"
                      onClick={() => selectQuickTown(town)}
                      className="inline-flex items-center gap-1 rounded-full border border-slate-700 bg-slate-950/70 px-2.5 py-1 text-[10px] font-medium text-slate-200 transition hover:border-sky-400/60 hover:text-sky-300"
                    >
                      <MapPin className="h-3 w-3 text-sky-400" />
                      <span className="font-mono text-slate-400">{town.plz}</span>
                      {town.name}
                    </button>
                  ))}
                </div>
              </div>

              {/* 4 Curated Austrian Climate Stories */}
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  <Compass className="h-3.5 w-3.5 text-amber-400" />
                  {isDe ? "Entdecken: 4 Klima-Geschichten" : "Explore: 4 Austrian Climate Stories"}
                </div>

                <div className="space-y-1.5">
                  {CITIZEN_STORIES.map((story) => (
                    <button
                      key={story.id}
                      type="button"
                      data-testid={`citizen-story-${story.id}`}
                      onClick={() => launchStory(story)}
                      className={`flex w-full items-center gap-2.5 rounded-xl border px-3 py-2 text-left transition ${
                        activeStoryId === story.id
                          ? "border-sky-400/70 bg-sky-500/20"
                          : "border-slate-800 bg-slate-950/60 hover:border-slate-600"
                      }`}
                    >
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-800 bg-slate-900/80">
                        <StoryIcon kind={story.icon} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-semibold text-slate-100">
                          {isDe ? story.titleDe : story.titleEn}
                        </span>
                        <span className="block truncate text-[10px] text-slate-400">
                          {isDe ? story.subtitleDe : story.subtitleEn}
                        </span>
                      </span>
                      <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                data-testid="citizen-to-expert-btn"
                onClick={() => setUiMode("expert")}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/75 px-3 py-2 text-xs font-medium text-slate-200 transition hover:border-sky-400/60 hover:text-sky-300"
              >
                {isDe
                  ? "Alle 13 Klima-Ebenen im Expertenmodus öffnen"
                  : "Open all 13 climate layers in Expert Mode"}
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </>
          )}
        </div>
      )}
    </aside>
  );
}
