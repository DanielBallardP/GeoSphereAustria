"""European Climate Analogs ('Klimazwilling-Städte') & 1991–2020 daily station normal context.

Translates abstract warming projections into familiar European reference cities (e.g.
Grieskirchen 2085 +3 °C ≈ Bozen / Trient today) and compares live TAWES readings against
the 1991–2020 day-of-year climatological normal at each station's elevation.
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from datetime import UTC, datetime

from app.models.inspect import ClimateAnalogInfo
from app.models.scenarios import ClimateScenarioId
from app.services.climate_surface import ALPINE_LAPSE_RATE

SCENARIO_SHORT_LABEL: dict[ClimateScenarioId, str] = {
    ClimateScenarioId.GWL_1_5: "+1,5 °C",
    ClimateScenarioId.GWL_2_0: "+2,0 °C",
    ClimateScenarioId.GWL_3_0: "+3,0 °C",
    ClimateScenarioId.GWL_4_0: "+4,0 °C",
}
SCENARIO_SHORT_LABEL_EN: dict[ClimateScenarioId, str] = {
    ClimateScenarioId.GWL_1_5: "+1.5 °C",
    ClimateScenarioId.GWL_2_0: "+2.0 °C",
    ClimateScenarioId.GWL_3_0: "+3.0 °C",
    ClimateScenarioId.GWL_4_0: "+4.0 °C",
}


@dataclass(frozen=True, slots=True)
class _ReferenceClimateCity:
    name: str
    country_de: str
    country_en: str
    lat: float
    lon: float
    annual_mean_c: float  # 1991–2020 reference mean
    summer_mean_c: float  # 1991–2020 JJA mean


def _c(
    name: str, de: str, en: str, lat: float, lon: float, ann: float, jja: float
) -> _ReferenceClimateCity:
    return _ReferenceClimateCity(name, de, en, lat, lon, ann, jja)


# Curated European & Alpine reference cities spanning high-Alpine to Mediterranean climates
REFERENCE_CLIMATE_CITIES: tuple[_ReferenceClimateCity, ...] = (
    _c("Obergurgl", "Österreich (Tirol)", "Austria (Tyrol)", 46.87, 11.03, 2.2, 10.6),
    _c("St. Anton", "Österreich (Tirol)", "Austria (Tyrol)", 47.13, 10.26, 5.1, 13.8),
    _c("Zell am See", "Österreich (Salzburg)", "Austria (Salzburg)", 47.32, 12.80, 7.6, 16.4),
    _c("Lienz", "Österreich (Osttirol)", "Austria (East Tyrol)", 46.83, 12.77, 8.2, 17.5),
    _c("Innsbruck", "Österreich (Tirol)", "Austria (Tyrol)", 47.27, 11.40, 9.2, 18.1),
    _c("Salzburg", "Österreich (Salzburg)", "Austria (Salzburg)", 47.81, 13.05, 9.4, 18.2),
    _c("Klagenfurt", "Österreich (Kärnten)", "Austria (Carinthia)", 46.62, 14.31, 9.3, 19.0),
    _c("Bregenz", "Österreich (Vorarlberg)", "Austria (Vorarlberg)", 47.50, 9.75, 9.8, 18.6),
    _c("Linz", "Österreich (OÖ)", "Austria (Upper Austria)", 48.31, 14.29, 9.9, 19.1),
    _c("Graz", "Österreich (Steiermark)", "Austria (Styria)", 47.07, 15.44, 10.3, 19.7),
    _c("Wien", "Österreich", "Austria", 48.21, 16.37, 10.9, 20.4),
    _c("Ljubljana", "Slowenien", "Slovenia", 46.05, 14.51, 11.0, 20.4),
    _c("Budapest", "Ungarn", "Hungary", 47.50, 19.04, 11.6, 21.4),
    _c("Zagreb", "Kroatien", "Croatia", 45.81, 15.98, 11.8, 21.5),
    _c("Lugano", "Schweiz (Tessin)", "Switzerland (Ticino)", 46.00, 8.95, 12.6, 21.2),
    _c("Bozen", "Italien (Südtirol)", "Italy (South Tyrol)", 46.50, 11.35, 12.8, 22.3),
    _c("Trient", "Italien (Trentino)", "Italy (Trentino)", 46.07, 11.12, 13.0, 22.4),
    _c("Lyon", "Frankreich", "France", 45.76, 4.84, 12.9, 21.8),
    _c("Udine", "Italien (Friaul)", "Italy (Friuli)", 46.07, 13.23, 13.5, 22.4),
    _c("Mailand", "Italien (Lombardei)", "Italy (Lombardy)", 45.46, 9.19, 13.9, 23.4),
    _c("Verona", "Italien (Venetien)", "Italy (Veneto)", 45.44, 10.99, 14.2, 23.7),
    _c("Toulouse", "Frankreich", "France", 43.60, 1.44, 14.1, 22.3),
    _c("Bologna", "Italien (Emilia)", "Italy (Emilia)", 44.49, 11.34, 14.8, 24.4),
    _c("Triest", "Italien (Adria)", "Italy (Adriatic)", 45.65, 13.78, 15.1, 24.0),
    _c("Florenz", "Italien (Toskana)", "Italy (Tuscany)", 43.77, 11.26, 15.4, 24.5),
    _c("Marseille", "Frankreich", "France", 43.30, 5.37, 15.9, 24.4),
    _c("Split", "Kroatien (Dalmatien)", "Croatia (Dalmatia)", 43.51, 16.44, 16.5, 25.3),
    _c("Rom", "Italien", "Italy", 41.90, 12.50, 16.8, 25.4),
)


def _haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2.0 * r * math.asin(min(1.0, math.sqrt(a)))


def estimate_daily_climate_norm_c(
    *,
    lon: float,
    elev_m: float,
    observed_at: datetime | None = None,
) -> float:
    """Estimate 1991–2020 day-of-year climatological normal temperature (°C) in Austria."""
    ts = observed_at or datetime.now(UTC)
    day_of_year = ts.timetuple().tm_yday
    # Austrian annual thermal cycle: coldest ~Jan 17 (doy 17), warmest ~Jul 19 (doy 200)
    seasonal_wave = -10.2 * math.cos(2.0 * math.pi * (day_of_year - 17) / 365.25)
    east_warm_bias = 0.28 * (lon - 13.0)
    annual_norm = 11.4 + east_warm_bias + ALPINE_LAPSE_RATE * elev_m
    return round(annual_norm + seasonal_wave, 1)


def find_climate_analog(
    *,
    location_label: str,
    lat: float,
    lon: float,
    projected_annual_c: float,
    projected_summer_c: float,
    year: int,
    scenario: ClimateScenarioId,
) -> ClimateAnalogInfo:
    """Find the closest European reference city whose 1991–2020 climate matches the projection."""
    best_city = REFERENCE_CLIMATE_CITIES[0]
    best_score = 1e9

    for city in REFERENCE_CLIMATE_CITIES:
        # Exclude the same city/metro within 35 km so analogs show genuine climate shifts
        if _haversine_km(lat, lon, city.lat, city.lon) < 35.0:
            continue
        d_ann = city.annual_mean_c - projected_annual_c
        d_sum = city.summer_mean_c - projected_summer_c
        dist = math.hypot(d_ann * 1.15, d_sum * 0.95)
        if dist < best_score:
            best_score = dist
            best_city = city

    south_km = int(round((lat - best_city.lat) * 111.32))
    similarity = max(55, min(99, int(round(100.0 - best_score * 14.0))))

    sc_de = SCENARIO_SHORT_LABEL[scenario]
    sc_en = SCENARIO_SHORT_LABEL_EN[scenario]
    clean_place = location_label.split(" (")[0]
    summary_de = (
        f"Das Klima von {clean_place} ({year}, {sc_de}) entspricht heute ungefähr "
        f"dem von {best_city.name} ({best_city.country_de})."
    )
    summary_en = (
        f"{clean_place}'s projected climate ({year}, {sc_en}) resembles "
        f"{best_city.name} ({best_city.country_en}) today."
    )

    return ClimateAnalogInfo(
        city_name=best_city.name,
        country=best_city.country_de,
        country_en=best_city.country_en,
        analog_annual_mean_c=best_city.annual_mean_c,
        analog_summer_mean_c=best_city.summer_mean_c,
        distance_south_km=south_km,
        similarity_score_pct=similarity,
        summary_de=summary_de,
        summary_en=summary_en,
    )
