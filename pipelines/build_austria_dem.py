"""Build real ~1 km Austria Digital Elevation Model (DEM) from AWS Open Data Terrarium tiles.

Downloads the 28 public Web Mercator Zoom-8 Terrarium RGB tiles (SRTM / EU-DEM / Copernicus,
~400 m native resolution) covering all of Austria (9.45°–17.25° E, 46.30°–49.10° N),
decodes exact Terrarium elevation (R*256 + G + B/256 - 32768 m), and resamples onto a
regular WGS84 grid (620 x 280 ≈ 0.95 km x 1.1 km) saved as a compact zlib-compressed int16
binary file (~150 KB) with zero external runtime dependencies.

Binary format (little-endian):
  - Header (32 bytes): magic b"ATDEM001" (8B), width uint16, height uint16,
    west float32, south float32, east float32, north float32, reserved uint32 (4B)
  - Payload: zlib-compressed row-major int16 array (north-to-south, west-to-east) in meters ü. A.
"""

from __future__ import annotations

import array
import math
import struct
import zlib
from pathlib import Path

import httpx

TERRARIUM_URL = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"
ZOOM = 8
WEST, SOUTH, EAST, NORTH = 9.45, 46.30, 17.25, 49.10
GRID_WIDTH = 620
GRID_HEIGHT = 280
MAGIC = b"ATDEM001"


def _paeth(a: int, b: int, c: int) -> int:
    p = a + b - c
    pa = abs(p - a)
    pb = abs(p - b)
    pc = abs(p - c)
    if pa <= pb and pa <= pc:
        return a
    if pb <= pc:
        return b
    return c


def decode_png_rgb(raw_bytes: bytes) -> tuple[int, int, bytearray]:
    """Pure-stdlib PNG decoder for 8-bit RGB/RGBA Terrarium tiles (zero Pillow dependency)."""
    if raw_bytes[:8] != b"\x89PNG\r\n\x1a\n":
        raise ValueError("Invalid PNG header")
    pos = 8
    width = height = 0
    color_type = 2
    idat_parts: list[bytes] = []

    while pos < len(raw_bytes):
        length = struct.unpack(">I", raw_bytes[pos : pos + 4])[0]
        ctype = raw_bytes[pos + 4 : pos + 8]
        cdata = raw_bytes[pos + 8 : pos + 8 + length]
        pos += 12 + length
        if ctype == b"IHDR":
            width, height, bit_depth, color_type, _, _, interlace = struct.unpack(">IIBBBBB", cdata)
            if bit_depth != 8 or interlace != 0 or color_type not in (2, 6):
                raise ValueError(
                    f"Unsupported PNG format: bit_depth={bit_depth}, color_type={color_type}"
                )
        elif ctype == b"IDAT":
            idat_parts.append(cdata)
        elif ctype == b"IEND":
            break

    bpp = 3 if color_type == 2 else 4
    stride = width * bpp
    decompressed = zlib.decompress(b"".join(idat_parts))
    out = bytearray(width * height * bpp)

    src_pos = 0
    for row in range(height):
        filt = decompressed[src_pos]
        src_pos += 1
        row_start = row * stride
        prev_start = (row - 1) * stride
        for i in range(stride):
            x = decompressed[src_pos + i]
            a = out[row_start + i - bpp] if i >= bpp else 0
            b = out[prev_start + i] if row > 0 else 0
            c = out[prev_start + i - bpp] if (row > 0 and i >= bpp) else 0
            if filt == 0:
                val = x
            elif filt == 1:
                val = (x + a) & 0xFF
            elif filt == 2:
                val = (x + b) & 0xFF
            elif filt == 3:
                val = (x + ((a + b) >> 1)) & 0xFF
            elif filt == 4:
                val = (x + _paeth(a, b, c)) & 0xFF
            else:
                raise ValueError(f"Unsupported PNG filter {filt}")
            out[row_start + i] = val
        src_pos += stride

    return width, height, out


def _lon_lat_to_tile_px(lon: float, lat: float, z: int) -> tuple[int, int, int, int]:
    n = 1 << z
    xf = (lon + 180.0) / 360.0 * n
    lat_rad = math.radians(lat)
    yf = (1.0 - math.asinh(math.tan(lat_rad)) / math.pi) / 2.0 * n
    tx, ty = int(math.floor(xf)), int(math.floor(yf))
    px = min(255, max(0, int((xf - tx) * 256)))
    py = min(255, max(0, int((yf - ty) * 256)))
    return tx, ty, px, py


def build_austria_dem(output_path: Path) -> None:
    tx_min, ty_min, _, _ = _lon_lat_to_tile_px(WEST, NORTH, ZOOM)
    tx_max, ty_max, _, _ = _lon_lat_to_tile_px(EAST, SOUTH, ZOOM)

    tiles: dict[tuple[int, int], tuple[int, bytearray]] = {}
    total_tiles = (tx_max - tx_min + 1) * (ty_max - ty_min + 1)
    print(f"Downloading {total_tiles} Zoom-{ZOOM} AWS Terrarium DEM tiles covering Austria...")

    with httpx.Client(timeout=30.0) as client:
        for tx in range(tx_min, tx_max + 1):
            for ty in range(ty_min, ty_max + 1):
                url = TERRARIUM_URL.format(z=ZOOM, x=tx, y=ty)
                resp = client.get(url)
                resp.raise_for_status()
                w, h, pixels = decode_png_rgb(resp.content)
                bpp = len(pixels) // (w * h)
                tiles[(tx, ty)] = (bpp, pixels)

    grid = array.array("h", [0]) * (GRID_WIDTH * GRID_HEIGHT)
    lon_step = (EAST - WEST) / (GRID_WIDTH - 1)
    lat_step = (NORTH - SOUTH) / (GRID_HEIGHT - 1)

    min_elev = 9999
    max_elev = -9999

    for row in range(GRID_HEIGHT):
        lat = NORTH - row * lat_step
        row_offset = row * GRID_WIDTH
        for col in range(GRID_WIDTH):
            lon = WEST + col * lon_step
            tx, ty, px, py = _lon_lat_to_tile_px(lon, lat, ZOOM)
            bpp, pixels = tiles[(tx, ty)]
            idx = (py * 256 + px) * bpp
            r, g, b = pixels[idx], pixels[idx + 1], pixels[idx + 2]
            elev = int(round(r * 256.0 + g + b / 256.0 - 32768.0))
            elev = max(0, min(4000, elev))
            grid[row_offset + col] = elev
            if elev < min_elev:
                min_elev = elev
            if elev > max_elev:
                max_elev = elev

    header = struct.pack(
        "<8sHHffffI",
        MAGIC,
        GRID_WIDTH,
        GRID_HEIGHT,
        WEST,
        SOUTH,
        EAST,
        NORTH,
        0,
    )
    compressed = zlib.compress(grid.tobytes(), level=9)
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_bytes(header + compressed)
    size_kb = output_path.stat().st_size / 1024.0
    print(
        f"Wrote real Austria DEM ({GRID_WIDTH}x{GRID_HEIGHT}, "
        f"elev {min_elev}–{max_elev} m) to {output_path} ({size_kb:.1f} KB)"
    )


if __name__ == "__main__":
    root = Path(__file__).resolve().parents[1]
    build_austria_dem(root / "backend" / "app" / "data" / "austria_dem_1km.bin")
