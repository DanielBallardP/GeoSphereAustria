from __future__ import annotations

import math

from app.db.repository import TelemetryRepository
from app.modeling.cube_reader import sample_gridded_climate_deltas
from app.modeling.scenarios import (
    LIVE_YEAR,
    SEASON_BASE_TEMP_OFFSET_C,
    austria_temp_anomaly_vs_1991_2020,
    local_seasonal_precip_factor,
    projected_snowline_m,
    resolve_time_mode,
)
from app.models.inspect import (
    ClimateKpi,
    EnclosingAquiferInfo,
    InspectRequest,
    InspectResponse,
    MultiScenarioPoint,
    NearestStationInfo,
    TrajectorySeriesBundle,
)
from app.models.scenarios import (
    ClimateScenarioId,
    EnsembleQuantile,
    SeasonId,
)
from app.models.telemetry import CanonicalParameter
from app.services.analogs import estimate_daily_climate_norm_c, find_climate_analog
from app.services.climate_surface import ALPINE_LAPSE_RATE, _estimate_austria_elevation_m
from app.services.gemeinden import find_nearest_gemeinde
from app.services.hydro_analytics import (
    AUSTRIA_GROUNDWATER_BODIES,
    build_groundwater_body_features,
    point_in_ring,
)
from app.services.regions import locate_admin_region

# Representative Austrian municipalities & Alpine landmarks for fast reverse-geocoding
AUSTRIAN_LANDMARKS: tuple[tuple[str, str, float, float], ...] = (
    ("Wien", "Wien", 48.2082, 16.3738),
    ("Graz", "Steiermark", 47.0707, 15.4395),
    ("Linz", "Oberösterreich", 48.3069, 14.2858),
    ("Salzburg", "Salzburg", 47.8095, 13.0550),
    ("Innsbruck", "Tirol", 47.2692, 11.4041),
    ("Klagenfurt", "Kärnten", 46.6247, 14.3050),
    ("Bregenz", "Vorarlberg", 47.5031, 9.7471),
    ("St. Pölten", "Niederösterreich", 48.2047, 15.6256),
    ("Eisenstadt", "Burgenland", 47.8450, 16.5233),
    ("Grieskirchen", "Oberösterreich", 48.2347, 13.8317),
    ("Wels", "Oberösterreich", 48.1654, 14.0289),
    ("Marchtrenk", "Oberösterreich", 48.1912, 14.1112),
    ("Steyr", "Oberösterreich", 48.0427, 14.4213),
    ("Gmunden / Traunsee", "Oberösterreich", 47.9184, 13.7993),
    ("Braunau am Inn", "Oberösterreich", 48.2564, 13.0345),
    ("Freistadt", "Oberösterreich", 48.5112, 14.5044),
    ("Villach", "Kärnten", 46.6103, 13.8506),
    ("Lienz", "Tirol", 46.8289, 12.7690),
    ("Kufstein", "Tirol", 47.5830, 12.1710),
    ("Landeck", "Tirol", 47.1400, 10.5660),
    ("Dornbirn", "Vorarlberg", 47.4125, 9.7417),
    ("Krems an der Donau", "Niederösterreich", 48.4092, 15.6142),
    ("Wiener Neustadt", "Niederösterreich", 47.8151, 16.2465),
    ("Amstetten", "Niederösterreich", 48.1229, 14.8721),
    ("Leoben", "Steiermark", 47.3818, 15.0972),
    ("Liezen", "Steiermark", 47.5675, 14.2417),
    ("Zell am See", "Salzburg", 47.3235, 12.7969),
    ("Großglockner / Pasterze", "Kärnten / Tirol", 47.0742, 12.6939),
    ("Hoher Dachstein", "Oberösterreich / Steiermark", 47.4750, 13.6056),
    ("Wildspitze / Ötztal", "Tirol", 46.8853, 10.8675),
    ("Hoher Sonnblick", "Salzburg", 47.0542, 12.9575),
    ("Neusiedler See / Seewinkel", "Burgenland", 47.8260, 16.7760),
    ("Marchfeld", "Niederösterreich", 48.2400, 16.6800),
)

