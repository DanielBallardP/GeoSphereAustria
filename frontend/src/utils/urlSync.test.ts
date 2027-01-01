import { describe, expect, it } from "vitest";
import type { InspectResponse } from "../types/inspect";
import { buildInspectCsv, parseStateFromQuery, serializeStateToQuery } from "./urlSync";

describe("urlSync", () => {
  it("round-trips shareable climate state and inspect target cleanly", () => {
    const query = serializeStateToQuery({
      year: 2085,
      scenario: "gwl_4_0",
      season: "summer",
      quantile: "p90",
      deltaMode: true,
      basemapId: "bmaporthofoto30cm",
      inspectTarget: { latitude: 48.2347, longitude: 13.8317, elevationM: 335 },
      compareEnabled: true,
      rightYear: 2090,
      rightScenario: "gwl_4_0",
      rightSeason: "winter",
      rightQuantile: "p90",
      splitPercent: 62,
    });

    const parsed = parseStateFromQuery(query);
    expect(parsed.year).toBe(2085);
    expect(parsed.scenario).toBe("gwl_4_0");
    expect(parsed.season).toBe("summer");
    expect(parsed.quantile).toBe("p90");
    expect(parsed.deltaMode).toBe(true);
    expect(parsed.basemapId).toBe("bmaporthofoto30cm");
    expect(parsed.inspectTarget?.latitude).toBeCloseTo(48.2347, 4);
    expect(parsed.inspectTarget?.elevationM).toBe(335);
    expect(parsed.compareEnabled).toBe(true);
    expect(parsed.rightYear).toBe(2090);
    expect(parsed.rightScenario).toBe("gwl_4_0");
    expect(parsed.rightSeason).toBe("winter");
    expect(parsed.splitPercent).toBe(62);
  });

  it("generates CC BY 4.0 attributed CSV trajectory export", () => {
    const sample: InspectResponse = {
      latitude: 48.23,
      longitude: 13.83,
      elevation_m: 335,
      location_label: "Grieskirchen",
      bundesland: "Oberösterreich",
      nearest_landmark_km: 0.2,
      year: 2075,
      time_mode: "projection",
      scenario: "gwl_3_0",
      season: "annual",
      quantile: "p50",
      snowline_0c_elevation_m: 2250,
      kpis: [],
      enclosing_aquifer: null,
      nearest_weather_station: null,
      nearest_hydro_station: null,
      trajectories: {
        temperature_c: [
          {
            year: 1961,
            historical: 8.1,
            gwl_1_5: null,
            gwl_2_0: null,
            gwl_3_0: null,
            gwl_4_0: null,
            selected_p10: null,
            selected_p90: null,
          },
          {
            year: 2100,
            historical: null,
            gwl_1_5: 10.5,
            gwl_2_0: 11.4,
            gwl_3_0: 13.1,
            gwl_4_0: 14.9,
            selected_p10: 12.2,
            selected_p90: 14.1,
          },
        ],
        spei_3m: [
          {
            year: 1961,
            historical: 0.3,
            gwl_1_5: null,
            gwl_2_0: null,
            gwl_3_0: null,
            gwl_4_0: null,
            selected_p10: null,
            selected_p90: null,
          },
          {
            year: 2100,
            historical: null,
            gwl_1_5: -0.2,
            gwl_2_0: -0.6,
            gwl_3_0: -1.1,
            gwl_4_0: -1.8,
            selected_p10: -1.5,
            selected_p90: -0.8,
          },
        ],
        precip_anomaly_pct: [
          {
            year: 1961,
            historical: 1.0,
            gwl_1_5: null,
            gwl_2_0: null,
            gwl_3_0: null,
            gwl_4_0: null,
            selected_p10: null,
            selected_p90: null,
          },
          {
            year: 2100,
            historical: null,
            gwl_1_5: -1.0,
            gwl_2_0: -3.0,
            gwl_3_0: -6.0,
            gwl_4_0: -11.0,
            selected_p10: -9.0,
            selected_p90: -3.0,
          },
        ],
      },
      attribution: "Data: GeoSphere Austria (CC BY 4.0)",
    };

    const csv = buildInspectCsv(sample);
    expect(csv).toContain("CC BY 4.0");
    expect(csv).toContain("Grieskirchen");
    expect(csv).toContain("1961,8.1");
    expect(csv).toContain("2100,,10.5,11.4,13.1,14.9");
  });
});
