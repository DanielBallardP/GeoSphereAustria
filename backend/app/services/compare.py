from __future__ import annotations

from app.db.repository import TelemetryRepository
from app.models.compare import (
    CompareDeltaSummary,
    CompareStateSnapshot,
    CompareSummaryResponse,
)
from app.models.scenarios import ClimateScenarioId, EnsembleQuantile, SeasonId
from app.services.climate_surface import build_climate_surface
from app.services.environmental_layers import build_hora_flood_layer
from app.services.glaciers import get_glaciers_for_epoch


def _build_snapshot(
    repo: TelemetryRepository,
    *,
    year: int,
    scenario: ClimateScenarioId,
    season: SeasonId,
    quantile: EnsembleQuantile,
) -> CompareStateSnapshot:
    # Coarser cell size (0.28°) gives instant sub-10ms national aggregate metrics
    surface = build_climate_surface(
        repo=repo,
        cell_size_deg=0.28,
        year=year,
        scenario=scenario,
        season=season,
        quantile=quantile,
    )
    glaciers = get_glaciers_for_epoch(
        epoch_year=year,
        scenario=scenario,
        quantile=quantile,
    )
    floods = build_hora_flood_layer(
        year=year,
        scenario=scenario,
        season=season,
        quantile=quantile,
    )
    mean_spei = (
        round(sum(c.spei_3m for c in surface.cells) / len(surface.cells), 2)
        if surface.cells
        else 0.0
    )
    hora_rp = (
        round(
            sum(f.properties.projected_return_period_yr for f in floods.features)
            / len(floods.features)
        )
        if floods.features
        else 100
    )
    return CompareStateSnapshot(
        year=surface.year,
        time_mode=surface.time_mode,
        scenario=surface.scenario,
        season=surface.season,
        quantile=surface.quantile,
        austria_mean_anomaly_c=round(surface.austria_mean_anomaly_c, 2),
        snowline_0c_elevation_m=surface.snowline_0c_elevation_m,
        glacier_area_km2=round(glaciers.total_area_km2, 2),
        glaciers_vanished=glaciers.vanished_count,
        total_glaciers=glaciers.total_glaciers,
        hora_hq100_projected_yr=int(hora_rp),
        mean_spei_3m=mean_spei,
    )


def build_compare_summary(
    repo: TelemetryRepository,
    *,
    year_a: int,
    scenario_a: ClimateScenarioId,
    season_a: SeasonId,
    quantile_a: EnsembleQuantile,
    year_b: int,
    scenario_b: ClimateScenarioId,
    season_b: SeasonId,
    quantile_b: EnsembleQuantile,
) -> CompareSummaryResponse:
    left = _build_snapshot(
        repo=repo,
        year=year_a,
        scenario=scenario_a,
        season=season_a,
        quantile=quantile_a,
    )
    right = _build_snapshot(
        repo=repo,
        year=year_b,
        scenario=scenario_b,
        season=season_b,
        quantile=quantile_b,
    )

    area_change_km2 = round(right.glacier_area_km2 - left.glacier_area_km2, 2)
    area_change_pct = (
        round((area_change_km2 / left.glacier_area_km2) * 100.0, 1)
        if left.glacier_area_km2 > 0
        else 0.0
    )

    delta = CompareDeltaSummary(
        temp_delta_c=round(right.austria_mean_anomaly_c - left.austria_mean_anomaly_c, 2),
        snowline_shift_m=right.snowline_0c_elevation_m - left.snowline_0c_elevation_m,
        glacier_area_change_km2=area_change_km2,
        glacier_area_change_pct=area_change_pct,
        hora_return_period_shift_yr=(
            right.hora_hq100_projected_yr - left.hora_hq100_projected_yr
        ),
        spei_delta=round(right.mean_spei_3m - left.mean_spei_3m, 2),
    )
    return CompareSummaryResponse(left=left, right=right, delta=delta)