TRAJECTORY_YEARS: tuple[int, ...] = (
    1961,
    1965,
    1970,
    1975,
    1980,
    1985,
    1990,
    1995,
    2000,
    2003,
    2006,
    2010,
    2015,
    2018,
    2022,
    2025,
    2027,
    2030,
    2035,
    2040,
    2045,
    2050,
    2055,
    2060,
    2065,
    2070,
    2075,
    2080,
    2085,
    2090,
    2095,
    2100,
)


def _haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2.0 * r * math.asin(min(1.0, math.sqrt(a)))


def _reverse_geocode_austria(lat: float, lon: float) -> tuple[str, str, float]:
    # Preserve iconic Alpine summit / glacier names when clicked directly
    iconic_peaks = (
        ("Großglockner / Pasterze", "Kärnten / Tirol", 47.0742, 12.6939),
        ("Hoher Dachstein", "Oberösterreich / Steiermark", 47.4750, 13.6056),
        ("Wildspitze / Ötztal", "Tirol", 46.8853, 10.8675),
        ("Hoher Sonnblick", "Salzburg", 47.0542, 12.9575),
    )
    for name, state, p_lat, p_lon in iconic_peaks:
        dist = _haversine_km(lat, lon, p_lat, p_lon)
        if dist <= 3.0:
            return name, state, round(dist, 1)

    bezirk, official_state, _ = locate_admin_region(lon, lat)
    nearest_gem = find_nearest_gemeinde(lat, lon)
    if nearest_gem is not None:
        rec, dist_km = nearest_gem
        resolved_state = official_state or rec.bundesland
        if dist_km <= 14.0:
            label = f"{rec.name} ({rec.primary_plz})" if rec.primary_plz else rec.name
            return label, resolved_state, dist_km

    best_name, best_state, best_dist = "Österreich", "Österreich", 9999.0
    for name, state, l_lat, l_lon in AUSTRIAN_LANDMARKS:
        dist = _haversine_km(lat, lon, l_lat, l_lon)
        if dist < best_dist:
            best_name, best_state, best_dist = name, state, dist

    resolved_state = official_state or best_state
    if best_dist <= 6.0:
        label = best_name
    elif bezirk:
        label = f"Bezirk {bezirk}" if not bezirk.startswith("Wien") else bezirk
    else:
        label = f"Near {best_name}"
    return label, resolved_state, round(best_dist, 1)


def _local_point_metrics(
    lat: float,
    lon: float,
    elev_m: float,
    year: int,
    scenario: ClimateScenarioId,
    season: SeasonId,
    quantile: EnsembleQuantile,
) -> tuple[float, float, float, float]:
    """Return (temp_c, temp_anomaly_c, precip_anomaly_pct, spei_3m) at an Austrian point."""
    edw_factor = 1.0 + 0.12 * max(0.0, (elev_m - 1500.0) / 1800.0)
    season_offset = SEASON_BASE_TEMP_OFFSET_C[season]
    east_warm_bias = 0.28 * (lon - 13.0)
    baseline_t = 11.4 + season_offset + east_warm_bias + ALPINE_LAPSE_RATE * elev_m

    gridded = sample_gridded_climate_deltas(
        lon=lon,
        lat=lat,
        year=year,
        scenario=scenario,
        season=season,
        quantile=quantile,
    )
    if gridded is not None:
        temp_anom = round(gridded.temp_anomaly_c, 2)
        temp_c = round(baseline_t + temp_anom, 2)
        precip_anom_pct = round((gridded.precip_factor - 1.0) * 100.0, 1)
        spei_prior = 0.45 - 0.32 * max(0.0, lon - 12.5) + 0.00022 * (elev_m - 500.0)
        spei_3m = round(max(-2.6, min(2.2, spei_prior + gridded.spei_delta)), 2)
        return temp_c, temp_anom, precip_anom_pct, spei_3m

    austria_delta = austria_temp_anomaly_vs_1991_2020(
        year=year, scenario=scenario, quantile=quantile, season=season
    )
    local_delta = austria_delta * edw_factor
    temp_c = round(baseline_t + local_delta, 2)
    temp_anom = round(local_delta, 2)

    p_factor = local_seasonal_precip_factor(lon, lat, temp_anom, season)
    precip_anom_pct = round((p_factor - 1.0) * 100.0, 1)

    spei_prior = 0.45 - 0.32 * max(0.0, lon - 12.5) + 0.00022 * (elev_m - 500.0)
    summer_drought_amp = 1.45 if season == SeasonId.SUMMER else 1.0
    raw_spei = spei_prior + (precip_anom_pct / 100.0) * 1.8 - temp_anom * 0.24 * summer_drought_amp
    spei_3m = round(max(-2.6, min(2.2, raw_spei)), 2)
    return temp_c, temp_anom, precip_anom_pct, spei_3m


