import { create } from "zustand";
import type {
  ClimateScenarioId,
  EnsembleQuantile,
  ScenariosCatalogResponse,
  SeasonId,
  TimeMode,
} from "../types/layers";

export const HISTORICAL_MIN_YEAR = 1961;
export const PROJECTION_MAX_YEAR = 2100;
export const LIVE_YEAR = Math.max(2026, Math.min(PROJECTION_MAX_YEAR - 1, new Date().getFullYear()));

export function getTimeMode(year: number, liveYear: number = LIVE_YEAR): TimeMode {
  if (year === liveYear) return "live";
  return year < liveYear ? "historical" : "projection";
}

interface TimeStoreState {
  liveYear: number;
  year: number;
  scenario: ClimateScenarioId;
  season: SeasonId;
  quantile: EnsembleQuantile;
  deltaMode: boolean;
  isPlaying: boolean;
  playSpeed: 1 | 2 | 4;
  catalog: ScenariosCatalogResponse | null;

  setYear: (year: number) => void;
  snapToLive: () => void;
  setScenario: (scenario: ClimateScenarioId) => void;
  setSeason: (season: SeasonId) => void;
  setQuantile: (quantile: EnsembleQuantile) => void;
  setDeltaMode: (enabled: boolean) => void;
  toggleDeltaMode: () => void;
  setIsPlaying: (playing: boolean) => void;
  togglePlay: () => void;
  cyclePlaySpeed: () => void;
  stepYear: () => void;
  setCatalog: (catalog: ScenariosCatalogResponse) => void;
}

export const useTimeStore = create<TimeStoreState>((set) => ({
  liveYear: LIVE_YEAR,
  year: LIVE_YEAR,
  scenario: "gwl_3_0",
  season: "annual",
  quantile: "p50",
  deltaMode: false,
  isPlaying: false,
  playSpeed: 1,
  catalog: null,

  setYear: (year) =>
    set({
      year: Math.max(HISTORICAL_MIN_YEAR, Math.min(PROJECTION_MAX_YEAR, Math.round(year))),
    }),
  snapToLive: () => set((state) => ({ year: state.liveYear, isPlaying: false })),
  setScenario: (scenario) =>
    set((state) => ({
      scenario,
      // If user clicks a future warming scenario while on LIVE, jump cleanly to 2075 to show impact
      year: state.year <= state.liveYear ? 2075 : state.year,
    })),
  setSeason: (season) => set({ season }),
  setQuantile: (quantile) => set({ quantile }),
  setDeltaMode: (deltaMode) => set({ deltaMode }),
  toggleDeltaMode: () => set((state) => ({ deltaMode: !state.deltaMode })),
  setIsPlaying: (isPlaying) => set({ isPlaying }),
  togglePlay: () =>
    set((state) => ({
      isPlaying: !state.isPlaying,
      year: !state.isPlaying && state.year >= PROJECTION_MAX_YEAR ? HISTORICAL_MIN_YEAR : state.year,
    })),
  cyclePlaySpeed: () =>
    set((state) => ({
      playSpeed: state.playSpeed === 1 ? 2 : state.playSpeed === 2 ? 4 : 1,
    })),
  stepYear: () =>
    set((state) => {
      const next = state.year + state.playSpeed * 2;
      if (next >= PROJECTION_MAX_YEAR) {
        return { year: PROJECTION_MAX_YEAR, isPlaying: false };
      }
      return { year: next };
    }),
  setCatalog: (catalog) =>
    set((state) => {
      const nextLive =
        typeof catalog.live_year === "number" && catalog.live_year >= 2026
          ? catalog.live_year
          : state.liveYear;
      const wasAtLive = state.year === state.liveYear;
      return {
        catalog,
        liveYear: nextLive,
        year: wasAtLive ? nextLive : state.year,
      };
    }),
}));
