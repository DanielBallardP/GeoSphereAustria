import {
  ChevronLeft,
  ChevronRight,
  Compass,
  Layers,
  Map as MapIcon,
  Mountain,
  Sliders,
} from "lucide-react";
import { useState } from "react";
import { AUSTRIA_CAMERA_PRESETS } from "../data/austriaData";
import { useMapStore } from "../store/mapStore";

export function MapControlsPanel() {
  const [collapsed, setCollapsed] = useState(false);

  const mapConfig = useMapStore((s) => s.mapConfig);
  const basemapId = useMapStore((s) => s.basemapId);
  const terrain3D = useMapStore((s) => s.terrain3D);
  const exaggeration = useMapStore((s) => s.exaggeration);
  const showOverlayLabels = useMapStore((s) => s.showOverlayLabels);
  const showBorders = useMapStore((s) => s.showBorders);
  const activePresetId = useMapStore((s) => s.activePresetId);
  const layerSlots = useMapStore((s) => s.layerSlots);

  const setBasemapId = useMapStore((s) => s.setBasemapId);
  const setTerrain3D = useMapStore((s) => s.setTerrain3D);
  const setExaggeration = useMapStore((s) => s.setExaggeration);
  const setShowOverlayLabels = useMapStore((s) => s.setShowOverlayLabels);
  const setShowBorders = useMapStore((s) => s.setShowBorders);
  const flyTo = useMapStore((s) => s.flyTo);

  const activeBasemap = mapConfig.basemaps.find((b) => b.id === basemapId);

  if (collapsed) {
    return (
      <button
        type="button"
        onClick={() => setCollapsed(false)}
        aria-label="Expand map controls"
        className="pointer-events-auto flex items-center gap-2 rounded-xl border border-slate-700/80 bg-slate-900/90 px-3 py-2 text-xs font-medium text-slate-200 shadow-xl backdrop-blur hover:bg-slate-800"
      >
        <Sliders className="h-4 w-4 text-sky-400" />
        Controls
        <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
      </button>
    );
  }

  return (
    <aside
      aria-label="3D Terrain and Basemap Controls"
      className="pointer-events-auto flex max-h-[calc(100vh-8.5rem)] w-72 flex-col overflow-hidden rounded-2xl border border-slate-700/80 bg-slate-900/90 shadow-2xl backdrop-blur-md"
    >
      <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
        <div className="flex items-center gap-2">
          <Sliders className="h-4 w-4 text-sky-400" />
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
            Terrain &amp; Layers
          </h2>
        </div>
        <button
          type="button"
          onClick={() => setCollapsed(true)}
          aria-label="Collapse map controls"
          className="rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4">
        {/* Basemap Switcher */}
        <section>
          <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            <MapIcon className="h-3.5 w-3.5 text-sky-400" />
            Austrian Basemap (basemap.at)
          </div>
          <div className="grid grid-cols-1 gap-1.5">
            {mapConfig.basemaps.map((bm) => {
              const selected = bm.id === basemapId;
              return (
                <button
                  key={bm.id}
                  type="button"
                  onClick={() => setBasemapId(bm.id)}
                  aria-pressed={selected}
                  className={`rounded-xl border px-3 py-2 text-left transition ${
                    selected
                      ? "border-sky-400/70 bg-sky-500/15 text-white"
                      : "border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-600"
                  }`}
                >
                  <div className="text-xs font-medium">{bm.name}</div>
                  <div className="mt-0.5 text-[10px] leading-snug text-slate-400">
                    {bm.description}
                  </div>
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
              3D Alpine Relief
            </span>
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-200">
              <input
                type="checkbox"
                checked={terrain3D}
                onChange={(e) => setTerrain3D(e.target.checked)}
                className="h-3.5 w-3.5 accent-sky-400"
              />
              Enabled
            </label>
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between text-[11px] text-slate-300">
              <label htmlFor="terrain-exaggeration">Elevation Exaggeration</label>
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
              <span>Austrian Border &amp; Focus Mask</span>
              <input
                type="checkbox"
                checked={showBorders}
                onChange={(e) => setShowBorders(e.target.checked)}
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
              <span>Place &amp; Road Labels Overlay</span>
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
            Alpine &amp; Climate Viewpoints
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
                  <div className="text-xs font-medium">{preset.label}</div>
                  <div className="text-[10px] text-slate-400">{preset.subtitle}</div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Extensible Climate Layer Slots (ready for PR #3-#5) */}
        <section className="space-y-2 border-t border-slate-800/80 pt-4">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            <Layers className="h-3.5 w-3.5 text-indigo-400" />
            Climate Data Layers
          </div>
          <div className="space-y-1.5">
            {layerSlots.map((slot) => (
              <div
                key={slot.id}
                className="flex items-center justify-between rounded-lg border border-slate-800/80 bg-slate-950/50 px-2.5 py-2 text-[11px] text-slate-400"
              >
                <span className="truncate pr-2">{slot.title}</span>
                <span className="shrink-0 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 text-[10px] text-indigo-300">
                  {slot.targetPr}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </aside>
  );
}
