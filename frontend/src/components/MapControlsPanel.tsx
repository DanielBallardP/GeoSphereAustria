import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Compass,
  Info,
  Layers,
  Map as MapIcon,
  Mountain,
  RefreshCw,
  Sliders,
} from "lucide-react";
import { useState } from "react";
import { AUSTRIA_CAMERA_PRESETS } from "../data/austriaData";
import { LAYER_CITIZEN_INFO, UI_STRINGS } from "../i18n/translations";
import { LAYER_ORDER, useLayerStore } from "../store/layerStore";
import { useMapStore } from "../store/mapStore";
import { usePreferencesStore } from "../store/preferencesStore";
import { getTimeMode, useTimeStore } from "../store/timeStore";
import type { ClimateLayerId, DataHonestyTier } from "../types/layers";

const DATA_TIER_BADGE_STYLE: Record<DataHonestyTier, string> = {
  live_observed: "border-emerald-500/40 bg-emerald-500/15 text-emerald-300",
  official_geodata: "border-sky-500/40 bg-sky-500/15 text-sky-300",
  simplified_model: "border-amber-500/40 bg-amber-500/15 text-amber-300",
};

const GLACIER_EPOCH_OPTIONS = [1969, 1998, 2006, 2015, 2023];

interface MapControlsPanelProps {
  onRefreshLive: () => void;
  isMobile?: boolean;
}

