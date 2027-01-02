import { Droplets, MapPin, Mountain, Search, Snowflake, Waves, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { searchGemeindenApi } from "../api/client";
import { searchPlaces } from "../data/austriaData";
import { UI_STRINGS } from "../i18n/translations";
import { useInspectStore } from "../store/inspectStore";
import { useMapStore } from "../store/mapStore";
import { usePreferencesStore } from "../store/preferencesStore";
import type { AustrianPlace, GemeindeSearchItem, PlaceCategory } from "../types/api";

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

function gemeindeToPlace(item: GemeindeSearchItem): AustrianPlace {
  const plzDisplay =
    item.plz.length > 2
      ? `${item.plz[0]}–${item.plz[item.plz.length - 1]}`
      : item.plz.join(", ");
  return {
    id: `gem:${item.gkz}`,
    name: item.name,
    bundesland: item.bundesland,
    category: "city",
    longitude: item.longitude,
    latitude: item.latitude,
    elevationM: item.elevation_m,
    recommendedZoom: 11.4,
    recommendedPitch: 52,
    recommendedBearing: -6,
    subtitle:
      item.bezirk && item.bezirk !== item.name && item.bezirk !== item.bundesland
        ? `Bezirk ${item.bezirk}${plzDisplay ? ` · PLZ ${plzDisplay}` : ""}`
        : plzDisplay
          ? `PLZ ${plzDisplay}`
          : item.bundesland,
    plz: item.primary_plz || undefined,
  };
}

export function PlaceSearchBar() {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [highlightedIdx, setHighlightedIdx] = useState(0);
  const [remoteResults, setRemoteResults] = useState<AustrianPlace[]>([]);
  const [searchingRemote, setSearchingRemote] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const flyTo = useMapStore((s) => s.flyTo);
  const setInspectTarget = useInspectStore((s) => s.setTarget);
  const language = usePreferencesStore((s) => s.language);
  const t = UI_STRINGS[language];

  const localResults = useMemo(() => searchPlaces(query, 8), [query]);

  // Query all ~2,118 Austrian Gemeinden & 4-digit PLZ codes from backend index
  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setRemoteResults([]);
      setSearchingRemote(false);
      return;
    }

    const controller = new AbortController();
    setSearchingRemote(true);
    const tid = window.setTimeout(() => {
      searchGemeindenApi(trimmed, 10, controller.signal)
        .then((res) => {
          setRemoteResults(res.results.map(gemeindeToPlace));
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setRemoteResults([]);
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) {
            setSearchingRemote(false);
          }
        });
    }, 90);

    return () => {
      window.clearTimeout(tid);
      controller.abort();
    };
  }, [query]);

  // Merge remote Gemeinde/PLZ matches with curated Alpine peaks/glaciers/aquifers cleanly
  const results = useMemo(() => {
    const trimmed = query.trim();
    if (!trimmed) return localResults;

    const merged: AustrianPlace[] = [];
    const seen = new Set<string>();
    const addUnique = (p: AustrianPlace) => {
      const key = `${p.name.toLowerCase()}|${p.bundesland.toLowerCase()}`;
      if (seen.has(key)) return;
      seen.add(key);
      merged.push(p);
    };

    if (/^\d+$/.test(trimmed)) {
      // Pure numeric PLZ query: show official Austrian PLZ Gemeinden first
      remoteResults.forEach(addUnique);
      localResults.forEach(addUnique);
    } else {
      // Non-city curated landmarks (peaks/glaciers/aquifers) stay prominent alongside all Gemeinden
      const nonCityLocal = localResults.filter((p) => p.category !== "city");
      if (remoteResults.length > 0) {
        remoteResults.slice(0, 6).forEach(addUnique);
        nonCityLocal.slice(0, 3).forEach(addUnique);
        remoteResults.slice(6).forEach(addUnique);
        localResults.forEach(addUnique);
      } else {
        localResults.forEach(addUnique);
      }
    }
    return merged.slice(0, 10);
  }, [query, localResults, remoteResults]);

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
    setQuery(place.plz ? `${place.plz} ${place.name}` : place.name);
    setOpen(false);
  }

  return (
    <div className="relative w-full max-w-xs xl:max-w-sm">
      <div className="flex items-center rounded-xl border border-slate-700/80 bg-slate-900/90 px-3 py-1.5 shadow-lg backdrop-blur">
        <Search className="mr-2 h-4 w-4 shrink-0 text-slate-400" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 160)}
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
          className="absolute left-0 right-0 top-full z-40 mt-1.5 max-h-80 overflow-y-auto rounded-xl border border-slate-700/80 bg-slate-900/95 p-1.5 shadow-2xl backdrop-blur"
        >
          {results.length === 0 ? (
            <li className="px-3 py-2 text-xs text-slate-400">
              {searchingRemote
                ? language === "de"
                  ? "Durchsuche alle 2.118 Gemeinden & PLZ…"
                  : "Searching all 2,118 Austrian municipalities & PLZ…"
                : t.noPlacesFound}
            </li>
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
                      <span className="flex min-w-0 items-center gap-1.5">
                        {place.plz && (
                          <span className="shrink-0 rounded border border-sky-500/40 bg-sky-500/15 px-1.5 py-0.2 font-mono text-[9px] font-semibold text-sky-300">
                            {place.plz}
                          </span>
                        )}
                        <span className="truncate text-xs font-medium">{place.name}</span>
                      </span>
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
