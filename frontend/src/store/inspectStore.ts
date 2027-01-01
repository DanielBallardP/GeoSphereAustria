import { create } from "zustand";
import type { InspectResponse, InspectTarget, TrajectoryMetricId } from "../types/inspect";

interface InspectStoreState {
  target: InspectTarget | null;
  data: InspectResponse | null;
  loading: boolean;
  error: string | null;
  activeMetric: TrajectoryMetricId;

  setTarget: (target: InspectTarget | null) => void;
  setData: (data: InspectResponse | null) => void;
  setLoading: (loading: boolean) => void;
  setError: (error: string | null) => void;
  setActiveMetric: (metric: TrajectoryMetricId) => void;
  closeInspector: () => void;
}

export const useInspectStore = create<InspectStoreState>((set) => ({
  target: null,
  data: null,
  loading: false,
  error: null,
  activeMetric: "temperature_c",

  setTarget: (target) => set({ target, error: null }),
  setData: (data) => set({ data }),
  setLoading: (loading) => set({ loading }),
  setError: (error) => set({ error }),
  setActiveMetric: (activeMetric) => set({ activeMetric }),
  closeInspector: () => set({ target: null, data: null, loading: false, error: null }),
}));
