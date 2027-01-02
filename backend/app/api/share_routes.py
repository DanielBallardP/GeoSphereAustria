"""Dynamic Open Graph social share preview pages & SVG summary cards for Austrian Gemeinden."""

from __future__ import annotations

from html import escape
from typing import Annotated
from urllib.parse import urlencode

from fastapi import APIRouter, Depends, Query, Request, Response
from fastapi.responses import HTMLResponse

from app.db.repository import TelemetryRepository
from app.modeling.scenarios import get_live_year
from app.models.inspect import InspectRequest
from app.models.scenarios import ClimateScenarioId, EnsembleQuantile, SeasonId
from app.services.inspector import inspect_austria_location
from app.services.runtime import get_telemetry_repository

share_router = APIRouter(tags=["share"])

SCENARIO_BADGE: dict[ClimateScenarioId, str] = {
    ClimateScenarioId.GWL_1_5: "+1,5 °C",
    ClimateScenarioId.GWL_2_0: "+2,0 °C",
    ClimateScenarioId.GWL_3_0: "+3,0 °C",
    ClimateScenarioId.GWL_4_0: "+4,0 °C",
}

FONT = "Segoe UI, Arial, sans-serif"


@share_router.get("/api/v1/share/og-card.svg")
def render_share_og_svg(
    repo: Annotated[TelemetryRepository, Depends(get_telemetry_repository)],
    lat: Annotated[float, Query(ge=45.4, le=49.9)] = 48.2356,
    lon: Annotated[float, Query(ge=8.2, le=18.4)] = 13.8231,
    year: Annotated[int | None, Query(ge=1961, le=2100)] = None,
    scenario: Annotated[ClimateScenarioId, Query()] = ClimateScenarioId.GWL_3_0,
    season: Annotated[SeasonId, Query()] = SeasonId.ANNUAL,
) -> Response:
    """Render a crisp 1200x630 Open Graph SVG climate card for any Austrian municipality."""
    target_year = year if year is not None else 2050
    report = inspect_austria_location(
        InspectRequest(
            latitude=lat,
            longitude=lon,
            year=target_year,
            scenario=scenario,
            season=season,
            quantile=EnsembleQuantile.P50,
        ),
        repo=repo,
    )
    kpis = {k.id: k for k in report.kpis}
    mean_t = kpis.get("mean_temp")
    hot_d = kpis.get("hot_days")
    snow_d = kpis.get("snow_days")
    analog = report.climate_analog

    title = escape(report.location_label)
    subtitle = escape(
        f"{report.bundesland} · ~{round(report.elevation_m)} m ü. A. · "
        f"{report.year} ({SCENARIO_BADGE[scenario]})"
    )
    delta_str = escape(
        f"{'+' if mean_t.delta >= 0 else ''}{mean_t.delta:.1f} °C"
        if mean_t is not None
        else "—"
    )
    hot_str = escape(f"{round(hot_d.selected_value)} Tage/Jahr" if hot_d is not None else "—")
    snow_str = escape(f"{round(snow_d.selected_value)} Tage/Jahr" if snow_d is not None else "—")
    snowline_str = escape(f"0 °C-Grenze ~{report.snowline_0c_elevation_m} m")
    analog_line = escape(
        f"Klimazwilling: ≈ {analog.city_name} ({analog.country})"
        if analog is not None
        else "KlimaAtlas 3D Österreich"
    )

    lines = [
        '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">',
        "  <defs>",
        '    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">',
        '      <stop offset="0%" stop-color="#0f172a"/>',
        '      <stop offset="55%" stop-color="#1e293b"/>',
        '      <stop offset="100%" stop-color="#0c4a6e"/>',
        "    </linearGradient>",
        '    <linearGradient id="accent" x1="0" y1="0" x2="1" y2="0">',
        '      <stop offset="0%" stop-color="#38bdf8"/>',
        '      <stop offset="50%" stop-color="#34d399"/>',
        '      <stop offset="100%" stop-color="#f59e0b"/>',
        "    </linearGradient>",
        "  </defs>",
        '  <rect width="1200" height="630" fill="url(#bg)"/>',
        '  <rect x="0" y="0" width="1200" height="10" fill="url(#accent)"/>',
        '  <rect x="56" y="48" width="1088" height="534" rx="28" fill="#0f172a"'
        ' fill-opacity="0.72" stroke="#334155" stroke-width="2"/>',
        '  <rect x="96" y="88" width="52" height="52" rx="14" fill="url(#accent)"/>',
        f'  <text x="122" y="122" font-family="{FONT}" font-size="22" font-weight="700"'
        ' fill="#0f172a" text-anchor="middle">AT</text>',
        f'  <text x="166" y="112" font-family="{FONT}" font-size="24" font-weight="700"'
        ' fill="#f8fafc">KlimaAtlas 3D Österreich</text>',
        f'  <text x="166" y="137" font-family="{FONT}" font-size="16" fill="#94a3b8">'
        "Interaktiver Digitaler Klimazwilling · CC BY 4.0 Open Data</text>",
        f'  <text x="96" y="224" font-family="{FONT}" font-size="52" font-weight="800"'
        f' fill="#ffffff">{title}</text>',
        f'  <text x="96" y="264" font-family="{FONT}" font-size="24"'
        f' fill="#38bdf8">{subtitle}</text>',
        '  <rect x="96" y="302" width="318" height="132" rx="18" fill="#1e293b"'
        ' stroke="#334155"/>',
        f'  <text x="122" y="340" font-family="{FONT}" font-size="16" fill="#94a3b8">'
        "ERWÄRMUNG GGÜ. 1991–2020</text>",
        f'  <text x="122" y="402" font-family="{FONT}" font-size="44" font-weight="800"'
        f' fill="#fbbf24">{delta_str}</text>',
        '  <rect x="441" y="302" width="318" height="132" rx="18" fill="#1e293b"'
        ' stroke="#334155"/>',
        f'  <text x="467" y="340" font-family="{FONT}" font-size="16" fill="#94a3b8">'
        "HITZETAGE (≥ 30 °C)</text>",
        f'  <text x="467" y="402" font-family="{FONT}" font-size="38" font-weight="800"'
        f' fill="#fb7185">{hot_str}</text>',
        '  <rect x="786" y="302" width="318" height="132" rx="18" fill="#1e293b"'
        ' stroke="#334155"/>',
        f'  <text x="812" y="340" font-family="{FONT}" font-size="16" fill="#94a3b8">'
        "SCHNEETAGE / SCHNEEGRENZE</text>",
        f'  <text x="812" y="390" font-family="{FONT}" font-size="32" font-weight="800"'
        f' fill="#7dd3fc">{snow_str}</text>',
        f'  <text x="812" y="418" font-family="{FONT}" font-size="16"'
        f' fill="#94a3b8">{snowline_str}</text>',
        '  <rect x="96" y="460" width="1008" height="68" rx="16" fill="#0c4a6e"'
        ' fill-opacity="0.55" stroke="#38bdf8" stroke-opacity="0.5"/>',
        f'  <text x="126" y="502" font-family="{FONT}" font-size="24" font-weight="700"'
        f' fill="#e0f2fe">{analog_line}</text>',
        f'  <text x="96" y="560" font-family="{FONT}" font-size="15" fill="#64748b">'
        "Datenquellen: GeoSphere Austria, eHYD/BMLUK, BEV, Statistik Austria, CCCA/ÖKS15"
        " (CC BY 4.0) · Vereinfachtes Klimamodell</text>",
        "</svg>",
    ]
    return Response(
        content="\n".join(lines),
        media_type="image/svg+xml; charset=utf-8",
        headers={"Cache-Control": "public, max-age=900, stale-while-revalidate=3600"},
    )


