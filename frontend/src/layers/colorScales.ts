import type {
  DroughtVulnerability,
  ForestRiskTier,
  GroundwaterStatusClass,
  RegionalRiskLevel,
  RiverFloodTier,
  UrbanHeatTier,
} from "../types/layers";

export type RgbaColor = [number, number, number, number];

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function lerpColor(
  a: [number, number, number],
  b: [number, number, number],
  t: number,
  alpha: number
): RgbaColor {
  const k = clamp(t, 0, 1);
  return [
    Math.round(a[0] + (b[0] - a[0]) * k),
    Math.round(a[1] + (b[1] - a[1]) * k),
    Math.round(a[2] + (b[2] - a[2]) * k),
    Math.round(clamp(alpha, 0, 1) * 255),
  ];
}

/** Perceptual Alpine thermal ramp: -15°C (indigo) -> 0°C (ice cyan) -> 12°C (emerald) -> 22°C (amber) -> 32°C (crimson). */
export function temperatureColor(tempC: number, alpha = 0.65): RgbaColor {
  const stops: Array<[number, [number, number, number]]> = [
    [-15, [49, 46, 129]],
    [-4, [37, 99, 235]],
    [0, [56, 189, 248]],
    [10, [16, 185, 129]],
    [20, [245, 158, 11]],
    [32, [225, 29, 72]],
  ];
  if (tempC <= stops[0][0]) return [...stops[0][1], Math.round(alpha * 255)];
  for (let i = 0; i < stops.length - 1; i++) {
    const [t0, c0] = stops[i];
    const [t1, c1] = stops[i + 1];
    if (tempC <= t1) {
      return lerpColor(c0, c1, (tempC - t0) / (t1 - t0), alpha);
    }
  }
  return [...stops[stops.length - 1][1], Math.round(alpha * 255)];
}

/** Diverging temperature anomaly ramp (°C vs 1991–2020): -3°C (blue) -> 0°C (neutral) -> +6°C (crimson). */
export function temperatureAnomalyColor(deltaC: number, alpha = 0.72): RgbaColor {
  const stops: Array<[number, [number, number, number]]> = [
    [-3.0, [30, 64, 175]],
    [-1.0, [56, 189, 248]],
    [0.0, [226, 232, 240]],
    [1.5, [251, 191, 36]],
    [3.5, [249, 115, 22]],
    [6.0, [190, 18, 60]],
  ];
  const scaledAlpha = Math.abs(deltaC) < 0.25 ? alpha * 0.35 : alpha;
  if (deltaC <= stops[0][0]) return [...stops[0][1], Math.round(scaledAlpha * 255)];
  for (let i = 0; i < stops.length - 1; i++) {
    const [t0, c0] = stops[i];
    const [t1, c1] = stops[i + 1];
    if (deltaC <= t1) {
      return lerpColor(c0, c1, (deltaC - t0) / (t1 - t0), scaledAlpha);
    }
  }
  return [...stops[stops.length - 1][1], Math.round(scaledAlpha * 255)];
}

/** Diverging precipitation anomaly ramp (% vs 1991–2020): -40% (dry brown) -> 0% -> +40% (wet cobalt). */
export function precipAnomalyColor(deltaPct: number, alpha = 0.74): RgbaColor {
  const stops: Array<[number, [number, number, number]]> = [
    [-40, [154, 52, 18]],
    [-15, [217, 119, 6]],
    [0, [226, 232, 240]],
    [15, [20, 184, 166]],
    [40, [37, 99, 235]],
  ];
  const scaledAlpha = Math.abs(deltaPct) < 3 ? alpha * 0.3 : alpha;
  if (deltaPct <= stops[0][0]) return [...stops[0][1], Math.round(scaledAlpha * 255)];
  for (let i = 0; i < stops.length - 1; i++) {
    const [v0, c0] = stops[i];
    const [v1, c1] = stops[i + 1];
    if (deltaPct <= v1) {
      return lerpColor(c0, c1, (deltaPct - v0) / (v1 - v0), scaledAlpha);
    }
  }
  return [...stops[stops.length - 1][1], Math.round(scaledAlpha * 255)];
}