def _estimate_hot_days(annual_mean_t_c: float) -> float:
    """Estimate Austrian hot days (Tmax >= 30 °C / yr) from local annual mean temperature."""
    # ~14 days at 10.5°C (Vienna 1991-2020), ~9 days at 9.2°C (Wels), ~0 days above 1,400 m
    val = 68.0 / (1.0 + math.exp(-0.52 * (annual_mean_t_c - 12.8)))
    return round(max(0.0, val), 1)


def _estimate_frost_days(annual_mean_t_c: float) -> float:
    """Estimate Austrian frost days (Tmin < 0 °C / yr) from local annual mean temperature."""
    # ~80 days at 10.5°C (Vienna), ~110 days at 8.5°C (Wels/Grieskirchen), ~300+ days at 3,000 m
    val = 345.0 / (1.0 + math.exp(0.24 * (annual_mean_t_c - 5.2)))
    return round(max(0.0, min(365.0, val)), 1)


def _estimate_snow_days(elev_m: float, annual_delta_c: float) -> float:
    """Estimate days per year with snow cover >= 1 cm across Austrian elevations."""
    effective_elev = elev_m - annual_delta_c * 154.0
    val = 340.0 / (1.0 + math.exp(-0.0022 * (effective_elev - 1350.0)))
    return round(max(0.0, min(365.0, val)), 1)


def _find_nearest_station(
    repo: TelemetryRepository,
    lat: float,
    lon: float,
    provider_filter: set[str],
    preferred_params: tuple[str, ...],
) -> NearestStationInfo | None:
    best_dist = 9999.0
    best: NearestStationInfo | None = None
    for station, latest in repo.list_stations(active_only=True):
        if station.provider not in provider_filter:
            continue
        dist = _haversine_km(lat, lon, station.latitude, station.longitude)
        if dist >= best_dist:
            continue
        primary_param = next((p for p in preferred_params if p in latest), None)
        reading = latest.get(primary_param) if primary_param else None
        daily_norm_c: float | None = None
        daily_anomaly_c: float | None = None
        if primary_param == CanonicalParameter.TEMP_AIR_C.value and reading is not None:
            st_elev = (
                station.elevation_m
                if station.elevation_m is not None
                else _estimate_austria_elevation_m(station.longitude, station.latitude)
            )
            daily_norm_c = estimate_daily_climate_norm_c(
                lon=station.longitude,
                elev_m=st_elev,
                observed_at=reading.observed_at,
            )
            daily_anomaly_c = round(reading.value - daily_norm_c, 1)

        best_dist = dist
        best = NearestStationInfo(
            station_id=station.station_id,
            name=station.name,
            provider=station.provider,
            bundesland=station.bundesland,
            distance_km=round(dist, 1),
            elevation_m=station.elevation_m,
            primary_parameter=primary_param,
            primary_value=reading.value if reading else None,
            primary_unit=reading.unit if reading else None,
            observed_at=reading.observed_at if reading else None,
            daily_norm_c=daily_norm_c,
            daily_anomaly_c=daily_anomaly_c,
        )
    return best


