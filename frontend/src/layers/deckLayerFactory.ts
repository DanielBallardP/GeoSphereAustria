import type { Layer, PickingInfo } from "@deck.gl/core";
import { ColumnLayer, GeoJsonLayer, PolygonLayer, ScatterplotLayer } from "@deck.gl/layers";
import type { InspectTarget } from "../types/inspect";
import type {
  AlpineHazardCollectionResponse,
  AlpineHazardFeature,
  BundeslandSummaryCollection,
  BundeslandSummaryFeature,
  ClimateGridCell,
  ClimateLayerId,
  ClimateLayerState,
  ClimateSurfaceResponse,
  ForestVitalityCollectionResponse,
  ForestZoneFeature,
  GlacierCollectionResponse,
  GlacierFeature,
  GroundwaterBodyFeature,
  GroundwaterBodyFeatureCollection,
  HoraFloodCollectionResponse,
  HoraFloodFeature,
  MapHoverTooltipData,
  RiverGaugeCollectionResponse,
  RiverGaugeFeature,
  SoilRetentionCollectionResponse,
  SoilZoneFeature,
  StationFeature,
  StationFeatureCollection,
  UrbanHeatCityFeature,
  UrbanHeatCollectionResponse,
} from "../types/layers";
import {
  eawsDangerColor,
  forestRiskColor,
  groundwaterStatusColor,
  horaFloodColor,
  precipAnomalyColor,
  precipitationColor,
  regionalRiskColor,
  riverFloodTierColor,
  snowDepthColor,
  soilVulnerabilityColor,
  speiAridityColor,
  temperatureAnomalyColor,
  temperatureColor,
  urbanHeatColor,
} from "./colorScales";

export interface DeckLayerBuildInput {
  layers: Record<ClimateLayerId, ClimateLayerState>;
  climateSurface: ClimateSurfaceResponse | null;
  groundwaterBodies: GroundwaterBodyFeatureCollection | null;
  riverGauges?: RiverGaugeCollectionResponse | null;
  glaciers: GlacierCollectionResponse | null;
  soilRetention?: SoilRetentionCollectionResponse | null;
  horaFloodZones?: HoraFloodCollectionResponse | null;
  alpineHazards?: AlpineHazardCollectionResponse | null;
  forestVitality?: ForestVitalityCollectionResponse | null;
  urbanHeat?: UrbanHeatCollectionResponse | null;
  regionalSummary?: BundeslandSummaryCollection | null;
  stations: StationFeatureCollection | null;
  terrainExaggeration?: number;
  deltaMode?: boolean;
  isLiveMode?: boolean;
  drapedRasterActive?: boolean;
  inspectTarget?: InspectTarget | null;
  language?: "en" | "de";
  onHover: (tooltip: MapHoverTooltipData | null) => void;
}

function cellPolygon(
  cell: ClimateGridCell,
  sizeDeg: number,
  elevationScale: number
): [number, number, number][] {
  const half = sizeDeg * 0.52;
  const z = Math.round(cell.elevation_m * elevationScale);
  return [
    [cell.lon - half, cell.lat - half, z],
    [cell.lon + half, cell.lat - half, z],
    [cell.lon + half, cell.lat + half, z],
    [cell.lon - half, cell.lat + half, z],
    [cell.lon - half, cell.lat - half, z],
  ];
}

function statusLabel(status: string, isDe: boolean): string {
  const key = status.toLowerCase();
  if (isDe) {
    const map: Record<string, string> = {
      very_low: "SEHR NIEDRIG",
      low: "NIEDRIG",
      normal: "NORMAL",
      high: "HOCH",
      very_high: "SEHR HOCH",
      unknown: "KEINE LIVE-DATEN",
    };
    return map[key] ?? status.replace("_", " ").toUpperCase();
  }
  if (key === "unknown") return "NO LIVE DATA";
  return status.replace("_", " ").toUpperCase();
}

function stressTierLabel(tier: string, isDe: boolean): string {
  const key = tier.toLowerCase();
  if (!isDe) return tier.toUpperCase();
  const map: Record<string, string> = {
    low: "GERING",
    moderate: "MÄSSIG",
    elevated: "ERHÖHT",
    high: "HOCH",
    severe: "STARK",
    extreme: "EXTREM",
    critical: "KRITISCH",
  };
  return map[key] ?? tier.toUpperCase();
}

function tempLayerBadge(tier: string | undefined, isDe: boolean): string {
  if (tier === "projection_ensemble") return "ÖKS15 / AAR2";
  if (tier === "reanalysis") return isDe ? "Reanalyse" : "Reanalysis";
  if (tier === "observed") return isDe ? "Messdaten" : "Observed";
  return isDe ? "Abgeleitet" : "Derived";
}