@share_router.get("/share", response_class=HTMLResponse)
def render_share_preview_page(
    request: Request,
    repo: Annotated[TelemetryRepository, Depends(get_telemetry_repository)],
    lat: Annotated[float, Query(ge=45.4, le=49.9)] = 48.2356,
    lon: Annotated[float, Query(ge=8.2, le=18.4)] = 13.8231,
    year: Annotated[int | None, Query(ge=1961, le=2100)] = None,
    scenario: Annotated[ClimateScenarioId, Query()] = ClimateScenarioId.GWL_3_0,
    season: Annotated[SeasonId, Query()] = SeasonId.ANNUAL,
) -> HTMLResponse:
    """Server-rendered Open Graph / Twitter Card landing page for shared Austrian municipalities."""
    target_year = year if year is not None else get_live_year()
    report = inspect_austria_location(
        InspectRequest(
            latitude=lat,
            longitude=lon,
            year=target_year,
            scenario=scenario,
            season=season,
            quantile=EnsembleQuantile.P50,
        ),
        repo=repo,
    )
    kpis = {k.id: k for k in report.kpis}
    mean_t = kpis.get("mean_temp")
    delta_txt = f"{'+' if mean_t.delta >= 0 else ''}{mean_t.delta:.1f} °C" if mean_t else ""
    analog = report.climate_analog

    og_title = f"Klimazukunft für {report.location_label}: {delta_txt} bis {report.year}"
    og_desc = (
        analog.summary_de
        if analog is not None
        else f"Interaktive 3D-Klimaprojektion für {report.location_label} ({report.bundesland})."
    )
    qs = urlencode(
        {
            "lat": f"{lat:.4f}",
            "lon": f"{lon:.4f}",
            "year": report.year,
            "scenario": scenario.value,
            "season": season.value,
        }
    )
    base_url = str(request.base_url).rstrip("/")
    og_image_url = f"{base_url}/api/v1/share/og-card.svg?{qs}"
    app_redirect_url = f"/?{qs}"

    html = "\n".join(
        [
            "<!doctype html>",
            '<html lang="de-AT">',
            "  <head>",
            '    <meta charset="UTF-8" />',
            '    <meta name="viewport" content="width=device-width, initial-scale=1.0" />',
            f"    <title>{escape(og_title)} — KlimaAtlas 3D Österreich</title>",
            f'    <meta name="description" content="{escape(og_desc)}" />',
            '    <meta property="og:type" content="website" />',
            '    <meta property="og:site_name" content="KlimaAtlas 3D Österreich" />',
            f'    <meta property="og:title" content="{escape(og_title)}" />',
            f'    <meta property="og:description" content="{escape(og_desc)}" />',
            f'    <meta property="og:image" content="{escape(og_image_url)}" />',
            '    <meta property="og:image:width" content="1200" />',
            '    <meta property="og:image:height" content="630" />',
            '    <meta name="twitter:card" content="summary_large_image" />',
            f'    <meta name="twitter:title" content="{escape(og_title)}" />',
            f'    <meta name="twitter:description" content="{escape(og_desc)}" />',
            f'    <meta name="twitter:image" content="{escape(og_image_url)}" />',
            f'    <meta http-equiv="refresh" content="0;url={escape(app_redirect_url)}" />',
            "  </head>",
            '  <body style="font-family:system-ui,sans-serif;background:#0f172a;'
            'color:#e2e8f0;padding:2rem">',
            f"    <h1>{escape(og_title)}</h1>",
            f"    <p>{escape(og_desc)}</p>",
            f'    <p><a href="{escape(app_redirect_url)}" style="color:#38bdf8">'
            "Interaktive 3D-Karte öffnen →</a></p>",
            "  </body>",
            "</html>",
        ]
    )
    return HTMLResponse(
        content=html,
        headers={"Cache-Control": "public, max-age=900, stale-while-revalidate=3600"},
    )
