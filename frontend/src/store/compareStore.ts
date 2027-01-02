import { create } from "zustand";
import type { ComparePreset, CompareSummaryResponse } from "../types/compare";
import type {
  AlpineHazardCollectionResponse,
  BundeslandSummaryCollection,
  ClimateScenarioId,
  ClimateSurfaceResponse,
  EnsembleQuantile,
  ForestVitalityCollectionResponse,
  GlacierCollectionResponse,
  GroundwaterBodyFeatureCollection,
  HoraFloodCollectionResponse,
  RiverGaugeCollectionResponse,
  SeasonId,
  SoilRetentionCollectionResponse,
  UrbanHeatCollectionResponse,
} from "../types/layers";
import { LIVE_YEAR } from "./timeStore";

export const COMPARE_PRESETS: ComparePreset[] = [
  {
    id: "baseline_vs_hot2085",
    label: "1991 vs +4.0 °C (2085)",
    left: { year: 1991, scenario: "gwl_2_0", season: "annual" },
    right: { year: 2085, scenario: "gwl_4_0", season: "summer" },
  },
  {
    id: "live_vs_gwl3_2075",
    label: `Live ${LIVE_YEAR} vs +3.0 °C (2075)`,
    left: { year: LIVE_YEAR, scenario: "gwl_3_0", season: "annual" },
    right: { year: 2075, scenario: "gwl_3_0", season: "annual" },
  },
  {
    id: "winter_vs_summer_2075",
    label: "Winter DJF vs Summer JJA (2075)",
    left: { year: 2075, scenario: "gwl_3_0", season: "winter" },
    right: { year: 2075, scenario: "gwl_3_0", season: "summer" },
  },
  {
    id: "paris_vs_high_2090",
    label: "+1.5 °C Paris vs +4.0 °C (2090)",
    left: { year: 2090, scenario: "gwl_1_5", season: "annual" },
    right: { year: 2090, scenario: "gwl_4_0", season: "annual" },
  },
];

interface CompareStoreState {
  enabled: boolean;
  splitPercent: number;
  rightYear: number;
  rightScenario: ClimateScenarioId;
  rightSeason: SeasonId;
  rightQuantile: EnsembleQuantile;

  rightClimateSurface: ClimateSurfaceResponse | null;
  rightGroundwaterBodies: GroundwaterBodyFeatureCollection | null;
  rightRiverGauges: RiverGaugeCollectionResponse | null;
  rightGlaciers: GlacierCollectionResponse | null;
  rightSoilRetention: SoilRetentionCollectionResponse | null;
  rightHoraFloodZones: HoraFloodCollectionResponse | null;
  rightAlpineHazards: AlpineHazardCollectionResponse | null;
  rightForestVitality: ForestVitalityCollectionResponse | null;
  rightUrbanHeat: UrbanHeatCollectionResponse | null;
  rightRegionalSummary: BundeslandSummaryCollection | null;
  compareSummary: CompareSummaryResponse | null;

  setEnabled: (enabled: boolean) => void;
  toggleEnabled: () => void;
  setSplitPercent: (percent: number) => void;
  setRightYear: (year: number) => void;
  setRightScenario: (scenario: ClimateScenarioId) => void;
  setRightSeason: (season: SeasonId) => void;
  setRightQuantile: (quantile: EnsembleQuantile) => void;

  setRightLayerData: (payload: Partial<{
    climateSurface: ClimateSurfaceResponse;
    groundwaterBodies: GroundwaterBodyFeatureCollection;
    riverGauges: RiverGaugeCollectionResponse;
    glaciers: GlacierCollectionResponse;
    soilRetention: SoilRetentionCollectionResponse;
    horaFloodZones: HoraFloodCollectionResponse;
    alpineHazards: AlpineHazardCollectionResponse;
    forestVitality: ForestVitalityCollectionResponse;
    urbanHeat: UrbanHeatCollectionResponse;
    regionalSummary: BundeslandSummaryCollection;
    compareSummary: CompareSummaryResponse;
  }>) => void;
}

export const useCompareStore = create<CompareStoreState>((set) => ({
  enabled: false,
  splitPercent: 50,
  rightYear: 2085,
  rightScenario: "gwl_4_0",
  rightSeason: "summer",
  rightQuantile: "p50",

  rightClimateSurface: null,
  rightGroundwaterBodies: null,
  rightRiverGauges: null,
  rightGlaciers: null,
  rightSoilRetention: null,
  rightHoraFloodZones: null,
  rightAlpineHazards: null,
  rightForestVitality: null,
  rightUrbanHeat: null,
  rightRegionalSummary: null,
  compareSummary: null,

  setEnabled: (enabled) => set({ enabled }),
  toggleEnabled: () => set((s) => ({ enabled: !s.enabled })),
  setSplitPercent: (percent) =>
    set({ splitPercent: Math.max(10, Math.min(90, Number(percent.toFixed(1)))) }),
  setRightYear: (year) => set({ rightYear: Math.max(1961, Math.min(2100, Math.round(year))) }),
  setRightScenario: (rightScenario) => set({ rightScenario }),
  setRightSeason: (rightSeason) => set({ rightSeason }),
  setRightQuantile: (rightQuantile) => set({ rightQuantile }),

  setRightLayerData: (payload) =>
    set((state) => ({
      rightClimateSurface:
        payload.climateSurface !== undefined ? payload.climateSurface : state.rightClimateSurface,
      rightGroundwaterBodies:
        payload.groundwaterBodies !== undefined
          ? payload.groundwaterBodies
          : state.rightGroundwaterBodies,
      rightRiverGauges:
        payload.riverGauges !== undefined ? payload.riverGauges : state.rightRiverGauges,
      rightGlaciers: payload.glaciers !== undefined ? payload.glaciers : state.rightGlaciers,
      rightSoilRetention:
        payload.soilRetention !== undefined ? payload.soilRetention : state.rightSoilRetention,
      rightHoraFloodZones:
        payload.horaFloodZones !== undefined ? payload.horaFloodZones : state.rightHoraFloodZones,
      rightAlpineHazards:
        payload.alpineHazards !== undefined ? payload.alpineHazards : state.rightAlpineHazards,
      rightForestVitality:
        payload.forestVitality !== undefined ? payload.forestVitality : state.rightForestVitality,
      rightUrbanHeat: payload.urbanHeat !== undefined ? payload.urbanHeat : state.rightUrbanHeat,
      rightRegionalSummary:
        payload.regionalSummary !== undefined
          ? payload.regionalSummary
          : state.rightRegionalSummary,
      compareSummary:
        payload.compareSummary !== undefined ? payload.compareSummary : state.compareSummary,
    })),
}));