/** Precipitation intensity ramp (mm): dry transparent -> cyan -> cobalt -> deep violet. */
export function precipitationColor(mm: number, alpha = 0.72): RgbaColor {
  if (mm < 0.2) return [15, 23, 42, 0];
  const stops: Array<[number, [number, number, number]]> = [
    [0.2, [56, 189, 248]],
    [1.5, [14, 165, 233]],
    [3.0, [37, 99, 235]],
    [6.0, [124, 58, 237]],
  ];
  for (let i = 0; i < stops.length - 1; i++) {
    const [v0, c0] = stops[i];
    const [v1, c1] = stops[i + 1];
    if (mm <= v1) {
      return lerpColor(c0, c1, (mm - v0) / (v1 - v0), alpha);
    }
  }
  return [...stops[stops.length - 1][1], Math.round(alpha * 255)];
}

/** Diverging colorblind-safe SPEI drought ramp: -2.0 (severe drought brown) -> 0 (neutral) -> +2.0 (wet teal). */
export function speiAridityColor(spei: number, alpha = 0.68): RgbaColor {
  const stops: Array<[number, [number, number, number]]> = [
    [-2.0, [154, 52, 18]],
    [-1.0, [217, 119, 6]],
    [0.0, [226, 232, 240]],
    [1.0, [20, 184, 166]],
    [2.0, [3, 105, 161]],
  ];
  const scaledAlpha = Math.abs(spei) < 0.25 ? alpha * 0.35 : alpha;
  if (spei <= stops[0][0]) return [...stops[0][1], Math.round(scaledAlpha * 255)];
  for (let i = 0; i < stops.length - 1; i++) {
    const [v0, c0] = stops[i];
    const [v1, c1] = stops[i + 1];
    if (spei <= v1) {
      return lerpColor(c0, c1, (spei - v0) / (v1 - v0), scaledAlpha);
    }
  }
  return [...stops[stops.length - 1][1], Math.round(scaledAlpha * 255)];
}

/** Alpine snowpack ramp (cm): 0 transparent -> crisp glacial sky blue -> high-contrast alpine ice. */
export function snowDepthColor(snowCm: number, alpha = 0.8): RgbaColor {
  if (snowCm < 2) return [255, 255, 255, 0];
  const t = clamp(snowCm / 180, 0, 1);
  return lerpColor([56, 189, 248], [224, 242, 254], t, alpha * (0.55 + 0.45 * t));
}

/** Groundwater status percentile palette (matches Austrian hydrographic standards). */
export function groundwaterStatusColor(
  status: GroundwaterStatusClass,
  alpha = 0.75
): RgbaColor {
  const a = Math.round(clamp(alpha, 0, 1) * 255);
  switch (status) {
    case "very_low":
      return [225, 29, 72, a];
    case "low":
      return [245, 158, 11, a];
    case "normal":
      return [16, 185, 129, a];
    case "high":
      return [14, 165, 233, a];
    case "very_high":
      return [37, 99, 235, a];
    default:
      return [100, 116, 139, Math.round(a * 0.7)];
  }
}

/** eBOD soil drought vulnerability palette (low emerald -> extreme deep crimson). */
export function soilVulnerabilityColor(
  vuln: DroughtVulnerability,
  alpha = 0.65
): RgbaColor {
  const a = Math.round(clamp(alpha, 0, 1) * 255);
  switch (vuln) {
    case "low":
      return [16, 185, 129, a];
    case "moderate":
      return [234, 179, 8, a];
    case "high":
      return [249, 115, 22, a];
    case "extreme":
      return [190, 18, 60, a];
  }
}

