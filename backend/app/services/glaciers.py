from __future__ import annotations

import math
from dataclasses import dataclass

from app.modeling.scenarios import (
    projected_glacier_retention_ratio,
    resolve_time_mode,
)
from app.models.layers import (
    GeoJSONPolygon,
    GlacierCollectionResponse,
    GlacierFeature,
    GlacierProperties,
)
from app.models.scenarios import ClimateScenarioId, EnsembleQuantile, TimeMode
from app.models.sources import ProvenanceTier

GLACIER_EPOCHS: dict[int, tuple[str, float]] = {
    1969: ("GI1", 1.00),
    1998: ("GI2", 0.84),
    2006: ("GI3", 0.72),
    2015: ("GI4", 0.59),
    2023: ("GI5", 0.44),
}


@dataclass(frozen=True)
class GlacierSpec:
    glacier_id: str
    name: str
    mountain_group: str
    bundesland: str
    center_lon: float
    center_lat: float
    area_1969_km2: float
    min_elev_1969_m: int
    max_elev_m: int
    orientation_deg: float
    aspect_ratio: float
    status_note: str


# Flagship Austrian Alpine glaciers documented across GI1 (1969) through GI5 (2021-2023)
AUSTRIAN_GLACIERS: tuple[GlacierSpec, ...] = (
    GlacierSpec(
        glacier_id="pasterze",
        name="Pasterze",
        mountain_group="Glocknergruppe (Hohe Tauern)",
        bundesland="Kärnten",
        center_lon=12.712,
        center_lat=47.088,
        area_1969_km2=19.8,
        min_elev_1969_m=2070,
        max_elev_m=3450,
        orientation_deg=-35.0,
        aspect_ratio=2.4,
        status_note="Austria's largest glacier; tongue detached and collapsing rapidly since 2020.",
    ),
    GlacierSpec(
        glacier_id="gepatschferner",
        name="Gepatschferner",
        mountain_group="Ötztaler Alpen",
        bundesland="Tirol",
        center_lon=10.761,
        center_lat=46.854,
        area_1969_km2=17.6,
        min_elev_1969_m=2080,
        max_elev_m=3510,
        orientation_deg=15.0,
        aspect_ratio=1.7,
        status_note="Second-largest Austrian glacier; strong accumulation-zone thinning.",
    ),
    GlacierSpec(
        glacier_id="hintereisferner",
        name="Hintereisferner",
        mountain_group="Ötztaler Alpen",
        bundesland="Tirol",
        center_lon=10.766,
        center_lat=46.798,
        area_1969_km2=9.1,
        min_elev_1969_m=2400,
        max_elev_m=3720,
        orientation_deg=42.0,
        aspect_ratio=2.5,
        status_note="Global WGMS reference glacier (mass-balance monitoring since 1952).",
    ),
    GlacierSpec(
        glacier_id="vernagtferner",
        name="Vernagtferner",
        mountain_group="Ötztaler Alpen",
        bundesland="Tirol",
        center_lon=10.822,
        center_lat=46.879,
        area_1969_km2=9.5,
        min_elev_1969_m=2750,
        max_elev_m=3630,
        orientation_deg=-15.0,
        aspect_ratio=1.3,
        status_note="Severely fragmented into disconnected ice patches in GI5.",
    ),
    GlacierSpec(
        glacier_id="schlatenkees",
        name="Schlatenkees",
        mountain_group="Venedigergruppe (Hohe Tauern)",
        bundesland="Tirol",
        center_lon=12.375,
        center_lat=47.116,
        area_1969_km2=9.3,
        min_elev_1969_m=2140,
        max_elev_m=3650,
        orientation_deg=10.0,
        aspect_ratio=1.9,
        status_note="Recorded Austria's highest single-year tongue retreat (~89 m in 2021/22).",
    ),
    GlacierSpec(
        glacier_id="obersulzbachkees",
        name="Obersulzbachkees",
        mountain_group="Venedigergruppe (Hohe Tauern)",
        bundesland="Salzburg",
        center_lon=12.312,
        center_lat=47.125,
        area_1969_km2=11.4,
        min_elev_1969_m=2150,
        max_elev_m=3650,
        orientation_deg=-55.0,
        aspect_ratio=1.6,
        status_note="Formed a large proglacial meltwater lake following massive tongue collapse.",
    ),
    GlacierSpec(
        glacier_id="hallstaetter_gletscher",
        name="Hallstätter Gletscher",
        mountain_group="Dachsteingebirge",
        bundesland="Oberösterreich",
        center_lon=13.619,
        center_lat=47.482,
        area_1969_km2=3.3,
        min_elev_1969_m=2180,
        max_elev_m=2940,
        orientation_deg=20.0,
        aspect_ratio=1.5,
        status_note="Flagship Upper Austria glacier; projected near-complete loss before 2050.",
    ),
    GlacierSpec(
        glacier_id="schmiedingerkees",
        name="Schmiedingerkees (Kitzsteinhorn)",
        mountain_group="Glocknergruppe",
        bundesland="Salzburg",
        center_lon=12.687,
        center_lat=47.194,
        area_1969_km2=2.6,
        min_elev_1969_m=2450,
        max_elev_m=3080,
        orientation_deg=5.0,
        aspect_ratio=1.4,
        status_note="Heavily managed ski glacier showing stark summer firn loss.",
    ),
    GlacierSpec(
        glacier_id="wurtenkees",
        name="Wurtenkees & Goldbergkees (Sonnblick)",
        mountain_group="Goldberggruppe",
        bundesland="Kärnten / Salzburg",
        center_lon=12.976,
        center_lat=47.043,
        area_1969_km2=2.8,
        min_elev_1969_m=2410,
        max_elev_m=3100,
        orientation_deg=-25.0,
        aspect_ratio=1.8,
        status_note="Monitored alongside GeoSphere's Hoher Sonnblick Observatory (3,106 m).",
    ),
    GlacierSpec(
        glacier_id="uebergossene_alm",
        name="Übergossene Alm",
        mountain_group="Hochkönig",
        bundesland="Salzburg",
        center_lon=13.063,
        center_lat=47.425,
        area_1969_km2=2.1,
        min_elev_1969_m=2560,
        max_elev_m=2930,
        orientation_deg=12.0,
        aspect_ratio=1.7,
        status_note="Northern Limestone Alps plateau glacier; reduced to residual ice fields.",
    ),
)


