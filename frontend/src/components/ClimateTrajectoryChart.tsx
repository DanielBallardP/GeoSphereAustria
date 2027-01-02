import { LineChart } from "echarts/charts";
import {
  GridComponent,
  LegendComponent,
  MarkLineComponent,
  TooltipComponent,
} from "echarts/components";
import * as echarts from "echarts/core";
import { CanvasRenderer } from "echarts/renderers";
import { useEffect, useRef } from "react";
import { UI_STRINGS } from "../i18n/translations";
import { usePreferencesStore } from "../store/preferencesStore";
import type { MultiScenarioPoint, TrajectoryMetricId } from "../types/inspect";
import type { ClimateScenarioId } from "../types/layers";

echarts.use([
  LineChart,
  GridComponent,
  TooltipComponent,
  LegendComponent,
  MarkLineComponent,
  CanvasRenderer,
]);

interface ClimateTrajectoryChartProps {
  points: MultiScenarioPoint[];
  metric: TrajectoryMetricId;
  activeYear: number;
  activeScenario: ClimateScenarioId;
}

const METRIC_UNITS: Record<TrajectoryMetricId, string> = {
  temperature_c: "°C",
  spei_3m: "SPEI",
  precip_anomaly_pct: "%",
};

const SCENARIO_COLORS: Record<ClimateScenarioId, string> = {
  gwl_1_5: "#10b981",
  gwl_2_0: "#38bdf8",
  gwl_3_0: "#f59e0b",
  gwl_4_0: "#e11d48",
};

export function ClimateTrajectoryChart({
  points,
  metric,
  activeYear,
  activeScenario,
}: ClimateTrajectoryChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<echarts.ECharts | null>(null);
  const theme = usePreferencesStore((s) => s.theme);
  const language = usePreferencesStore((s) => s.language);
  const histLabel = UI_STRINGS[language].historicalSeries;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const instance = echarts.init(el, undefined, { renderer: "canvas" });
    chartRef.current = instance;

    const observer =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => instance.resize())
        : null;
    observer?.observe(el);

    return () => {
      observer?.disconnect();
      instance.dispose();
      chartRef.current = null;
    };
  }, []);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || points.length === 0) return;

    const unit = METRIC_UNITS[metric];
    const years = points.map((p) => String(p.year));
    const nearestYearLabel = String(
      points.reduce((best, p) =>
        Math.abs(p.year - activeYear) < Math.abs(best.year - activeYear) ? p : best
      ).year
    );

    // Build P10-P90 confidence ribbon using stacked invisible base + band delta
    const bandBase = points.map((p) => (p.selected_p10 !== null ? p.selected_p10 : null));
    const bandHeight = points.map((p) =>
      p.selected_p10 !== null && p.selected_p90 !== null
        ? Number((p.selected_p90 - p.selected_p10).toFixed(2))
        : null
    );
    const activeColor = SCENARIO_COLORS[activeScenario];
    const isLight = theme === "light";

    const option: echarts.EChartsCoreOption = {
      animation: false,
      backgroundColor: "transparent",
      grid: { top: 36, right: 10, bottom: 22, left: 42 },
      tooltip: {
        trigger: "axis",
        backgroundColor: isLight ? "rgba(255, 255, 255, 0.96)" : "rgba(2, 6, 23, 0.94)",
        borderColor: isLight ? "#cbd5e1" : "#334155",
        textStyle: { color: isLight ? "#0f172a" : "#e2e8f0", fontSize: 11 },
      },
      legend: {
        top: 0,
        itemGap: 6,
        textStyle: { color: isLight ? "#475569" : "#94a3b8", fontSize: 9 },
        itemWidth: 10,
        itemHeight: 5,
        data: [histLabel, "+1.5 °C", "+2.0 °C", "+3.0 °C", "+4.0 °C"],
      },
      xAxis: {
        type: "category",
        data: years,
        axisLine: { lineStyle: { color: isLight ? "#cbd5e1" : "#334155" } },
        axisLabel: { color: isLight ? "#475569" : "#94a3b8", fontSize: 10 },
      },
      yAxis: {
        type: "value",
        scale: true,
        axisLabel: {
          color: isLight ? "#475569" : "#94a3b8",
          fontSize: 10,
          formatter: (val: number) => `${val}${unit === "SPEI" ? "" : unit}`,
        },
        splitLine: {
          lineStyle: { color: isLight ? "rgba(148, 163, 184, 0.35)" : "rgba(51, 65, 85, 0.45)" },
        },
      },
      series: [
        {
          name: "P10 Base",
          type: "line",
          data: bandBase,
          stack: "confidence",
          symbol: "none",
          lineStyle: { opacity: 0 },
          silent: true,
          tooltip: { show: false },
        },
        {
          name: "P10–P90 Band",
          type: "line",
          data: bandHeight,
          stack: "confidence",
          symbol: "none",
          lineStyle: { opacity: 0 },
          areaStyle: { color: activeColor, opacity: 0.16 },
          silent: true,
          tooltip: { show: false },
        },
        {
          name: histLabel,
          type: "line",
          data: points.map((p) => p.historical),
          symbol: "none",
          lineStyle: { color: isLight ? "#0f172a" : "#e2e8f0", width: 2 },
          markLine: {
            silent: true,
            symbol: "none",
            lineStyle: { color: isLight ? "#0284c7" : "#38bdf8", type: "dashed", width: 1.5 },
            label: { show: false },
            data: [{ xAxis: nearestYearLabel }],
          },
        },
        {
          name: "+1.5 °C",
          type: "line",
          data: points.map((p) => p.gwl_1_5),
          symbol: "none",
          lineStyle: {
            color: SCENARIO_COLORS.gwl_1_5,
            width: activeScenario === "gwl_1_5" ? 2.5 : 1.2,
            type: activeScenario === "gwl_1_5" ? "solid" : "dashed",
          },
        },
        {
          name: "+2.0 °C",
          type: "line",
          data: points.map((p) => p.gwl_2_0),
          symbol: "none",
          lineStyle: {
            color: SCENARIO_COLORS.gwl_2_0,
            width: activeScenario === "gwl_2_0" ? 2.5 : 1.2,
            type: activeScenario === "gwl_2_0" ? "solid" : "dashed",
          },
        },
        {
          name: "+3.0 °C",
          type: "line",
          data: points.map((p) => p.gwl_3_0),
          symbol: "none",
          lineStyle: {
            color: SCENARIO_COLORS.gwl_3_0,
            width: activeScenario === "gwl_3_0" ? 2.5 : 1.2,
            type: activeScenario === "gwl_3_0" ? "solid" : "dashed",
          },
        },
        {
          name: "+4.0 °C",
          type: "line",
          data: points.map((p) => p.gwl_4_0),
          symbol: "none",
          lineStyle: {
            color: SCENARIO_COLORS.gwl_4_0,
            width: activeScenario === "gwl_4_0" ? 2.5 : 1.2,
            type: activeScenario === "gwl_4_0" ? "solid" : "dashed",
          },
        },
      ],
    };

    chart.setOption(option, true);
  }, [points, metric, activeYear, activeScenario, theme, histLabel]);

  return (
    <div
      ref={containerRef}
      data-testid="climate-trajectory-chart"
      className="h-48 w-full"
      aria-label="1961 to 2100 multi-scenario climate trajectory chart"
    />
  );
}