/** HORA flood corridor color driven by projected return-period compression (HQ100 -> HQ35). */
export function horaFloodColor(projectedReturnPeriodYr: number, alpha = 0.72): RgbaColor {
  const a = Math.round(clamp(alpha, 0, 1) * 255);
  if (projectedReturnPeriodYr <= 40) return [219, 39, 119, a]; // High intensification magenta-crimson
  if (projectedReturnPeriodYr <= 65) return [124, 58, 237, a]; // Significant compression violet
  if (projectedReturnPeriodYr <= 88) return [37, 99, 235, a]; // Moderate compression royal blue
  return [14, 165, 233, a]; // Baseline HQ100 sky blue
}

/** Official European EAWS 1–5 avalanche / Alpine hazard danger color palette. */
export function eawsDangerColor(level: number, alpha = 0.7): RgbaColor {
  const a = Math.round(clamp(alpha, 0, 1) * 255);
  switch (Math.round(clamp(level, 1, 5))) {
    case 1:
      return [204, 255, 102, a]; // #ccff66 Low
    case 2:
      return [255, 255, 0, a]; // #ffff00 Moderate
    case 3:
      return [255, 153, 0, a]; // #ff9900 Considerable
    case 4:
      return [255, 0, 0, a]; // #ff0000 High
    case 5:
      return [128, 0, 128, a]; // #800080 Very High
    default:
      return [255, 153, 0, a];
  }
}

/** Austrian eHYD river flood warning tier palette (Low -> Mean -> Elevated -> HQ1/HQ10/HQ30+). */
export function riverFloodTierColor(tier: RiverFloodTier, alpha = 0.9): RgbaColor {
  const a = Math.round(clamp(alpha, 0, 1) * 255);
  switch (tier) {
    case "low_water":
      return [245, 158, 11, a]; // Amber drought low-flow
    case "mean_water":
      return [16, 185, 129, a]; // Emerald normal flow
    case "elevated":
      return [14, 165, 233, a]; // Sky elevated flow
    case "hq1_warning":
      return [249, 115, 22, a]; // Orange HQ1 warning
    case "hq10_warning":
      return [225, 29, 72, a]; // Crimson HQ10 warning
    case "hq30_warning":
      return [147, 51, 234, a]; // Deep violet HQ30+ extreme flood
    default:
      return [148, 163, 184, a];
  }
}

/** Regional Bundesland climate stress choropleth palette (low -> severe). */
export function regionalRiskColor(level: RegionalRiskLevel, alpha = 0.55): RgbaColor {
  const a = Math.round(clamp(alpha, 0, 1) * 255);
  switch (level) {
    case "low":
      return [16, 185, 129, a];
    case "moderate":
      return [234, 179, 8, a];
    case "elevated":
      return [249, 115, 22, a];
    case "severe":
      return [225, 29, 72, a];
  }
}

/** BFW PHENIPS forest vitality & spruce bark-beetle risk palette. */
export function forestRiskColor(tier: ForestRiskTier, alpha = 0.62): RgbaColor {
  const a = Math.round(clamp(alpha, 0, 1) * 255);
  switch (tier) {
    case "low":
      return [22, 163, 74, a]; // Healthy spruce emerald
    case "moderate":
      return [163, 230, 53, a]; // Early stress lime-yellow
    case "high":
      return [245, 158, 11, a]; // 2-gen outbreak amber
    case "critical":
      return [185, 28, 28, a]; // Multi-gen bark-beetle rust-crimson
  }
}

/** Urban Heat Island & Tropical Nights 3D column color palette. */
export function urbanHeatColor(tier: UrbanHeatTier, alpha = 0.88): RgbaColor {
  const a = Math.round(clamp(alpha, 0, 1) * 255);
  switch (tier) {
    case "low":
      return [250, 204, 21, a]; // Warm yellow
    case "moderate":
      return [249, 115, 22, a]; // Heat orange
    case "high":
      return [239, 68, 68, a]; // Intense red
    case "extreme":
      return [190, 18, 60, a]; // Extreme urban heat magenta-crimson
  }
}
