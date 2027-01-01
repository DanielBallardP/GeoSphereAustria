"""Pure-Python coordinate conversion from Austrian MGI / Gauß-Krüger (EPSG:31254–31259) to WGS84.

Implements inverse Transverse Mercator on the Bessel 1841 ellipsoid followed by the official
BEV / EPSG:1618 7-parameter Helmert transformation (MGI -> WGS84), achieving sub-meter accuracy
across Austria with zero native C/PROJ dependencies.
"""

from __future__ import annotations

import math

# Bessel 1841 ellipsoid parameters (used by Austrian MGI datum)
_BESSEL_A = 6377397.155
_BESSEL_F = 1.0 / 299.1528128
_BESSEL_E2 = 2.0 * _BESSEL_F - _BESSEL_F**2
_BESSEL_EP2 = _BESSEL_E2 / (1.0 - _BESSEL_E2)

# WGS84 ellipsoid parameters
_WGS84_A = 6378137.0
_WGS84_F = 1.0 / 298.257223563
_WGS84_E2 = 2.0 * _WGS84_F - _WGS84_F**2

# Official BEV / EPSG:1618 7-parameter Helmert shift (MGI -> WGS84, Position Vector convention)
_DX = 577.326
_DY = 90.129
_DZ = 463.919
_RX = math.radians(5.137 / 3600.0)
_RY = math.radians(1.474 / 3600.0)
_RZ = math.radians(5.297 / 3600.0)
_DS = 2.4232e-6

# Austrian MGI / Gauß-Krüger EPSG zones: (central_meridian_deg, false_easting, false_northing)
AUSTRIAN_GK_ZONES: dict[str, tuple[float, float, float]] = {
    "EPSG:31254": (10.333333333333334, 0.0, -5000000.0),  # MGI / Austria GK West
    "EPSG:31255": (13.333333333333334, 0.0, -5000000.0),  # MGI / Austria GK Central
    "EPSG:31256": (16.333333333333334, 0.0, -5000000.0),  # MGI / Austria GK East
    "EPSG:31257": (10.333333333333334, 150000.0, -5000000.0),  # MGI / Austria GK M28
    "EPSG:31258": (13.333333333333334, 450000.0, -5000000.0),  # MGI / Austria GK M31
    "EPSG:31259": (16.333333333333334, 750000.0, -5000000.0),  # MGI / Austria GK M34
}


def _inverse_transverse_mercator_bessel(
    easting: float,
    northing: float,
    central_meridian_deg: float,
    false_easting: float,
    false_northing: float,
) -> tuple[float, float]:
    """Return (lat_rad, lon_rad) on Bessel 1841 ellipsoid."""
    x = easting - false_easting
    y = northing - false_northing

    e1 = (1.0 - math.sqrt(1.0 - _BESSEL_E2)) / (1.0 + math.sqrt(1.0 - _BESSEL_E2))
    mu = y / (
        _BESSEL_A
        * (
            1.0
            - _BESSEL_E2 / 4.0
            - 3.0 * (_BESSEL_E2**2) / 64.0
            - 5.0 * (_BESSEL_E2**3) / 256.0
        )
    )

    phi1 = (
        mu
        + (3.0 * e1 / 2.0 - 27.0 * (e1**3) / 32.0) * math.sin(2.0 * mu)
        + (21.0 * (e1**2) / 16.0 - 55.0 * (e1**4) / 32.0) * math.sin(4.0 * mu)
        + (151.0 * (e1**3) / 96.0) * math.sin(6.0 * mu)
        + (1097.0 * (e1**4) / 512.0) * math.sin(8.0 * mu)
    )

    sin_phi1 = math.sin(phi1)
    cos_phi1 = math.cos(phi1)
    tan_phi1 = math.tan(phi1)

    c1 = _BESSEL_EP2 * (cos_phi1**2)
    t1 = tan_phi1**2
    n1 = _BESSEL_A / math.sqrt(1.0 - _BESSEL_E2 * (sin_phi1**2))
    r1 = _BESSEL_A * (1.0 - _BESSEL_E2) / ((1.0 - _BESSEL_E2 * (sin_phi1**2)) ** 1.5)
    d = x / n1

    lat = phi1 - (n1 * tan_phi1 / r1) * (
        (d**2) / 2.0
        - (5.0 + 3.0 * t1 + 10.0 * c1 - 4.0 * (c1**2) - 9.0 * _BESSEL_EP2) * (d**4) / 24.0
        + (61.0 + 90.0 * t1 + 298.0 * c1 + 45.0 * (t1**2) - 252.0 * _BESSEL_EP2 - 3.0 * (c1**2))
        * (d**6)
        / 720.0
    )

    lon = math.radians(central_meridian_deg) + (
        d
        - (1.0 + 2.0 * t1 + c1) * (d**3) / 6.0
        + (5.0 - 2.0 * c1 + 28.0 * t1 - 3.0 * (c1**2) + 8.0 * _BESSEL_EP2 + 24.0 * (t1**2))
        * (d**5)
        / 120.0
    ) / cos_phi1

    return lat, lon


def mgi_gk_to_wgs84(easting: float, northing: float, epsg_code: str) -> tuple[float, float]:
    """Convert Austrian MGI Gauß-Krüger (easting, northing) to WGS84 (latitude, longitude)."""
    code = epsg_code.strip().upper()
    if code == "EPSG:4326":
        return northing, easting
    if code not in AUSTRIAN_GK_ZONES:
        raise ValueError(f"Unsupported Austrian CRS code: {epsg_code}")

    lon0, fe, fn = AUSTRIAN_GK_ZONES[code]
    lat_b, lon_b = _inverse_transverse_mercator_bessel(easting, northing, lon0, fe, fn)

    # Geodetic (Bessel 1841) -> Geocentric ECEF
    sin_lat = math.sin(lat_b)
    cos_lat = math.cos(lat_b)
    n_b = _BESSEL_A / math.sqrt(1.0 - _BESSEL_E2 * (sin_lat**2))
    xb = n_b * cos_lat * math.cos(lon_b)
    yb = n_b * cos_lat * math.sin(lon_b)
    zb = n_b * (1.0 - _BESSEL_E2) * sin_lat

    # 7-parameter Helmert transformation (Position Vector convention: MGI -> WGS84)
    scale = 1.0 + _DS
    xw = _DX + scale * (xb - _RZ * yb + _RY * zb)
    yw = _DY + scale * (_RZ * xb + yb - _RX * zb)
    zw = _DZ + scale * (-_RY * xb + _RX * yb + zb)

    # Geocentric ECEF -> Geodetic (WGS84, iterative Bowring/Heiskanen)
    p = math.hypot(xw, yw)
    lon_w = math.atan2(yw, xw)
    lat_w = math.atan2(zw, p * (1.0 - _WGS84_E2))
    for _ in range(6):
        sin_w = math.sin(lat_w)
        n_w = _WGS84_A / math.sqrt(1.0 - _WGS84_E2 * (sin_w**2))
        lat_w = math.atan2(zw + _WGS84_E2 * n_w * sin_w, p)

    return round(math.degrees(lat_w), 6), round(math.degrees(lon_w), 6)