export function buildClimateDeckLayers(input: DeckLayerBuildInput): Layer[] {
  const {
    layers,
    climateSurface,
    groundwaterBodies,
    riverGauges = null,
    glaciers,
    soilRetention = null,
    horaFloodZones = null,
    alpineHazards = null,
    forestVitality = null,
    urbanHeat = null,
    regionalSummary = null,
    stations,
    terrainExaggeration = 0,
    deltaMode = false,
    isLiveMode = true,
    drapedRasterActive = false,
    inspectTarget = null,
    language = "en",
    onHover,
  } = input;
  const isDe = language === "de";
  const output: Layer[] = [];
  const cells = climateSurface?.cells ?? [];
  const cellSize = climateSurface?.cell_size_deg ?? 0.14;
  const surfaceYear = climateSurface?.year ?? 2027;
  const surfaceModeLabel =
    climateSurface?.time_mode === "projection"
      ? `${isDe ? "Projektion" : "Projected"} ${surfaceYear}`
      : climateSurface?.time_mode === "historical"
        ? `${isDe ? "Archiv" : "Archive"} ${surfaceYear}`
        : tempLayerBadge(climateSurface?.provenance_tier, isDe);

  // 1. Air Temperature & Alpine Lapse-Rate Grid (Absolute or Delta vs. 1991–2020)
  const tempLayer = layers.temperature;
  if (tempLayer.visible && cells.length > 0) {
    output.push(
      new PolygonLayer<ClimateGridCell>({
        id: "climate-temperature-grid",
        data: cells,
        pickable: true,
        stroked: false,
        filled: true,
        getPolygon: (d) => cellPolygon(d, cellSize, terrainExaggeration),
        getFillColor: (d) =>
          drapedRasterActive
            ? [0, 0, 0, 0]
            : deltaMode
              ? temperatureAnomalyColor(d.temp_anomaly_c, tempLayer.opacity * 0.78)
              : temperatureColor(d.temp_air_c, tempLayer.opacity * 0.72),
        updateTriggers: {
          getFillColor: [tempLayer.opacity, deltaMode, drapedRasterActive],
          getPolygon: [terrainExaggeration],
        },
        onHover: (info: PickingInfo<ClimateGridCell>) => {
          if (!info.object) return onHover(null);
          onHover({
            x: info.x,
            y: info.y,
            title: deltaMode
              ? isDe
                ? `Temperaturanomalie (${surfaceYear})`
                : `Temperature Anomaly (${surfaceYear})`
              : isDe
                ? `Lufttemperatur (${surfaceYear})`
                : `Alpine Temperature (${surfaceYear})`,
            subtitle: `${info.object.lat.toFixed(2)}°N, ${info.object.lon.toFixed(2)}°E · ~${Math.round(info.object.elevation_m)} m`,
            badge: surfaceModeLabel,
            metrics: [
              { label: isDe ? "Lufttemperatur" : "Air Temp", value: `${info.object.temp_air_c.toFixed(1)} °C` },
              {
                label: isDe ? "Δ ggü. 1991–2020" : "Δ vs 1991–2020",
                value: `${info.object.temp_anomaly_c >= 0 ? "+" : ""}${info.object.temp_anomaly_c.toFixed(1)} °C`,
              },
            ],
          });
        },
      })
    );
  }

  // 2. Precipitation Grid (Absolute or % Anomaly vs. 1991–2020)
  const precipLayer = layers.precipitation;
  if (precipLayer.visible && cells.length > 0) {
    output.push(
      new PolygonLayer<ClimateGridCell>({
        id: "climate-precipitation-grid",
        data: cells,
        pickable: true,
        stroked: false,
        filled: true,
        getPolygon: (d) => cellPolygon(d, cellSize, terrainExaggeration),
        getFillColor: (d) =>
          drapedRasterActive
            ? [0, 0, 0, 0]
            : deltaMode
              ? precipAnomalyColor(d.precip_anomaly_pct, precipLayer.opacity * 0.8)
              : precipitationColor(d.precip_mm, precipLayer.opacity * 0.8),
        updateTriggers: {
          getFillColor: [precipLayer.opacity, deltaMode, drapedRasterActive],
          getPolygon: [terrainExaggeration],
        },
        onHover: (info: PickingInfo<ClimateGridCell>) => {
          if (!info.object) return onHover(null);
          onHover({
            x: info.x,
            y: info.y,
            title: deltaMode
              ? isDe
                ? `Niederschlagsanomalie (${surfaceYear})`
                : `Precipitation Anomaly (${surfaceYear})`
              : isDe
                ? `Niederschlag (${surfaceYear})`
                : `Precipitation Field (${surfaceYear})`,
            subtitle: `${info.object.lat.toFixed(2)}°N, ${info.object.lon.toFixed(2)}°E`,
            badge: surfaceModeLabel,
            metrics: [
              { label: isDe ? "Niederschlag" : "Precipitation", value: `${info.object.precip_mm.toFixed(2)} mm` },
              {
                label: isDe ? "Δ ggü. 1991–2020" : "Δ vs 1991–2020",
                value: `${info.object.precip_anomaly_pct >= 0 ? "+" : ""}${info.object.precip_anomaly_pct.toFixed(1)}%`,
              },
            ],
          });
        },
      })
    );
  }

  // 3. Aridity & Drought (SPEI-3)
  const speiLayer = layers.aridity_spei;
  if (speiLayer.visible && cells.length > 0) {
    output.push(
      new PolygonLayer<ClimateGridCell>({
        id: "climate-aridity-spei-grid",
        data: cells,
        pickable: true,
        stroked: false,
        filled: true,
        getPolygon: (d) => cellPolygon(d, cellSize, terrainExaggeration),
        getFillColor: (d) =>
          drapedRasterActive ? [0, 0, 0, 0] : speiAridityColor(d.spei_3m, speiLayer.opacity * 0.78),
        updateTriggers: {
          getFillColor: [speiLayer.opacity, drapedRasterActive],
          getPolygon: [terrainExaggeration],
        },
        onHover: (info: PickingInfo<ClimateGridCell>) => {
          if (!info.object) return onHover(null);
          const spei = info.object.spei_3m;
          const label =
            spei <= -1.5
              ? isDe
                ? "Schwere Dürre"
                : "Severe Drought"
              : spei <= -0.8
                ? isDe
                  ? "Mäßige Trockenheit"
                  : "Moderate Aridity"
                : spei >= 0.8
                  ? isDe
                    ? "Feuchter Überschuss"
                    : "Wet Surplus"
                  : isDe
                    ? "Nahe Normal"
                    : "Near Normal";
          onHover({
            x: info.x,
            y: info.y,
            title: isDe ? "Trockenheit & Dürre (SPEI-3)" : "Aridity & Drought (SPEI-3)",
            subtitle: `${info.object.lat.toFixed(2)}°N, ${info.object.lon.toFixed(2)}°E`,
            badge: isDe ? "Klimamodell" : speiLayer.provenanceLabel,
            metrics: [
              { label: "SPEI-3 Index", value: spei.toFixed(2) },
              { label: isDe ? "Zustand" : "Regime", value: label },
            ],
          });
        },
      })
    );
  }

  // 4. Snowpack & 0°C Snowline
  const snowLayer = layers.snow_snowline;
  if (snowLayer.visible && cells.length > 0) {
    output.push(
      new PolygonLayer<ClimateGridCell>({
        id: "climate-snowpack-grid",
        data: cells,
        pickable: true,
        stroked: false,
        filled: true,
        getPolygon: (d) => cellPolygon(d, cellSize, terrainExaggeration),
        getFillColor: (d) =>
          drapedRasterActive
            ? [0, 0, 0, 0]
            : snowDepthColor(d.snow_depth_cm, snowLayer.opacity * 0.85),
        updateTriggers: {
          getFillColor: [snowLayer.opacity, drapedRasterActive],
          getPolygon: [terrainExaggeration],
        },
        onHover: (info: PickingInfo<ClimateGridCell>) => {
          if (!info.object) return onHover(null);
          onHover({
            x: info.x,
            y: info.y,
            title: isDe ? "Alpine Schneedecke (SNOWGRID)" : "Alpine Snowpack (SNOWGRID)",
            subtitle: `~${Math.round(info.object.elevation_m)} m ü. A.`,
            badge: isDe ? "Reanalyse" : snowLayer.provenanceLabel,
            metrics: [
              { label: isDe ? "Schneehöhe" : "Snow Depth", value: `${info.object.snow_depth_cm.toFixed(0)} cm` },
              {
                label: isDe ? "0 °C-Schneegrenze" : "0 °C Snowline",
                value: `${climateSurface?.snowline_0c_elevation_m ?? "—"} m`,
              },
            ],
          });
        },
      })
    );
  }

  // 5. Groundwater Bodies (WISA Aquifers) + Live 3D Well Columns
  const gwLayer = layers.groundwater;
  if (gwLayer.visible && groundwaterBodies?.features.length) {
    output.push(
      new PolygonLayer<GroundwaterBodyFeature>({
        id: "hydro-wisa-groundwater-bodies",
        data: groundwaterBodies.features,
        pickable: true,
        stroked: true,
        filled: true,
        lineWidthMinPixels: 2,
        getPolygon: (f) => f.geometry.coordinates[0],
        getFillColor: (f) =>
          f.properties.interpolation_allowed
            ? groundwaterStatusColor(f.properties.status_class, gwLayer.opacity * 0.45)
            : [148, 163, 184, Math.round(gwLayer.opacity * 55)],
        getLineColor: (f) =>
          f.properties.interpolation_allowed
            ? groundwaterStatusColor(f.properties.status_class, Math.min(1, gwLayer.opacity + 0.15))
            : [203, 213, 225, 200],
        updateTriggers: {
          getFillColor: [gwLayer.opacity],
          getLineColor: [gwLayer.opacity],
        },
        onHover: (info: PickingInfo<GroundwaterBodyFeature>) => {
          if (!info.object) return onHover(null);
          const p = info.object.properties;
          const badge = !p.interpolation_allowed
            ? isDe
              ? "Karst (keine 2D-Interp.)"
              : "Karst (No 2D Interp.)"
            : p.provenance_tier === "modeled_impact"
              ? `${isDe ? "Modell" : "Modeled"} (R²=${p.model_r2 ?? "—"})`
              : isDe
                ? "Porengrundwasser"
                : "Porous Aquifer";
          const aqType = isDe
            ? p.aquifer_type.toLowerCase() === "porous"
              ? "Porengrundwasser"
              : "Karst-/Kluftgrundwasser"
            : p.aquifer_type.toUpperCase();
          onHover({
            x: info.x,
            y: info.y,
            title: p.name,
            subtitle: `${p.bundesland} · ${aqType} (${p.area_km2} km²)`,
            badge,
            metrics: [
              { label: isDe ? "Stand" : "Status", value: statusLabel(p.status_class, isDe) },
              ...(p.mean_anomaly_cm !== null
                ? [
                    {
                      label: isDe ? "Pegel-Abweichung" : "Level Anomaly",
                      value: `${p.mean_anomaly_cm >= 0 ? "+" : ""}${p.mean_anomaly_cm.toFixed(0)} cm`,
                    },
                  ]
                : []),
              ...(isLiveMode
                ? [
                    { label: isDe ? "Live-Messstellen" : "Live Wells", value: String(p.station_count) },
                    {
                      label: isDe ? "Mittlerer Stand" : "Mean Level",
                      value:
                        p.mean_gw_level_m_asl !== null ? `${p.mean_gw_level_m_asl} m ü. A.` : "—",
                    },
                  ]
                : []),
            ],
          });
        },
      })
    );

    const gwStations = isLiveMode
      ? (stations?.features ?? []).filter((f) =>
          f.properties.parameters.includes("gw_level_m_asl")
        )
      : [];
    if (gwStations.length > 0) {
      output.push(
        new ColumnLayer<StationFeature>({
          id: "hydro-groundwater-well-columns",
          data: gwStations,
          diskResolution: 10,
          radius: 1400,
          extruded: true,
          pickable: true,
          elevationScale: 1,
          getPosition: (f) => f.geometry.coordinates,
          getElevation: (f) => {
            const level = f.properties.latest.gw_level_m_asl?.value ?? 300;
            return Math.max(1200, Math.min(12000, level * 12));
          },
          getFillColor: () => [16, 185, 129, Math.round(gwLayer.opacity * 230)],
          updateTriggers: { getFillColor: [gwLayer.opacity] },
          onHover: (info: PickingInfo<StationFeature>) => {
            if (!info.object) return onHover(null);
            const p = info.object.properties;
            const gw = p.latest.gw_level_m_asl;
            const depth = p.latest.gw_depth_m;
            onHover({
              x: info.x,
              y: info.y,
              title: p.name,
              subtitle: `${p.bundesland ?? (isDe ? "Österreich" : "Austria")} · ${p.provider}`,
              badge: isDe ? "Messstelle" : "Observed Well",
              metrics: [
                {
                  label: "Grundwasser",
                  value: gw ? `${gw.value.toFixed(2)} ${gw.unit}` : "—",
                },
                ...(depth
                  ? [
                      {
                        label: isDe ? "Flurabstand" : "Depth (Flurabstand)",
                        value: `${depth.value.toFixed(2)} m`,
                      },
                    ]
                  : []),
              ],
            });
          },
        })
      );
    }
  }

  // 6. Live Austrian River Discharge (Q m³/s), Stage (W cm) & HQ1–HQ30+ Flood Gauges
  const riverLayer = layers.river_gauges;
  if (riverLayer?.visible && riverGauges?.features.length) {
    const tierDisplay = (tier: string): string => {
      switch (tier) {
        case "low_water":
          return isDe ? "Niederwasser" : "Low Water (Niederwasser)";
        case "mean_water":
          return isDe ? "Mittelwasser" : "Mean Water (Mittelwasser)";
        case "elevated":
          return isDe ? "Erhöhter Abfluss" : "Elevated Flow";
        case "hq1_warning":
          return isDe ? "HQ1 Hochwasserwarnung" : "HQ1 Flood Warning";
        case "hq10_warning":
          return isDe ? "HQ10 Hochwasserwarnung" : "HQ10 Flood Warning";
        case "hq30_warning":
          return isDe ? "HQ30+ Extremhochwasser" : "HQ30+ Extreme Flood";
        default:
          return isDe ? "Nicht klassifiziert" : "Unclassified";
      }
    };
    const trendArrow = (trend: string): string =>
      trend === "rising"
        ? isDe
          ? "↑ Steigend"
          : "↑ Rising"
        : trend === "falling"
          ? isDe
            ? "↓ Fallend"
            : "↓ Falling"
          : isDe
            ? "→ Gleichbleibend"
            : "→ Steady";

    output.push(
      new ScatterplotLayer<RiverGaugeFeature>({
        id: "hydro-river-gauges",
        data: riverGauges.features,
        pickable: true,
        stroked: true,
        filled: true,
        radiusUnits: "pixels",
        lineWidthMinPixels: 1.75,
        getPosition: (f) => [
          f.geometry.coordinates[0],
          f.geometry.coordinates[1],
          Math.round((f.properties.elevation_m ?? 380) * terrainExaggeration),
        ],
        getRadius: (f) => {
          const isWarn =
            f.properties.flood_tier === "hq1_warning" ||
            f.properties.flood_tier === "hq10_warning" ||
            f.properties.flood_tier === "hq30_warning";
          const q = f.properties.discharge_m3s ?? 15;
          const qScale = Math.min(5, Math.max(0, Math.log10(Math.max(1, q)) * 1.4));
          return isWarn ? 8.5 + qScale * 0.5 : 5.2 + qScale;
        },
        getFillColor: (f) => riverFloodTierColor(f.properties.flood_tier, riverLayer.opacity),
        getLineColor: (f) =>
          f.properties.flood_tier === "hq1_warning" ||
          f.properties.flood_tier === "hq10_warning" ||
          f.properties.flood_tier === "hq30_warning"
            ? [255, 255, 255, 255]
            : [15, 23, 42, 230],
        updateTriggers: {
          getFillColor: [riverLayer.opacity],
          getPosition: [terrainExaggeration],
        },
        onHover: (info: PickingInfo<RiverGaugeFeature>) => {
          if (!info.object) return onHover(null);
          const p = info.object.properties;
          const metrics: Array<{ label: string; value: string }> = [];
          if (p.discharge_m3s !== null) {
            metrics.push({
              label: isDe ? "Abfluss (Q)" : "Discharge (Q)",
              value: `${p.discharge_m3s.toFixed(1)} m³/s`,
            });
          }
          if (p.river_level_cm !== null) {
            metrics.push({
              label: isDe ? "Wasserstand (W)" : "Stage (W)",
              value: `${Math.round(p.river_level_cm)} cm`,
            });
          }
          if (p.water_temp_c !== null) {
            metrics.push({
              label: isDe ? "Wassertemperatur" : "Water Temp",
              value: `${p.water_temp_c.toFixed(1)} °C`,
            });
          }
          if (p.projected_q_shift_pct !== null) {
            metrics.push({
              label: isDe ? "Abfluss-Änderung" : "Runoff Shift",
              value: `${p.projected_q_shift_pct >= 0 ? "+" : ""}${p.projected_q_shift_pct.toFixed(1)}%`,
            });
          } else {
            metrics.push({ label: "Trend", value: trendArrow(p.trend) });
          }
          if (p.hq100_m3s !== null) {
            metrics.push({
              label: isDe ? "HQ100 Referenz" : "HQ100 Ref",
              value: `${Math.round(p.hq100_m3s)} m³/s`,
            });
          }
          onHover({
            x: info.x,
            y: info.y,
            title: `${p.waterbody} — ${p.name}`,
            subtitle: `${p.bundesland} · ${p.provider}`,
            badge: tierDisplay(p.flood_tier),
            metrics,
          });
        },
      })
    );
  }

  // 7. Austrian Glaciers (GI1–GI5 multi-epoch, elevated to match 3D Alpine terrain relief)
  const glacierLayer = layers.glaciers_gi5;
  if (glacierLayer.visible && glaciers?.features.length) {
    output.push(
      new PolygonLayer<GlacierFeature>({
        id: `cryosphere-glaciers-${glaciers.epoch_year}`,
        data: glaciers.features,
        pickable: true,
        stroked: true,
        filled: true,
        lineWidthMinPixels: 2,
        getPolygon: (f) => {
          const midElev = (f.properties.min_elevation_m + f.properties.max_elevation_m) * 0.5;
          const z = Math.round(midElev * terrainExaggeration);
          return f.geometry.coordinates[0].map(([lon, lat]) => [lon, lat, z]);
        },
        getFillColor: () => [186, 230, 253, Math.round(glacierLayer.opacity * 215)],
        getLineColor: () => [56, 189, 248, 255],
        updateTriggers: {
          getFillColor: [glacierLayer.opacity],
          getPolygon: [terrainExaggeration],
        },
        onHover: (info: PickingInfo<GlacierFeature>) => {
          if (!info.object) return onHover(null);
          const p = info.object.properties;
          onHover({
            x: info.x,
            y: info.y,
            title: `${p.name} (${p.inventory_code} · ${p.epoch_year})`,
            subtitle: `${p.mountain_group} · ${p.bundesland}`,
            badge: `-${p.area_loss_pct}% ${isDe ? "ggü." : "vs"} 1969`,
            metrics: [
              { label: isDe ? "Gletscherfläche" : "Glacier Area", value: `${p.area_km2.toFixed(2)} km²` },
              { label: isDe ? "Referenz 1969" : "1969 Baseline", value: `${p.area_1969_km2.toFixed(2)} km²` },
              { label: isDe ? "Höhenbereich" : "Elevation Band", value: `${p.min_elevation_m}–${p.max_elevation_m} m` },
            ],
          });
        },
      })
    );
  }

  // 7. eBOD Soil Water Retention & Agricultural Drought Vulnerability
  const soilLayer = layers.soil_retention;
  if (soilLayer?.visible && soilRetention?.features.length) {
    output.push(
      new PolygonLayer<SoilZoneFeature>({
        id: "ebod-soil-retention-zones",
        data: soilRetention.features,
        pickable: true,
        stroked: true,
        filled: true,
        lineWidthMinPixels: 2,
        getPolygon: (f) =>
          f.geometry.coordinates[0].map(([lon, lat]) => [
            lon,
            lat,
            Math.round(420 * terrainExaggeration),
          ]),
        getFillColor: (f) =>
          soilVulnerabilityColor(f.properties.drought_vulnerability, soilLayer.opacity * 0.5),
        getLineColor: (f) =>
          soilVulnerabilityColor(
            f.properties.drought_vulnerability,
            Math.min(1, soilLayer.opacity + 0.2)
          ),
        updateTriggers: {
          getFillColor: [soilLayer.opacity],
          getLineColor: [soilLayer.opacity],
          getPolygon: [terrainExaggeration],
        },
        onHover: (info: PickingInfo<SoilZoneFeature>) => {
          if (!info.object) return onHover(null);
          const p = info.object.properties;
          onHover({
            x: info.x,
            y: info.y,
            title: isDe ? `${p.name} (eBOD Boden)` : `${p.name} (eBOD Soil)`,
            subtitle: `${p.bundesland} · ${p.dominant_soil_type}`,
            badge: `${stressTierLabel(p.drought_vulnerability, isDe)} ${isDe ? "RISIKO" : "RISK"}`,
            metrics: [
              { label: isDe ? "Feldkapazität (nFK)" : "Field Capacity (nFK)", value: `${p.nfk_mm} mm` },
              { label: isDe ? "Landbedeckung" : "Land Cover", value: p.land_cover_class },
              { label: isDe ? "Projektion SPEI-3" : "Projected SPEI-3", value: p.projected_spei_3m.toFixed(2) },
            ],
          });
        },
      })
    );
  }

  // 8. HORA Riverine Flood Risk Corridors (HQ100 return-period compression)
  const floodLayer = layers.hora_flood;
  if (floodLayer?.visible && horaFloodZones?.features.length) {
    output.push(
      new PolygonLayer<HoraFloodFeature>({
        id: "hora-flood-corridors",
        data: horaFloodZones.features,
        pickable: true,
        stroked: true,
        filled: true,
        lineWidthMinPixels: 2,
        getPolygon: (f) =>
          f.geometry.coordinates[0].map(([lon, lat]) => [
            lon,
            lat,
            Math.round(520 * terrainExaggeration),
          ]),
        getFillColor: (f) =>
          horaFloodColor(f.properties.projected_return_period_yr, floodLayer.opacity * 0.58),
        getLineColor: (f) =>
          horaFloodColor(
            f.properties.projected_return_period_yr,
            Math.min(1, floodLayer.opacity + 0.2)
          ),
        updateTriggers: {
          getFillColor: [floodLayer.opacity],
          getLineColor: [floodLayer.opacity],
          getPolygon: [terrainExaggeration],
        },
        onHover: (info: PickingInfo<HoraFloodFeature>) => {
          if (!info.object) return onHover(null);
          const p = info.object.properties;
          onHover({
            x: info.x,
            y: info.y,
            title: `${p.river_name} — ${p.region}`,
            subtitle: `${p.bundesland} · BMLUK HORA ${p.hazard_level}`,
            badge: `HQ${p.baseline_return_period_yr} → HQ${p.projected_return_period_yr}`,
            metrics: [
              {
                label: isDe ? "Wiederkehrzeit" : "Return Period Shift",
                value: isDe
                  ? `${p.baseline_return_period_yr} J. → ${p.projected_return_period_yr} J.`
                  : `${p.baseline_return_period_yr} yr → ${p.projected_return_period_yr} yr`,
              },
              {
                label: isDe ? "Starkregen-Änderung" : "Heavy Precip Shift",
                value: `${p.heavy_precip_shift_pct >= 0 ? "+" : ""}${p.heavy_precip_shift_pct.toFixed(1)}%`,
              },
            ],
          });
        },
      })
    );
  }

  // 9. Alpine Natural Hazards (EAWS Winter Avalanche 1–5 / Summer Permafrost Rockfall)
  const hazardLayer = layers.alpine_hazards;
  if (hazardLayer?.visible && alpineHazards?.features.length) {
    output.push(
      new PolygonLayer<AlpineHazardFeature>({
        id: "alpine-eaws-permafrost-hazards",
        data: alpineHazards.features,
        pickable: true,
        stroked: true,
        filled: true,
        lineWidthMinPixels: 2,
        getPolygon: (f) => {
          const z = Math.round(Math.max(1500, f.properties.critical_elevation_m * 0.72) * terrainExaggeration);
          return f.geometry.coordinates[0].map(([lon, lat]) => [lon, lat, z]);
        },
        getFillColor: (f) =>
          eawsDangerColor(f.properties.eaws_danger_level, hazardLayer.opacity * 0.52),
        getLineColor: (f) =>
          eawsDangerColor(f.properties.eaws_danger_level, Math.min(1, hazardLayer.opacity + 0.25)),
        updateTriggers: {
          getFillColor: [hazardLayer.opacity],
          getLineColor: [hazardLayer.opacity],
          getPolygon: [terrainExaggeration],
        },
        onHover: (info: PickingInfo<AlpineHazardFeature>) => {
          if (!info.object) return onHover(null);
          const p = info.object.properties;
          const isPermafrost = p.primary_mode === "permafrost_rockfall";
          onHover({
            x: info.x,
            y: info.y,
            title: p.name,
            subtitle: `${p.bundesland} · ${
              isPermafrost
                ? isDe
                  ? "Alpiner Permafrost & Steinschlag"
                  : "Alpine Permafrost & Rockfall"
                : isDe
                  ? "EAWS-Lawinenregion"
                  : "EAWS Avalanche Region"
            }`,
            badge: `${isDe ? "Stufe" : "Level"} ${p.eaws_danger_level} (${p.eaws_label})`,
            metrics: [
              {
                label: isPermafrost
                  ? isDe
                    ? "Permafrost-Tauindex"
                    : "Permafrost Thaw Index"
                  : isDe
                    ? "EAWS-Gefahrenstufe"
                    : "EAWS Danger Level",
                value: isPermafrost
                  ? `${Math.round(p.permafrost_thaw_index * 100)}%`
                  : `${p.eaws_danger_level}/5 — ${p.eaws_label}`,
              },
              {
                label: isDe ? "Kritische Höhenlage" : "Critical Altitude",
                value: `≥ ${p.critical_elevation_m} m ü. A.`,
              },
            ],
          });
        },
      })
    );
  }

  // 10. Forest Vitality & BFW PHENIPS Spruce Bark-Beetle (Ips typographus) Risk
  const forestLayer = layers.forest_vitality;
  if (forestLayer?.visible && forestVitality?.features.length) {
    output.push(
      new PolygonLayer<ForestZoneFeature>({
        id: "impact-forest-bark-beetle-zones",
        data: forestVitality.features,
        pickable: true,
        stroked: true,
        filled: true,
        lineWidthMinPixels: 2,
        getPolygon: (f) =>
          f.geometry.coordinates[0].map(([lon, lat]) => [
            lon,
            lat,
            Math.round(f.properties.mean_elevation_m * 0.72 * terrainExaggeration),
          ]),
        getFillColor: (f) =>
          forestRiskColor(f.properties.risk_tier, forestLayer.opacity * 0.56),
        getLineColor: (f) =>
          forestRiskColor(f.properties.risk_tier, Math.min(1, forestLayer.opacity + 0.25)),
        updateTriggers: {
          getFillColor: [forestLayer.opacity],
          getLineColor: [forestLayer.opacity],
          getPolygon: [terrainExaggeration],
        },
        onHover: (info: PickingInfo<ForestZoneFeature>) => {
          if (!info.object) return onHover(null);
          const p = info.object.properties;
          onHover({
            x: info.x,
            y: info.y,
            title: isDe ? `${p.name} (BFW Wald)` : `${p.name} (BFW Forest)`,
            subtitle: `${p.bundesland} · ~${p.mean_elevation_m} m · ${p.spruce_share_pct}% ${isDe ? "Fichte" : "Spruce"}`,
            badge: `${stressTierLabel(p.risk_tier, isDe)} (${p.bark_beetle_generations.toFixed(1)} ${isDe ? "Gen./J." : "gen/yr"})`,
            metrics: [
              {
                label: isDe ? "Borkenkäfer-Generationen" : "Bark-Beetle Broods",
                value: `${p.bark_beetle_generations.toFixed(2)} ${isDe ? "Gen./J." : "gen/yr"}`,
              },
              { label: isDe ? "Harz-Vitalität" : "Resin Vitality", value: `${p.drought_vitality_index}/100` },
              {
                label: isDe ? "2-Gen.-Höhengrenze" : "2-Gen Altitude Ceiling",
                value: `≤ ${p.two_gen_ceiling_m} m ü. A.`,
              },
            ],
          });
        },
      })
    );
  }

  // 11. Urban Heat Island (UHI) & Tropical Nights (3D Extruded Columns over Austrian Cities)
  const uhiLayer = layers.urban_heat;
  if (uhiLayer?.visible && urbanHeat?.features.length) {
    output.push(
      new ColumnLayer<UrbanHeatCityFeature>({
        id: "impact-urban-heat-columns",
        data: urbanHeat.features,
        diskResolution: 16,
        radius: 1800,
        extruded: true,
        pickable: true,
        elevationScale: 1,
        getPosition: (f) => f.geometry.coordinates,
        getElevation: (f) => Math.max(1400, Math.round(f.properties.tropical_nights_yr * 340)),
        getFillColor: (f) => urbanHeatColor(f.properties.stress_tier, uhiLayer.opacity * 0.78),
        updateTriggers: {
          getFillColor: [uhiLayer.opacity],
        },
        onHover: (info: PickingInfo<UrbanHeatCityFeature>) => {
          if (!info.object) return onHover(null);
          const p = info.object.properties;
          onHover({
            x: info.x,
            y: info.y,
            title: isDe ? `${p.name} — Städtische Hitzeinsel` : `${p.name} — Urban Heat Island`,
            subtitle: `${p.bundesland} · ${isDe ? "Einw." : "Pop."} ${p.population_k}k · UHI +${p.uhi_intensity_c.toFixed(1)} °C`,
            badge: `${stressTierLabel(p.stress_tier, isDe)} ${isDe ? "HITZE" : "HEAT"}`,
            metrics: [
              {
                label: isDe ? "Tropennächte (≥ 20 °C)" : "Tropical Nights (≥20 °C)",
                value: `${p.tropical_nights_yr.toFixed(1)}${isDe ? "/J." : "/yr"} (${p.delta_tropical_nights >= 0 ? "+" : ""}${p.delta_tropical_nights.toFixed(1)})`,
              },
              {
                label: isDe ? "Hitzetage (≥ 30 °C)" : "Hot Days (≥30 °C)",
                value: `${p.heatwave_days_yr.toFixed(0)} ${isDe ? "Tage/J." : "days/yr"}`,
              },
              {
                label: isDe ? "Städt. Spitzentemp." : "Urban Peak Temp",
                value: `${p.peak_urban_temp_c.toFixed(1)} °C`,
              },
            ],
          });
        },
      })
    );
  }

  // 12. Official 9-Bundesländer Regional Climate Scorecard (BEV / Statistik Austria MultiPolygons)
  const regionLayer = layers.regional_summary;
  if (regionLayer?.visible && regionalSummary?.features.length) {
    output.push(
      new GeoJsonLayer<BundeslandSummaryFeature["properties"]>({
        id: "admin-bundeslaender-climate-scorecard",
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        data: regionalSummary as any,
        pickable: true,
        stroked: true,
        filled: true,
        lineWidthMinPixels: 2,
        getFillColor: (f) =>
          regionalRiskColor(
            (f.properties as BundeslandSummaryFeature["properties"]).risk_level,
            regionLayer.opacity * 0.52
          ),
        getLineColor: () => [226, 232, 240, 235],
        updateTriggers: {
          getFillColor: [regionLayer.opacity],
        },
        onHover: (info: PickingInfo) => {
          const obj = info.object as BundeslandSummaryFeature | undefined;
          if (!obj) return onHover(null);
          const p = obj.properties;
          onHover({
            x: info.x,
            y: info.y,
            title: `${p.name} (Bundesland)`,
            subtitle: `${isDe ? "Mittl. Höhe" : "Mean Elev"} ~${p.mean_elevation_m} m ü. A. · BEV / Statistik Austria`,
            badge: `${stressTierLabel(p.risk_level, isDe)} STRESS`,
            metrics: [
              {
                label: isDe ? "Mitteltemp. (Δ 1991–2020)" : "Mean Temp (Δ 1991–2020)",
                value: `${p.mean_temp_c.toFixed(1)} °C (${p.temp_anomaly_c >= 0 ? "+" : ""}${p.temp_anomaly_c.toFixed(1)} °C)`,
              },
              {
                label: isDe ? "Niederschlag Δ / SPEI-3" : "Precip Shift / SPEI-3",
                value: `${p.precip_anomaly_pct >= 0 ? "+" : ""}${p.precip_anomaly_pct.toFixed(0)}% · ${p.mean_spei_3m.toFixed(2)}`,
              },
              ...(p.live_station_count > 0
                ? [
                    {
                      label: isDe ? "Live-Stationen / Warnungen" : "Live Stations / Flood Alerts",
                      value: `${p.live_station_count} ${isDe ? "Stationen" : "stations"} · ${p.live_river_alerts} HQ1+`,
                    },
                  ]
                : []),
            ],
          });
        },
      })
    );
  }

  // 10. Live TAWES Weather Station Markers (shown only in LIVE mode when Temp or Precip is active)
  if (isLiveMode && (tempLayer.visible || precipLayer.visible) && stations?.features.length) {
    const tawesStations = stations.features.filter((f) => f.properties.provider === "geosphere_tawes");
    const colorByPrecipOnly = precipLayer.visible && !tempLayer.visible;
    if (tawesStations.length > 0) {
      output.push(
        new ScatterplotLayer<StationFeature>({
          id: "geosphere-tawes-live-markers",
          data: tawesStations,
          pickable: true,
          radiusUnits: "pixels",
          getRadius: (f) => {
            if (colorByPrecipOnly) {
              const p = f.properties.latest.precip_mm?.value ?? 0;
              return p >= 0.2 ? 6 : 3;
            }
            return 5;
          },
          stroked: true,
          lineWidthMinPixels: 1.5,
          getPosition: (f) => [
            f.geometry.coordinates[0],
            f.geometry.coordinates[1],
            Math.round((f.properties.elevation_m ?? 400) * terrainExaggeration),
          ],
          getFillColor: (f) => {
            if (colorByPrecipOnly) {
              const p = f.properties.latest.precip_mm?.value ?? 0;
              return p >= 0.2 ? precipitationColor(p, 0.95) : [148, 163, 184, 90];
            }
            const temp = f.properties.latest.temp_air_c?.value;
            return temp !== undefined ? temperatureColor(temp, 0.95) : [226, 232, 240, 220];
          },
          getLineColor: () => [15, 23, 42, 230],
          updateTriggers: {
            getFillColor: [colorByPrecipOnly],
            getRadius: [colorByPrecipOnly],
            getPosition: [terrainExaggeration],
          },
          onHover: (info: PickingInfo<StationFeature>) => {
            if (!info.object) return onHover(null);
            const p = info.object.properties;
            const metrics: Array<{ label: string; value: string }> = [];
            if (p.latest.temp_air_c) {
              metrics.push({ label: isDe ? "Temperatur" : "Temp", value: `${p.latest.temp_air_c.value.toFixed(1)} °C` });
            }
            if (p.latest.precip_mm) {
              metrics.push({
                label: isDe ? "Niederschlag (10m)" : "Precip (10m)",
                value: `${p.latest.precip_mm.value.toFixed(1)} mm`,
              });
            }
            if (p.latest.snow_depth_cm) {
              metrics.push({ label: isDe ? "Schnee" : "Snow", value: `${p.latest.snow_depth_cm.value.toFixed(0)} cm` });
            }
            if (p.latest.wind_speed_ms) {
              metrics.push({ label: "Wind", value: `${p.latest.wind_speed_ms.value.toFixed(1)} m/s` });
            }
            onHover({
              x: info.x,
              y: info.y,
              title: p.name,
              subtitle: `${p.bundesland ?? (isDe ? "Österreich" : "Austria")} · ${p.elevation_m ? `${Math.round(p.elevation_m)} m ü. A.` : "TAWES"}`,
              badge: "GeoSphere TAWES",
              metrics: metrics.length ? metrics : [{ label: "Status", value: "Online" }],
            });
          },
        })
      );
    }
  }

  // 8. Inspected Location Glowing Pin Marker
  if (inspectTarget) {
    const z = Math.round((inspectTarget.elevationM ?? 400) * terrainExaggeration);
    output.push(
      new ScatterplotLayer<InspectTarget>({
        id: "inspect-target-pin",
        data: [inspectTarget],
        pickable: false,
        radiusUnits: "pixels",
        getRadius: 9,
        stroked: true,
        lineWidthMinPixels: 3,
        getPosition: (d) => [d.longitude, d.latitude, z],
        getFillColor: () => [56, 189, 248, 220],
        getLineColor: () => [255, 255, 255, 255],
        updateTriggers: {
          getPosition: [inspectTarget.latitude, inspectTarget.longitude, terrainExaggeration],
        },
      })
    );
  }

  return output;
}
