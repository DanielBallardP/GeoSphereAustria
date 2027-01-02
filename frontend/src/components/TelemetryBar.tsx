import { UI_STRINGS } from "../i18n/translations";
import { useMapStore } from "../store/mapStore";
import { usePreferencesStore } from "../store/preferencesStore";

interface TelemetryBarProps {
  onOpenAttribution: () => void;
  onOpenLegal: () => void;
}

export function TelemetryBar({ onOpenAttribution, onOpenLegal }: TelemetryBarProps) {
  const telemetry = useMapStore((s) => s.cursorTelemetry);
  const mapConfig = useMapStore((s) => s.mapConfig);
  const basemapId = useMapStore((s) => s.basemapId);
  const language = usePreferencesStore((s) => s.language);
  const t = UI_STRINGS[language];

  const activeBasemap = mapConfig.basemaps.find((b) => b.id === basemapId);
  const activeTerrain =
    mapConfig.terrain_providers.find((t) => t.is_default) ?? mapConfig.terrain_providers[0];

  return (
    <footer className="pointer-events-auto flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/90 bg-slate-950/85 px-4 py-2 text-[11px] text-slate-300 backdrop-blur-md">
      <div
        data-testid="cursor-telemetry"
        className="flex flex-wrap items-center gap-4 font-mono text-[11px]"
      >
        <span>
          <span className="text-slate-500">WGS84 </span>
          {telemetry.latitude !== null && telemetry.longitude !== null
            ? `${telemetry.latitude.toFixed(4)}°N, ${telemetry.longitude.toFixed(4)}°E`
            : t.moveCursorOverAustria}
        </span>
        <span>
          <span className="text-slate-500">ELEV </span>
          {telemetry.elevationM !== null ? `${telemetry.elevationM} m ü. A.` : "—"}
        </span>
        <span className="hidden text-slate-400 sm:inline">
          Z {telemetry.zoom.toFixed(1)} · Pitch {Math.round(telemetry.pitch)}° · Brg{" "}
          {Math.round(telemetry.bearing)}°
        </span>
      </div>

      <div className="flex items-center gap-3 text-[11px] text-slate-400">
        <span className="truncate">
          {activeBasemap?.attribution ?? "Grundkarte: basemap.at (CC BY 4.0)"} · {t.elevationLabel}:{" "}
          {activeTerrain?.name ?? "AWS Terrarium DEM"}
        </span>
        <button
          type="button"
          onClick={onOpenAttribution}
          className="shrink-0 font-medium text-sky-400 hover:underline"
        >
          {t.sourcesAndLicense}
        </button>
        <span aria-hidden="true" className="text-slate-600">
          ·
        </span>
        <button
          type="button"
          data-testid="legal-footer-btn"
          onClick={onOpenLegal}
          className="shrink-0 font-medium text-slate-300 hover:text-sky-400 hover:underline"
        >
          {t.legalFooterBtn}
        </button>
      </div>
    </footer>
  );
}