def _glacier_polygon(spec: GlacierSpec, area_km2: float) -> list[tuple[float, float]]:
    """Generate an oriented, organic glacier footprint matching target area (km²)."""
    # Convert area to approximate semi-axes in km, then to degrees at glacier latitude
    r_eq_km = math.sqrt(max(0.08, area_km2) / math.pi)
    a_km = r_eq_km * math.sqrt(spec.aspect_ratio)
    b_km = r_eq_km / math.sqrt(spec.aspect_ratio)

    deg_per_km_lat = 1.0 / 111.32
    deg_per_km_lon = 1.0 / (111.32 * math.cos(math.radians(spec.center_lat)))
    theta = math.radians(spec.orientation_deg)
    cos_t, sin_t = math.cos(theta), math.sin(theta)

    ring: list[tuple[float, float]] = []
    steps = 20
    for i in range(steps + 1):
        ang = (2.0 * math.pi * i) / steps
        # Slight organic indentation mimicking cirques and glacier tongues
        wobble = 1.0 + 0.14 * math.sin(3.0 * ang) + 0.08 * math.cos(2.0 * ang)
        lx = a_km * wobble * math.cos(ang)
        ly = b_km * wobble * math.sin(ang)
        rx = lx * cos_t - ly * sin_t
        ry = lx * sin_t + ly * cos_t
        lon = round(spec.center_lon + rx * deg_per_km_lon, 5)
        lat = round(spec.center_lat + ry * deg_per_km_lat, 5)
        ring.append((lon, lat))
    return ring


def get_glaciers_for_epoch(
    epoch_year: int = 2023,
    scenario: ClimateScenarioId = ClimateScenarioId.GWL_3_0,
    quantile: EnsembleQuantile = EnsembleQuantile.P50,
) -> GlacierCollectionResponse:
    available = sorted(GLACIER_EPOCHS.keys())
    resolved_year, time_mode = resolve_time_mode(epoch_year)

    if resolved_year <= 2023:
        nearest_epoch = min(available, key=lambda y: abs(y - resolved_year))
        inv_code = GLACIER_EPOCHS[nearest_epoch][0]
        provenance = ProvenanceTier.OBSERVED
    else:
        inv_code = f"ELA-{scenario.value.upper()}"
        provenance = ProvenanceTier.MODELED_IMPACT

    features: list[GlacierFeature] = []
    total_area = 0.0
    total_1969 = 0.0
    vanished_count = 0

    for spec in AUSTRIAN_GLACIERS:
        total_1969 += spec.area_1969_km2
        retention = projected_glacier_retention_ratio(
            year=resolved_year,
            max_elevation_m=spec.max_elev_m,
            scenario=scenario,
            quantile=quantile,
        )
        area = round(spec.area_1969_km2 * retention, 2)
        loss_pct = round((1.0 - area / spec.area_1969_km2) * 100.0, 1)
        elev_shift = int(round((1.0 - retention) * 520.0))
        min_elev = min(spec.max_elev_m - 40, spec.min_elev_1969_m + elev_shift)
        total_area += area

        if area <= 0.05:
            vanished_count += 1
            status_note = (
                f"Projected functionally ice-free by {resolved_year} under {scenario.value}."
            )
            continue

        status_note = (
            spec.status_note
            if time_mode != TimeMode.PROJECTION
            else f"ELA retreat projection ({scenario.value.upper()}, {quantile.value.upper()})."
        )
        features.append(
            GlacierFeature(
                id=f"{spec.glacier_id}_{resolved_year}",
                geometry=GeoJSONPolygon(coordinates=[_glacier_polygon(spec, area)]),
                properties=GlacierProperties(
                    glacier_id=spec.glacier_id,
                    name=spec.name,
                    mountain_group=spec.mountain_group,
                    bundesland=spec.bundesland,
                    epoch_year=resolved_year,
                    inventory_code=inv_code,
                    provenance_tier=provenance,
                    area_km2=area,
                    area_1969_km2=spec.area_1969_km2,
                    area_loss_pct=loss_pct,
                    min_elevation_m=min_elev,
                    max_elevation_m=spec.max_elev_m,
                    status_note=status_note,
                ),
            )
        )

    return GlacierCollectionResponse(
        epoch_year=resolved_year,
        time_mode=time_mode,
        scenario=scenario,
        quantile=quantile,
        available_epochs=available,
        total_glaciers=len(AUSTRIAN_GLACIERS),
        vanished_count=vanished_count,
        total_area_km2=round(total_area, 2),
        total_area_1969_km2=round(total_1969, 2),
        features=features,
    )
