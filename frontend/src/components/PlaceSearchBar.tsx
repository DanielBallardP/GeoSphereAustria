import { Droplets, MapPin, Mountain, Search, Snowflake, Waves, X } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { searchPlaces } from "../data/austriaData";
import { UI_STRINGS } from "../i18n/translations";
import { useInspectStore } from "../store/inspectStore";
import { useMapStore } from "../store/mapStore";
import { usePreferencesStore } from "../store/preferencesStore";
import type { AustrianPlace, PlaceCategory } from "../types/api";

function CategoryIcon({ category }: { category: PlaceCategory }) {
  switch (category) {
    case "peak":
      return <Mountain className="h-3.5 w-3.5 text-amber-400" />;
    case "glacier":
      return <Snowflake className="h-3.5 w-3.5 text-cyan-300" />;
    case "lake":
      return <Waves className="h-3.5 w-3.5 text-sky-400" />;
    case "aquifer":
      return <Droplets className="h-3.5 w-3.5 text-emerald-400" />;
    default:
      return <MapPin className="h-3.5 w-3.5 text-slate-300" />;
  }
}

export function PlaceSearchBar() {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [highlightedIdx, setHighlightedIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const flyTo = useMapStore((s) => s.flyTo);
  const setInspectTarget = useInspectStore((s) => s.setTarget);
  const language = usePreferencesStore((s) => s.language);
  const t = UI_STRINGS[language];

  const results = useMemo(() => searchPlaces(query, 8), [query]);

  function selectPlace(place: AustrianPlace) {
    flyTo(
      {
        longitude: place.longitude,
        latitude: place.latitude,
        zoom: place.recommendedZoom,
        pitch: place.recommendedPitch,
        bearing: place.recommendedBearing ?? 0,
      },
      null
    );
    setInspectTarget({
      latitude: place.latitude,
      longitude: place.longitude,
      elevationM: place.elevationM,
    });
    setQuery(place.name);
    setOpen(false);
  }

  return (
    <div className="relative w-full max-w-sm">
      <div className="flex items-center rounded-xl border border-slate-700/80 bg-slate-900/90 px-3 py-1.5 shadow-lg backdrop-blur">
        <Search className="mr-2 h-4 w-4 shrink-0 text-slate-400" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onChange={(e) => {
            setQuery(e.target.value);
            setHighlightedIdx(0);
            setOpen(true);
          }}
          onKeyDown={(e) => {
            if (!open && (e.key === "ArrowDown" || e.key === "Enter")) {
              setOpen(true);
              return;
            }
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setHighlightedIdx((idx) => (results.length ? (idx + 1) % results.length : 0));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setHighlightedIdx((idx) =>
                results.length ? (idx - 1 + results.length) % results.length : 0
              );
            } else if (e.key === "Enter" && results[highlightedIdx]) {
              e.preventDefault();
              selectPlace(results[highlightedIdx]);
            } else if (e.key === "Escape") {
              setOpen(false);
              inputRef.current?.blur();
            }
          }}
          placeholder={t.searchPlaceholder}
          aria-label="Search Austrian places"
          className="w-full bg-transparent text-xs text-slate-100 placeholder-slate-400 focus:outline-none"
        />
        {query && (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => {
              setQuery("");
              setHighlightedIdx(0);
              inputRef.current?.focus();
            }}
            className="ml-1 rounded p-0.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {open && (
        <ul
          role="listbox"
          aria-label="Austrian place suggestions"
          className="absolute left-0 right-0 top-full z-40 mt-1.5 max-h-72 overflow-y-auto rounded-xl border border-slate-700/80 bg-slate-900/95 p-1.5 shadow-2xl backdrop-blur"
        >
          {results.length === 0 ? (
            <li className="px-3 py-2 text-xs text-slate-400">{t.noPlacesFound}</li>
          ) : (
            results.map((place, index) => (
              <li key={place.id} role="option" aria-selected={index === highlightedIdx}>
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    selectPlace(place);
                  }}
                  className={`flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition ${
                    index === highlightedIdx
                      ? "bg-sky-500/20 text-white"
                      : "text-slate-200 hover:bg-slate-800/80"
                  }`}
                >
                  <span className="mt-0.5 shrink-0">
                    <CategoryIcon category={place.category} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-medium">{place.name}</span>
                      <span className="shrink-0 font-mono text-[10px] text-slate-400">
                        {place.elevationM.toLocaleString("en-US")} m
                      </span>
                    </span>
                    <span className="block truncate text-[11px] text-slate-400">
                      {place.bundesland} · {place.subtitle}
                    </span>
                  </span>
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
