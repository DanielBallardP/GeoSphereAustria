import { useMemo, useState } from "react";
import { usePreferencesStore } from "../store/preferencesStore";
import type { DataSource, DataSourceCategory, ProvenanceTier } from "../types/api";

interface AttributionModalProps {
  open: boolean;
  onClose: () => void;
  sources: DataSource[];
}

const CATEGORY_LABELS: Record<"en" | "de", Record<DataSourceCategory | "all", string>> = {
  en: {
    all: "All Sources",
    meteorology: "Meteorology & Aridity",
    hydrography: "Hydrography & Groundwater",
    topography: "Topography & Basemaps",
    cryosphere: "Cryosphere & Glaciers",
    soil_landcover: "Soil & Land Cover",
    climate_scenarios: "Climate Scenarios",
    hazards: "Natural Hazards",
  },
  de: {
    all: "Alle Quellen",
    meteorology: "Meteorologie & Trockenheit",
    hydrography: "Hydrographie & Grundwasser",
    topography: "Topographie & Grundkarten",
    cryosphere: "Kryosphäre & Gletscher",
    soil_landcover: "Boden & Landbedeckung",
    climate_scenarios: "Klimaszenarien",
    hazards: "Naturgefahren",
  },
};

const TIER_STYLES: Record<ProvenanceTier, string> = {
  observed: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  reanalysis: "bg-sky-500/15 text-sky-300 border-sky-500/30",
  projection_ensemble: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  modeled_impact: "bg-rose-500/15 text-rose-300 border-rose-500/30",
  reference_geodata: "bg-slate-500/15 text-slate-300 border-slate-500/30",
};

const TIER_LABELS: Record<"en" | "de", Record<ProvenanceTier, string>> = {
  en: {
    observed: "Observed",
    reanalysis: "Reanalysis",
    projection_ensemble: "Projection Ensemble",
    modeled_impact: "Modeled Impact",
    reference_geodata: "Reference Geodata",
  },
  de: {
    observed: "Messdaten",
    reanalysis: "Reanalyse",
    projection_ensemble: "Klimaprojektion",
    modeled_impact: "Wirkungsmodell",
    reference_geodata: "Referenz-Geodaten",
  },
};

export function AttributionModal({ open, onClose, sources }: AttributionModalProps) {
  const [selectedCategory, setSelectedCategory] = useState<DataSourceCategory | "all">("all");
  const language = usePreferencesStore((s) => s.language);
  const isDe = language === "de";
  const categoryLabels = CATEGORY_LABELS[language];

  const filtered = useMemo(() => {
    if (selectedCategory === "all") return sources;
    return sources.filter((source) => source.category === selectedCategory);
  }, [sources, selectedCategory]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="attribution-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
    >
      <div className="flex max-h-[85vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl">
        <div className="flex items-start justify-between border-b border-slate-800 px-6 py-4">
          <div>
            <h2 id="attribution-modal-title" className="text-lg font-semibold text-slate-100">
              {isDe
                ? "Österreichische Open-Data-Quellen & Nachweise (CC BY 4.0)"
                : "Austrian Open Data Sources & Attribution (CC BY 4.0)"}
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              {isDe
                ? "Verzeichnis der meteorologischen, hydrographischen, topographischen und Klimaprojektions-Datensätze in KlimaAtlas 3D Österreich."
                : "Authoritative registry of meteorological, hydrographic, topographic, and climate projection datasets powering KlimaAtlas 3D Austria."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:bg-slate-800 hover:text-white"
          >
            {isDe ? "Schließen" : "Close"}
          </button>
        </div>

        <div className="flex flex-wrap gap-2 border-b border-slate-800 px-6 py-3">
          {(Object.keys(categoryLabels) as Array<DataSourceCategory | "all">).map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                  active
                    ? "bg-sky-500 text-slate-950"
                    : "border border-slate-700 bg-slate-800/60 text-slate-300 hover:border-slate-500"
                }`}
              >
                {categoryLabels[cat]}
              </button>
            );
          })}
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto px-6 py-4">
          {filtered.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-400">
              {isDe
                ? "Keine Datenquellen in dieser Kategorie registriert."
                : "No data sources registered in this category yet."}
            </p>
          ) : (
            filtered.map((source) => (
              <article
                key={source.id}
                className="rounded-xl border border-slate-800 bg-slate-950/60 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-100">{source.name}</h3>
                    <p className="text-xs text-slate-400">{source.provider}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${TIER_STYLES[source.provenance_tier]}`}
                    >
                      {TIER_LABELS[language][source.provenance_tier]}
                    </span>
                    <span className="rounded-full border border-slate-700 bg-slate-800 px-2.5 py-0.5 text-[11px] text-slate-300">
                      {source.license}
                    </span>
                  </div>
                </div>

                <p className="mt-2 text-xs leading-relaxed text-slate-300">{source.description}</p>

                <dl className="mt-3 grid grid-cols-1 gap-2 text-[11px] text-slate-400 sm:grid-cols-3">
                  <div>
                    <dt className="font-medium text-slate-500">
                      {isDe ? "Räumliche Auflösung" : "Spatial"}
                    </dt>
                    <dd>{source.spatial_resolution}</dd>
                  </div>
                  <div>
                    <dt className="font-medium text-slate-500">
                      {isDe ? "Zeitliche Auflösung" : "Temporal"}
                    </dt>
                    <dd>{source.temporal_resolution}</dd>
                  </div>
                  <div>
                    <dt className="font-medium text-slate-500">
                      {isDe ? "Aktualisierung" : "Update Cadence"}
                    </dt>
                    <dd>{source.update_cadence}</dd>
                  </div>
                </dl>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-2 text-[11px]">
                  <span className="text-slate-400">{source.attribution}</span>
                  <a
                    href={source.url}
                    target="_blank"
                    rel="noreferrer"
                    className="font-medium text-sky-400 hover:text-sky-300 hover:underline"
                  >
                    {isDe ? "Portal / Dokumentation" : "Portal / Documentation"}
                  </a>
                </div>
              </article>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
