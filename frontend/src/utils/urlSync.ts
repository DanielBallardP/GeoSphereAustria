import type { InspectResponse, InspectTarget } from "../types/inspect";
import type { ClimateScenarioId, EnsembleQuantile, SeasonId } from "../types/layers";

export interface ShareableAppState {
  year: number;
  scenario: ClimateScenarioId;
  season: SeasonId;
  quantile: EnsembleQuantile;
  deltaMode: boolean;
  basemapId: string;
  inspectTarget: InspectTarget | null;
  compareEnabled?: boolean;
  rightYear?: number;
  rightScenario?: ClimateScenarioId;
  rightSeason?: SeasonId;
  rightQuantile?: EnsembleQuantile;
  splitPercent?: number;
}

const VALID_SCENARIOS = new Set<ClimateScenarioId>(["gwl_1_5", "gwl_2_0", "gwl_3_0", "gwl_4_0"]);
const VALID_SEASONS = new Set<SeasonId>(["annual", "winter", "spring", "summer", "autumn"]);
const VALID_QUANTILES = new Set<EnsembleQuantile>(["p10", "p50", "p90"]);

export function serializeStateToQuery(state: ShareableAppState): string {
  const params = new URLSearchParams();
  params.set("y", String(state.year));
  params.set("sc", state.scenario);
  params.set("s", state.season);
  params.set("q", state.quantile);
  if (state.deltaMode) params.set("d", "1");
  params.set("bm", state.basemapId);
  if (state.inspectTarget) {
    params.set("ilat", state.inspectTarget.latitude.toFixed(4));
    params.set("ilon", state.inspectTarget.longitude.toFixed(4));
    if (state.inspectTarget.elevationM !== null) {
      params.set("ielev", String(Math.round(state.inspectTarget.elevationM)));
    }
  }
  if (state.compareEnabled) {
    params.set("cmp", "1");
    if (state.rightYear !== undefined) params.set("yb", String(state.rightYear));
    if (state.rightScenario) params.set("scb", state.rightScenario);
    if (state.rightSeason) params.set("sb", state.rightSeason);
    if (state.rightQuantile) params.set("qb", state.rightQuantile);
    if (state.splitPercent !== undefined) params.set("sp", String(Math.round(state.splitPercent)));
  }
  return `?${params.toString()}`;
}

export function parseStateFromQuery(search: string): Partial<ShareableAppState> {
  const params = new URLSearchParams(search);
  const parsed: Partial<ShareableAppState> = {};

  const y = Number(params.get("y"));
  if (Number.isFinite(y) && y >= 1961 && y <= 2100) {
    parsed.year = Math.round(y);
  }
  const sc = params.get("sc") as ClimateScenarioId | null;
  if (sc && VALID_SCENARIOS.has(sc)) parsed.scenario = sc;

  const s = params.get("s") as SeasonId | null;
  if (s && VALID_SEASONS.has(s)) parsed.season = s;

  const q = params.get("q") as EnsembleQuantile | null;
  if (q && VALID_QUANTILES.has(q)) parsed.quantile = q;

  if (params.get("d") === "1") parsed.deltaMode = true;

  const bm = params.get("bm");
  if (bm) parsed.basemapId = bm;

  const ilat = Number(params.get("ilat"));
  const ilon = Number(params.get("ilon"));
  if (
    params.has("ilat") &&
    params.has("ilon") &&
    Number.isFinite(ilat) &&
    Number.isFinite(ilon) &&
    ilat >= 45.4 &&
    ilat <= 49.9 &&
    ilon >= 8.2 &&
    ilon <= 18.4
  ) {
    const ielevRaw = params.get("ielev");
    const ielev = ielevRaw !== null && Number.isFinite(Number(ielevRaw)) ? Number(ielevRaw) : null;
    parsed.inspectTarget = { latitude: ilat, longitude: ilon, elevationM: ielev };
  }

  if (params.get("cmp") === "1") {
    parsed.compareEnabled = true;
    const yb = Number(params.get("yb"));
    if (Number.isFinite(yb) && yb >= 1961 && yb <= 2100) parsed.rightYear = Math.round(yb);
    const scb = params.get("scb") as ClimateScenarioId | null;
    if (scb && VALID_SCENARIOS.has(scb)) parsed.rightScenario = scb;
    const sb = params.get("sb") as SeasonId | null;
    if (sb && VALID_SEASONS.has(sb)) parsed.rightSeason = sb;
    const qb = params.get("qb") as EnsembleQuantile | null;
    if (qb && VALID_QUANTILES.has(qb)) parsed.rightQuantile = qb;
    const sp = Number(params.get("sp"));
    if (Number.isFinite(sp) && sp >= 10 && sp <= 90) parsed.splitPercent = sp;
  }

  return parsed;
}

export function buildInspectCsv(data: InspectResponse): string {
  const lines: string[] = [
    `# GeoSphereAustria Digital Climate Twin — Location Trajectory Export`,
    `# Location: ${data.location_label} (${data.bundesland}) | ${data.latitude}N, ${data.longitude}E | ${data.elevation_m} m asl`,
    `# Scenario: ${data.scenario} | Season: ${data.season} | Quantile: ${data.quantile}`,
    `# Attribution: ${data.attribution}`,
    "year,temp_historical_c,temp_gwl15_c,temp_gwl20_c,temp_gwl30_c,temp_gwl40_c,temp_p10_c,temp_p90_c,spei_historical,spei_gwl30,spei_gwl40,precip_anom_gwl30_pct,precip_anom_gwl40_pct",
  ];

  const tSeries = data.trajectories.temperature_c;
  const sSeries = data.trajectories.spei_3m;
  const pSeries = data.trajectories.precip_anomaly_pct;

  for (let i = 0; i < tSeries.length; i++) {
    const t = tSeries[i];
    const s = sSeries[i];
    const p = pSeries[i];
    const fmt = (v: number | null | undefined) => (v === null || v === undefined ? "" : String(v));
    lines.push(
      [
        t.year,
        fmt(t.historical),
        fmt(t.gwl_1_5),
        fmt(t.gwl_2_0),
        fmt(t.gwl_3_0),
        fmt(t.gwl_4_0),
        fmt(t.selected_p10),
        fmt(t.selected_p90),
        fmt(s?.historical),
        fmt(s?.gwl_3_0),
        fmt(s?.gwl_4_0),
        fmt(p?.gwl_3_0),
        fmt(p?.gwl_4_0),
      ].join(",")
    );
  }
  return lines.join("\n");
}

export function triggerFileDownload(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