def inspect_austria_location(
    request: InspectRequest,
    repo: TelemetryRepository,
) -> InspectResponse:
    resolved_year, time_mode = resolve_time_mode(request.year)
    elev_m = (
        round(request.elevation_m, 1)
        if request.elevation_m is not None
        else _estimate_austria_elevation_m(request.longitude, request.latitude)
    )
    location_label, bundesland, landmark_km = _reverse_geocode_austria(
        request.latitude, request.longitude
    )

    # Local metrics for selected state & 1991-2020 baseline
    east_warm_bias = 0.28 * (request.longitude - 13.0)
    base_annual_t = 11.4 + east_warm_bias + ALPINE_LAPSE_RATE * elev_m
    base_season_t = round(base_annual_t + SEASON_BASE_TEMP_OFFSET_C[request.season], 2)

    sel_temp_c, sel_temp_anom, sel_precip_anom, sel_spei = _local_point_metrics(
        lat=request.latitude,
        lon=request.longitude,
        elev_m=elev_m,
        year=resolved_year,
        scenario=request.scenario,
        season=request.season,
        quantile=request.quantile,
    )
    _, annual_delta, _, _ = _local_point_metrics(
        lat=request.latitude,
        lon=request.longitude,
        elev_m=elev_m,
        year=resolved_year,
        scenario=request.scenario,
        season=SeasonId.ANNUAL,
        quantile=request.quantile,
    )

    snowline_m = projected_snowline_m(
        base_snowline_m=1750, temp_delta_c=sel_temp_anom, season=request.season
    )
    base_snowline_m = projected_snowline_m(
        base_snowline_m=1750, temp_delta_c=0.0, season=request.season
    )

    base_hot = _estimate_hot_days(base_annual_t)
    sel_hot = _estimate_hot_days(base_annual_t + annual_delta)
    base_frost = _estimate_frost_days(base_annual_t)
    sel_frost = _estimate_frost_days(base_annual_t + annual_delta)
    base_snow = _estimate_snow_days(elev_m, 0.0)
    sel_snow = _estimate_snow_days(elev_m, annual_delta)
    base_spei_raw = (
        0.45 - 0.32 * max(0.0, request.longitude - 12.5) + 0.00022 * (elev_m - 500.0)
    )
    base_spei = round(max(-2.0, min(2.0, base_spei_raw)), 2)

    temp_interp = (
        "Strong warming shift"
        if sel_temp_anom >= 2.5
        else "Moderate warming"
        if sel_temp_anom >= 0.8
        else "Near/below 1991–2020 norm"
    )
    hot_interp = (
        "Heat-stress escalation"
        if (sel_hot - base_hot) >= 12
        else "Alpine elevation buffer"
        if sel_hot < 2
        else "Rising summer peaks"
    )
    frost_interp = (
        "Shorter winter freeze window"
        if (sel_frost - base_frost) <= -15
        else "Alpine freeze regime"
    )
    spei_interp = (
        "Severe drought risk"
        if sel_spei <= -1.4
        else "Moderate drying"
        if sel_spei <= -0.6
        else "Balanced moisture"
    )
    precip_interp = (
        "Wetter regime"
        if sel_precip_anom >= 5
        else "Drier regime"
        if sel_precip_anom <= -5
        else "Near baseline"
    )

    kpis = [
        ClimateKpi(
            id="mean_temp",
            label=f"Mean Temp ({request.season.value})",
            baseline_1991_2020=base_season_t,
            selected_value=sel_temp_c,
            delta=round(sel_temp_c - base_season_t, 2),
            unit="°C",
            interpretation=temp_interp,
        ),
        ClimateKpi(
            id="hot_days",
            label="Hot Days (>= 30 °C)",
            baseline_1991_2020=base_hot,
            selected_value=sel_hot,
            delta=round(sel_hot - base_hot, 1),
            unit="days/yr",
            interpretation=hot_interp,
        ),
        ClimateKpi(
            id="frost_days",
            label="Frost Days (< 0 °C)",
            baseline_1991_2020=base_frost,
            selected_value=sel_frost,
            delta=round(sel_frost - base_frost, 1),
            unit="days/yr",
            interpretation=frost_interp,
        ),
        ClimateKpi(
            id="snow_days",
            label="Snow Cover Days",
            baseline_1991_2020=base_snow,
            selected_value=sel_snow,
            delta=round(sel_snow - base_snow, 1),
            unit="days/yr",
            interpretation=f"Snowline ~{snowline_m} m ({snowline_m - base_snowline_m:+d} m)",
        ),
        ClimateKpi(
            id="aridity_spei",
            label="Aridity Index (SPEI-3)",
            baseline_1991_2020=base_spei,
            selected_value=sel_spei,
            delta=round(sel_spei - base_spei, 2),
            unit="SPEI",
            interpretation=spei_interp,
        ),
        ClimateKpi(
            id="precip_anomaly",
            label=f"Precip Shift ({request.season.value})",
            baseline_1991_2020=0.0,
            selected_value=sel_precip_anom,
            delta=sel_precip_anom,
            unit="%",
            interpretation=precip_interp,
        ),
    ]

    # Enclosing WISA Groundwater Body (if point falls inside one)
    enclosing_aquifer: EnclosingAquiferInfo | None = None
    matched_body_id = next(
        (
            b.body_id
            for b in AUSTRIA_GROUNDWATER_BODIES
            if point_in_ring(request.longitude, request.latitude, b.polygon_ring)
        ),
        None,
    )
    if matched_body_id is not None:
        features = build_groundwater_body_features(
            repo=repo,
            year=resolved_year,
            scenario=request.scenario,
            season=request.season,
            quantile=request.quantile,
        )
        matched_feat = next((f for f in features if f.id == matched_body_id), None)
        if matched_feat is not None:
            p = matched_feat.properties
            enclosing_aquifer = EnclosingAquiferInfo(
                body_id=p.body_id,
                name=p.name,
                bundesland=p.bundesland,
                aquifer_type=p.aquifer_type,
                interpolation_allowed=p.interpolation_allowed,
                status_class=p.status_class,
                mean_anomaly_cm=p.mean_anomaly_cm,
                provenance_tier=p.provenance_tier,
                model_r2=p.model_r2,
            )

    # Nearest live weather (TAWES) & hydro/groundwater stations
    nearest_weather = _find_nearest_station(
        repo=repo,
        lat=request.latitude,
        lon=request.longitude,
        provider_filter={"geosphere_tawes"},
        preferred_params=(
            CanonicalParameter.TEMP_AIR_C.value,
            CanonicalParameter.PRECIP_MM.value,
            CanonicalParameter.SNOW_DEPTH_CM.value,
        ),
    )
    nearest_hydro = _find_nearest_station(
        repo=repo,
        lat=request.latitude,
        lon=request.longitude,
        provider_filter={
            "hydro_ooe",
            "hydro_tirol",
            "hydro_tirol_rivers",
            "hydro_kaernten",
            "hydro_kaernten_rivers",
            "ehyd_national",
        },
        preferred_params=(
            CanonicalParameter.GW_LEVEL_M_ASL.value,
            CanonicalParameter.DISCHARGE_M3S.value,
            CanonicalParameter.RIVER_LEVEL_CM.value,
        ),
    )

    # Build continuous 1961–2100 multi-scenario trajectories (all 4 GWLs + P10/P90 fan)
    temp_series: list[MultiScenarioPoint] = []
    spei_series: list[MultiScenarioPoint] = []
    precip_series: list[MultiScenarioPoint] = []

    for yr in TRAJECTORY_YEARS:
        if yr < LIVE_YEAR:
            t, _, p_pct, spei = _local_point_metrics(
                request.latitude,
                request.longitude,
                elev_m,
                yr,
                request.scenario,
                request.season,
                EnsembleQuantile.P50,
            )
            temp_series.append(MultiScenarioPoint(year=yr, historical=t))
            spei_series.append(MultiScenarioPoint(year=yr, historical=spei))
            precip_series.append(MultiScenarioPoint(year=yr, historical=p_pct))
            continue

        # 2027 joins historical cleanly to all 4 future trajectories
        vals: dict[ClimateScenarioId, tuple[float, float, float]] = {}
        for sc in ClimateScenarioId:
            t_v, _, p_v, s_v = _local_point_metrics(
                request.latitude,
                request.longitude,
                elev_m,
                yr,
                sc,
                request.season,
                EnsembleQuantile.P50,
            )
            vals[sc] = (t_v, s_v, p_v)

        t_p10, _, p_p10, s_p10 = _local_point_metrics(
            request.latitude,
            request.longitude,
            elev_m,
            yr,
            request.scenario,
            request.season,
            EnsembleQuantile.P10,
        )
        t_p90, _, p_p90, s_p90 = _local_point_metrics(
            request.latitude,
            request.longitude,
            elev_m,
            yr,
            request.scenario,
            request.season,
            EnsembleQuantile.P90,
        )
        hist_t = vals[request.scenario][0] if yr == LIVE_YEAR else None
        hist_s = vals[request.scenario][1] if yr == LIVE_YEAR else None
        hist_p = vals[request.scenario][2] if yr == LIVE_YEAR else None

        temp_series.append(
            MultiScenarioPoint(
                year=yr,
                historical=hist_t,
                gwl_1_5=vals[ClimateScenarioId.GWL_1_5][0],
                gwl_2_0=vals[ClimateScenarioId.GWL_2_0][0],
                gwl_3_0=vals[ClimateScenarioId.GWL_3_0][0],
                gwl_4_0=vals[ClimateScenarioId.GWL_4_0][0],
                selected_p10=min(t_p10, t_p90),
                selected_p90=max(t_p10, t_p90),
            )
        )
        spei_series.append(
            MultiScenarioPoint(
                year=yr,
                historical=hist_s,
                gwl_1_5=vals[ClimateScenarioId.GWL_1_5][1],
                gwl_2_0=vals[ClimateScenarioId.GWL_2_0][1],
                gwl_3_0=vals[ClimateScenarioId.GWL_3_0][1],
                gwl_4_0=vals[ClimateScenarioId.GWL_4_0][1],
                selected_p10=min(s_p10, s_p90),
                selected_p90=max(s_p10, s_p90),
            )
        )
        precip_series.append(
            MultiScenarioPoint(
                year=yr,
                historical=hist_p,
                gwl_1_5=vals[ClimateScenarioId.GWL_1_5][2],
                gwl_2_0=vals[ClimateScenarioId.GWL_2_0][2],
                gwl_3_0=vals[ClimateScenarioId.GWL_3_0][2],
                gwl_4_0=vals[ClimateScenarioId.GWL_4_0][2],
                selected_p10=min(p_p10, p_p90),
                selected_p90=max(p_p10, p_p90),
            )
        )

    # Compute Climate Analog City ("Klimazwilling-Stadt") for the projected annual + summer climate
    proj_annual_c, _, _, _ = _local_point_metrics(
        lat=request.latitude,
        lon=request.longitude,
        elev_m=elev_m,
        year=resolved_year,
        scenario=request.scenario,
        season=SeasonId.ANNUAL,
        quantile=request.quantile,
    )
    proj_summer_c, _, _, _ = _local_point_metrics(
        lat=request.latitude,
        lon=request.longitude,
        elev_m=elev_m,
        year=resolved_year,
        scenario=request.scenario,
        season=SeasonId.SUMMER,
        quantile=request.quantile,
    )
    climate_analog = find_climate_analog(
        location_label=location_label,
        lat=request.latitude,
        lon=request.longitude,
        projected_annual_c=proj_annual_c,
        projected_summer_c=proj_summer_c,
        year=resolved_year,
        scenario=request.scenario,
    )

    return InspectResponse(
        latitude=round(request.latitude, 5),
        longitude=round(request.longitude, 5),
        elevation_m=elev_m,
        location_label=location_label,
        bundesland=bundesland,
        nearest_landmark_km=landmark_km,
        year=resolved_year,
        time_mode=time_mode,
        scenario=request.scenario,
        season=request.season,
        quantile=request.quantile,
        snowline_0c_elevation_m=snowline_m,
        kpis=kpis,
        climate_analog=climate_analog,
        enclosing_aquifer=enclosing_aquifer,
        nearest_weather_station=nearest_weather,
        nearest_hydro_station=nearest_hydro,
        trajectories=TrajectorySeriesBundle(
            temperature_c=temp_series,
            spei_3m=spei_series,
            precip_anomaly_pct=precip_series,
        ),
    )
