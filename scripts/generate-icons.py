#!/usr/bin/env python3
"""Generate anti-aliased PNG launcher icons for SnapMark using only Python stdlib."""

import math
import os
import struct
import zlib

DENSITIES = {
    "mipmap-mdpi": 48,
    "mipmap-hdpi": 72,
    "mipmap-xhdpi": 96,
    "mipmap-xxhdpi": 144,
    "mipmap-xxxhdpi": 192,
}

BG = (0x18, 0x18, 0x16)
WHITE = (0xFF, 0xFF, 0xFF)
AMBER = (0xD9, 0x77, 0x06)


def blend(dst, src, alpha):
    if alpha <= 0.0:
        return dst
    if alpha >= 1.0:
        return src
    return (
        int(dst[0] * (1.0 - alpha) + src[0] * alpha + 0.5),
        int(dst[1] * (1.0 - alpha) + src[1] * alpha + 0.5),
        int(dst[2] * (1.0 - alpha) + src[2] * alpha + 0.5),
    )


def dist_segment(px, py, x1, y1, x2, y2):
    dx, dy = x2 - x1, y2 - y1
    len_sq = dx * dx + dy * dy
    if len_sq == 0:
        return math.hypot(px - x1, py - y1)
    t = max(0.0, min(1.0, ((px - x1) * dx + (py - y1) * dy) / len_sq))
    return math.hypot(px - (x1 + t * dx), py - (y1 + t * dy))


def sdf_round_rect(px, py, cx, cy, hw, hh, r):
    dx = abs(px - cx) - (hw - r)
    dy = abs(py - cy) - (hh - r)
    return math.hypot(max(dx, 0.0), max(dy, 0.0)) + min(max(dx, dy), 0.0) - r


def coverage(d, aa=0.025):
    return max(0.0, min(1.0, 0.5 - d / aa))


def render_icon(size):
    aa = 1.6 / size
    rows = []
    for y in range(size):
        row = bytearray([0])  # filter type 0
        py = (y + 0.5) / size
        for x in range(size):
            px = (x + 0.5) / size
            # Rounded square background mask
            d_bg = sdf_round_rect(px, py, 0.5, 0.5, 0.46, 0.46, 0.115)
            alpha_bg = coverage(d_bg, aa)
            if alpha_bg <= 0.0:
                row.extend((0, 0, 0, 0))
                continue

            col = BG

            # Photo frame outline (rounded rect)
            d_frame = abs(sdf_round_rect(px, py, 0.5, 0.5, 0.27, 0.21, 0.055)) - 0.028
            col = blend(col, WHITE, coverage(d_frame, aa))

            # Sun circle
            d_sun = math.hypot(px - 0.365, py - 0.425) - 0.036
            col = blend(col, WHITE, coverage(d_sun, aa))

            # Mountain polyline
            d_m1 = dist_segment(px, py, 0.28, 0.62, 0.42, 0.49) - 0.025
            d_m2 = dist_segment(px, py, 0.42, 0.49, 0.53, 0.585) - 0.025
            d_m3 = dist_segment(px, py, 0.53, 0.585, 0.62, 0.50) - 0.025
            d_m4 = dist_segment(px, py, 0.62, 0.50, 0.72, 0.62) - 0.025
            d_mtn = min(d_m1, d_m2, d_m3, d_m4)
            col = blend(col, WHITE, coverage(d_mtn, aa))

            # Signature amber diagonal watermark slash with subtle cutout gap
            d_slash = dist_segment(px, py, 0.24, 0.78, 0.76, 0.22)
            col = blend(col, BG, coverage(d_slash - 0.056, aa))
            col = blend(col, AMBER, coverage(d_slash - 0.033, aa))

            row.extend((col[0], col[1], col[2], int(alpha_bg * 255 + 0.5)))
        rows.append(bytes(row))

    raw = b"".join(rows)

    def chunk(tag, data):
        return (
            struct.pack(">I", len(data))
            + tag
            + data
            + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)
        )

    ihdr = struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)
    return (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", ihdr)
        + chunk(b"IDAT", zlib.compress(raw, 9))
        + chunk(b"IEND", b"")
    )


def main():
    root = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "android", "res")
    for folder, size in DENSITIES.items():
        out_dir = os.path.join(root, folder)
        os.makedirs(out_dir, exist_ok=True)
        out_path = os.path.join(out_dir, "ic_launcher.png")
        with open(out_path, "wb") as f:
            f.write(render_icon(size))
        print(f"Generated {out_path} ({size}x{size})")


if __name__ == "__main__":
    main()
