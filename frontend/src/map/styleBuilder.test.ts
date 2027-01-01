import { describe, expect, it } from "vitest";
import { DEFAULT_MAP_CONFIG, searchPlaces } from "../data/austriaData";
import {
  basemapLayerId,
  BORDER_LINE_LAYER_ID,
  buildAustriaMapStyle,
  OVERLAY_LABELS_LAYER_ID,
  TERRAIN_SOURCE_ID,
} from "./styleBuilder";

describe("buildAustriaMapStyle", () => {
  it("builds valid MapLibre v8 style with basemap.at WMTS and Terrarium DEM", () => {
    const style = buildAustriaMapStyle(DEFAULT_MAP_CONFIG, "bmapgelaende", true, true);

    expect(style.version).toBe(8);
    expect(style.sources[TERRAIN_SOURCE_ID]).toBeDefined();
    expect(style.sources["bmapgelaende"]).toBeDefined();
    expect(style.sources["bmaporthofoto30cm"]).toBeDefined();

    const activeLayer = style.layers.find((l) => l.id === basemapLayerId("bmapgelaende"));
    const inactiveLayer = style.layers.find((l) => l.id === basemapLayerId("bmaporthofoto30cm"));
    const overlayLayer = style.layers.find((l) => l.id === OVERLAY_LABELS_LAYER_ID);
    const borderLayer = style.layers.find((l) => l.id === BORDER_LINE_LAYER_ID);

    expect(activeLayer?.layout?.visibility).toBe("visible");
    expect(inactiveLayer?.layout?.visibility).toBe("none");
    expect(overlayLayer?.layout?.visibility).toBe("visible");
    expect(borderLayer?.layout?.visibility).toBe("visible");
  });

  it("hides overlay labels when active basemap already includes labels", () => {
    const style = buildAustriaMapStyle(DEFAULT_MAP_CONFIG, "geolandbasemap", true, false);
    const overlayLayer = style.layers.find((l) => l.id === OVERLAY_LABELS_LAYER_ID);
    const borderLayer = style.layers.find((l) => l.id === BORDER_LINE_LAYER_ID);

    expect(overlayLayer?.layout?.visibility).toBe("none");
    expect(borderLayer?.layout?.visibility).toBe("none");
  });
});

describe("searchPlaces", () => {
  it("finds Austrian towns, peaks, glaciers, and aquifers", () => {
    expect(searchPlaces("Grieskirchen")[0]?.id).toBe("grieskirchen");
    expect(searchPlaces("Großglockner")[0]?.id).toBe("grossglockner");
    expect(searchPlaces("Pasterze")[0]?.category).toBe("glacier");
    expect(searchPlaces("Marchfeld")[0]?.category).toBe("aquifer");
  });

  it("returns empty list for unknown queries", () => {
    expect(searchPlaces("AtlantisXYZ")).toHaveLength(0);
  });
});
