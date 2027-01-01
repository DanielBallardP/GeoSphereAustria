import type { GroundwaterStatusClass } from "../types/layers";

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