export function MapControlsPanel({ onRefreshLive, isMobile = false }: MapControlsPanelProps) {
  const [collapsed, setCollapsed] = useState<boolean>(() => isMobile);
  const [hoveredLayer, setHoveredLayer] = useState<{ id: ClimateLayerId; top: number } | null>(
    null
  );

  const language = usePreferencesStore((s) => s.language);
  const t = UI_STRINGS[language];
  const layerGuide = LAYER_CITIZEN_INFO[language];

  const mapConfig = useMapStore((s) => s.mapConfig);
  const basemapId = useMapStore((s) => s.basemapId);
  const terrain3D = useMapStore((s) => s.terrain3D);
  const exaggeration = useMapStore((s) => s.exaggeration);
  const showOverlayLabels = useMapStore((s) => s.showOverlayLabels);
  const showBorders = useMapStore((s) => s.showBorders);
  const showAdminBorders = useMapStore((s) => s.showAdminBorders);
  const activePresetId = useMapStore((s) => s.activePresetId);

  const setBasemapId = useMapStore((s) => s.setBasemapId);
  const setTerrain3D = useMapStore((s) => s.setTerrain3D);
  const setExaggeration = useMapStore((s) => s.setExaggeration);
  const setShowOverlayLabels = useMapStore((s) => s.setShowOverlayLabels);
  const setShowBorders = useMapStore((s) => s.setShowBorders);
  const setShowAdminBorders = useMapStore((s) => s.setShowAdminBorders);
  const flyTo = useMapStore((s) => s.flyTo);

  const layers = useLayerStore((s) => s.layers);
  const syncingLive = useLayerStore((s) => s.syncingLive);
  const stations = useLayerStore((s) => s.stations);
  const toggleLayer = useLayerStore((s) => s.toggleLayer);
  const setLayerOpacity = useLayerStore((s) => s.setLayerOpacity);

  const liveYear = useTimeStore((s) => s.liveYear);
  const year = useTimeStore((s) => s.year);
  const setYear = useTimeStore((s) => s.setYear);
  const timeMode = getTimeMode(year, liveYear);

  const effectiveTier = (tier: DataHonestyTier): DataHonestyTier =>
    timeMode === "projection" && tier === "live_observed" ? "simplified_model" : tier;

  const activeBasemap = mapConfig.basemaps.find((b) => b.id === basemapId);
  const activeTerrain =
    mapConfig.terrain_providers.find((t) => t.is_default) ?? mapConfig.terrain_providers[0];

  if (collapsed) {
    return (
      <button
        type="button"
        onClick={() => setCollapsed(false)}
        aria-label="Expand map controls"
        className="pointer-events-auto flex items-center gap-2 rounded-xl border border-slate-700/80 bg-slate-900/90 px-3 py-2 text-xs font-medium text-slate-200 shadow-xl backdrop-blur hover:bg-slate-800"
      >
        <Sliders className="h-4 w-4 text-sky-400" />
        {t.controls}
        <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
      </button>
    );
  }

  const hoveredInfo = hoveredLayer ? layerGuide[hoveredLayer.id] : null;
  const hoveredMeta = hoveredLayer ? layers[hoveredLayer.id] : null;
  const estimatedPopoverHeight = hoveredInfo?.hazardDisclaimer ? 430 : 365;
  const maxPopoverTop =
    (typeof window !== "undefined" ? window.innerHeight : 900) - 165 - estimatedPopoverHeight;
  const popoverTop = hoveredLayer
    ? Math.max(82, Math.min(Math.max(82, maxPopoverTop), hoveredLayer.top))
    : 82;

  return (
    <>
      <aside
        aria-label="3D Terrain and Climate Layer Controls"
        className={`pointer-events-auto flex flex-col overflow-hidden rounded-2xl border border-slate-700/80 bg-slate-900/94 shadow-2xl backdrop-blur-md ${
          isMobile
            ? "fixed inset-x-2.5 bottom-12 z-40 max-h-[58vh]"
            : "max-h-[calc(100vh-8.5rem)] w-80"
        }`}
      >
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
          <div className="flex items-center gap-2">
            <Sliders className="h-4 w-4 text-sky-400" />
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
              {t.controlsHeader}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              setHoveredLayer(null);
              setCollapsed(true);
            }}
            aria-label="Collapse map controls"
            className="rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
        </div>

        <div
          className="flex-1 space-y-5 overflow-y-auto px-4 py-4"
          onScroll={() => setHoveredLayer(null)}
        >
          {/* Live Climate & Hydrography Layers (GPU deck.gl) */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                <Layers className="h-3.5 w-3.5 text-sky-400" />
                {t.overlaysHeading}
              </span>
              <button
                type="button"
                onClick={onRefreshLive}
                disabled={syncingLive}
                title={t.refresh}
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2 py-1 text-[10px] font-medium text-emerald-300 transition hover:bg-emerald-500/25 disabled:opacity-50"
              >
                <RefreshCw className={`h-3 w-3 ${syncingLive ? "animate-spin" : ""}`} />
                {syncingLive ? t.syncingShort : t.refresh}
              </button>
            </div>

            {stations && stations.total > 0 && (
              <p className="text-[10px] text-emerald-300/90">
                {t.liveStationsNote(stations.total)}
              </p>
            )}

            {/* 3-Tier Honest Provenance Legend */}
            <div
              data-testid="provenance-tier-legend"
              className="flex flex-wrap items-center gap-x-2.5 gap-y-1 rounded-lg border border-slate-800 bg-slate-950/50 px-2 py-1 text-[9px] text-slate-400"
            >
              <span className="inline-flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                {t.dataTierLabels.live_observed.short}
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-sky-400" />
                {t.dataTierLabels.official_geodata.short}
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                {t.dataTierLabels.simplified_model.short}
              </span>
            </div>

            <div className="space-y-2">
              {LAYER_ORDER.map((id) => {
                const layer = layers[id];
                const info = layerGuide[id];
                const tier = effectiveTier(layer.dataTier);
                return (
                  <div
                    key={id}
                    data-testid={`layer-option-${id}`}
                    onMouseEnter={(e) => {
                      const rect = e.currentTarget.getBoundingClientRect();
                      setHoveredLayer({ id, top: rect.top });
                    }}
                    onMouseLeave={() =>
                      setHoveredLayer((prev) => (prev?.id === id ? null : prev))
                    }
                    className={`rounded-xl border p-2.5 transition ${
                      layer.visible
                        ? "border-sky-500/50 bg-sky-500/10"
                        : "border-slate-800 bg-slate-950/50 hover:border-slate-600"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-xs font-medium text-slate-100">
                        <input
                          type="checkbox"
                          checked={layer.visible}
                          onChange={() => toggleLayer(id)}
                          className="h-3.5 w-3.5 shrink-0 accent-sky-400"
                        />
                        <span className="leading-snug">{info.title}</span>
                      </label>
                      <div className="flex shrink-0 items-center gap-1">
                        <span
                          className={`rounded-full border px-1.5 py-0.5 text-[9px] font-medium ${DATA_TIER_BADGE_STYLE[tier]}`}
                        >
                          {t.dataTierLabels[tier].short}
                        </span>
                        <span
                          aria-hidden="true"
                          className="text-slate-400 transition hover:text-sky-300"
                        >
                          <Info className="h-3.5 w-3.5" />
                        </span>
                      </div>
                    </div>

                    {layer.visible && (
                      <div className="mt-2 space-y-2 border-t border-slate-800/80 pt-2">
                        <div className="flex items-center gap-2 text-[10px] text-slate-400">
                          <span className="w-14">{t.opacity}</span>
                          <input
                            type="range"
                            aria-label={`${info.shortTitle} opacity`}
                            min={0.15}
                            max={1.0}
                            step={0.05}
                            value={layer.opacity}
                            onChange={(e) => setLayerOpacity(id, Number(e.target.value))}
                            className="flex-1 accent-sky-400"
                          />
                          <span className="w-8 text-right font-mono">
                            {Math.round(layer.opacity * 100)}%
                          </span>
                        </div>

                        {id === "glaciers_gi5" && (
                          <div className="space-y-1">
                            <div className="text-[10px] text-slate-400">
                              {t.glacierEpochLabel}
                            </div>
                            <div className="grid grid-cols-5 gap-1">
                              {GLACIER_EPOCH_OPTIONS.map((epoch) => (
                                <button
                                  key={epoch}
                                  type="button"
                                  onClick={() => setYear(epoch)}
                                  className={`rounded-md py-1 font-mono text-[10px] font-medium transition ${
                                    year === epoch
                                      ? "bg-sky-400 text-slate-950"
                                      : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                                  }`}
                                >
                                  {epoch}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Basemap Switcher */}
          <section className="border-t border-slate-800/80 pt-4">
            <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              <MapIcon className="h-3.5 w-3.5 text-sky-400" />
              {t.basemapHeading}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {mapConfig.basemaps.map((bm) => {
                const selected = bm.id === basemapId;
                return (
                  <button
                    key={bm.id}
                    type="button"
                    onClick={() => setBasemapId(bm.id)}
                    aria-pressed={selected}
                    className={`rounded-xl border px-2 py-1.5 text-left transition ${
                      selected
                        ? "border-sky-400/70 bg-sky-500/15 text-white"
                        : "border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-600"
                    }`}
                  >
                    <div className="text-[10px] font-medium leading-tight">{bm.name}</div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 3D Terrain & Exaggeration */}
          <section className="space-y-3 border-t border-slate-800/80 pt-4">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                <Mountain className="h-3.5 w-3.5 text-emerald-400" />
                {t.reliefHeading}
              </span>
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-200">
                <input
                  type="checkbox"
                  checked={terrain3D}
                  onChange={(e) => setTerrain3D(e.target.checked)}
                  className="h-3.5 w-3.5 accent-sky-400"
                />
                {t.enabled}
              </label>
            </div>
            {activeTerrain && (
              <div className="text-[10px] text-slate-400">
                DEM: <span className="text-slate-200">{activeTerrain.name}</span>
              </div>
            )}

            <div>
              <div className="mb-1 flex items-center justify-between text-[11px] text-slate-300">
                <label htmlFor="terrain-exaggeration">{t.elevationExaggeration}</label>
                <span className="font-mono text-sky-300">{exaggeration.toFixed(1)}x</span>
              </div>
              <input
                id="terrain-exaggeration"
                type="range"
                min={0.5}
                max={3.0}
                step={0.1}
                disabled={!terrain3D}
                value={exaggeration}
                onChange={(e) => setExaggeration(Number(e.target.value))}
                className="w-full accent-sky-400 disabled:opacity-40"
              />
            </div>

            <div className="space-y-2 pt-1">
              <label className="flex cursor-pointer items-center justify-between text-xs text-slate-300">
                <span>{t.austriaBorderMask}</span>
                <input
                  type="checkbox"
                  checked={showBorders}
                  onChange={(e) => setShowBorders(e.target.checked)}
                  className="h-3.5 w-3.5 accent-sky-400"
                />
              </label>

              <label className="flex cursor-pointer items-center justify-between text-xs text-slate-300">
                <span>{t.adminBordersToggle}</span>
                <input
                  type="checkbox"
                  checked={showAdminBorders}
                  onChange={(e) => setShowAdminBorders(e.target.checked)}
                  className="h-3.5 w-3.5 accent-sky-400"
                />
              </label>

              <label
                className={`flex items-center justify-between text-xs ${
                  activeBasemap?.supports_overlay_labels
                    ? "cursor-pointer text-slate-300"
                    : "cursor-not-allowed text-slate-500"
                }`}
              >
                <span>{t.overlayLabelsToggle}</span>
                <input
                  type="checkbox"
                  disabled={!activeBasemap?.supports_overlay_labels}
                  checked={showOverlayLabels}
                  onChange={(e) => setShowOverlayLabels(e.target.checked)}
                  className="h-3.5 w-3.5 accent-sky-400 disabled:opacity-40"
                />
              </label>
            </div>
          </section>

          {/* Curated 3D Camera Presets */}
          <section className="space-y-2 border-t border-slate-800/80 pt-4">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              <Compass className="h-3.5 w-3.5 text-amber-400" />
              {t.viewpointsHeading}
            </div>
            <div className="space-y-1.5">
              {AUSTRIA_CAMERA_PRESETS.map((preset) => {
                const active = activePresetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() =>
                      flyTo(
                        {
                          longitude: preset.longitude,
                          latitude: preset.latitude,
                          zoom: preset.zoom,
                          pitch: preset.pitch,
                          bearing: preset.bearing,
                        },
                        preset.id
                      )
                    }
                    className={`w-full rounded-xl border px-3 py-2 text-left transition ${
                      active
                        ? "border-amber-400/60 bg-amber-500/15 text-white"
                        : "border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-600"
                    }`}
                  >
                    <div className="text-xs font-medium">
                      {language === "de" ? (preset.labelDe ?? preset.label) : preset.label}
                    </div>
                    <div className="text-[10px] text-slate-400">
                      {language === "de" ? (preset.subtitleDe ?? preset.subtitle) : preset.subtitle}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      </aside>

      {/* Citizen-Friendly Floating Layer Info Card (desktop only — avoids narrow phone overflow) */}
      {!isMobile && hoveredInfo && hoveredMeta && (
        <div
          role="tooltip"
          data-testid="layer-info-popover"
          style={{ top: popoverTop }}
          className="pointer-events-none fixed left-[21.25rem] z-40 w-80 rounded-2xl border border-sky-500/50 bg-slate-900/95 p-3.5 shadow-2xl backdrop-blur-md"
        >
          <div className="flex items-start justify-between gap-2">
            <h3 className="text-xs font-semibold leading-snug text-white">{hoveredInfo.title}</h3>
            <span
              className={`shrink-0 rounded-full border px-2 py-0.5 text-[9px] font-medium ${DATA_TIER_BADGE_STYLE[effectiveTier(hoveredMeta.dataTier)]}`}
            >
              {t.dataTierLabels[effectiveTier(hoveredMeta.dataTier)].full}
            </span>
          </div>

          <div
            className="mt-2 h-1.5 w-full rounded-full border border-slate-700/80"
            style={{ background: hoveredMeta.legendGradient }}
          />

          <div className="mt-2.5 space-y-2 text-[11px] leading-relaxed">
            <div>
              <div className="text-[9px] font-semibold uppercase tracking-wider text-sky-400">
                {t.whatShows}
              </div>
              <p className="text-slate-200">{hoveredInfo.what}</p>
            </div>

            <div>
              <div className="text-[9px] font-semibold uppercase tracking-wider text-emerald-400">
                {t.whyMatters}
              </div>
              <p className="text-slate-300">{hoveredInfo.why}</p>
            </div>

            <div>
              <div className="text-[9px] font-semibold uppercase tracking-wider text-amber-400">
                {t.howToRead}
              </div>
              <p className="text-slate-300">{hoveredInfo.howToRead}</p>
            </div>

            {hoveredInfo.hazardDisclaimer && (
              <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-2 text-[10px] text-amber-200">
                <div className="flex items-start gap-1.5">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                  <span>{hoveredInfo.hazardDisclaimer.text}</span>
                </div>
              </div>
            )}

            <div className="border-t border-slate-800 pt-1.5 text-[10px] text-slate-400">
              <span className="font-semibold text-slate-300">{t.dataSourceLabel}:</span>{" "}
              {hoveredInfo.source}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
