#!/usr/bin/env python3
"""Fighter sprite audit (docs/art/sprite-audit-2026-12.md): for every pack in app/assets/fighters/*/sprites, the canvas,
the feet (bottom of the opaque figure as a share of the canvas height), poses whose feet drift from the roster's ground
line, transparent corners and weight. Report only.

    python3 scripts/measure/sprite-audit.py            # one line per pack
    python3 scripts/measure/sprite-audit.py --json     # every file, as JSON
"""
import json, os, statistics, sys
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "app", "assets", "fighters")
GROUND = 0.991  # the roster's ground line: where the feet of almost every pose sit
DRIFT = 0.02    # a pose whose feet are more than 2% of the canvas above the line is listed


def measure(path):
    image = Image.open(path)
    image.load()
    alpha = image.convert("RGBA").getchannel("A")
    width, height = image.size
    box = alpha.point(lambda value: 255 if value > 16 else 0).getbbox()
    corners = [alpha.getpixel(point) for point in ((0, 0), (width - 1, 0), (0, height - 1), (width - 1, height - 1))]
    return {"size": [width, height], "mode": image.mode, "feet": round(box[3] / height, 3) if box else None,
            "clearCorners": max(corners) <= 16, "bytes": os.path.getsize(path)}


def main():
    report = {}
    for slug in sorted(os.listdir(ROOT)):
        folder = os.path.join(ROOT, slug, "sprites")
        if not os.path.isdir(folder):
            continue
        report[slug] = {name: measure(os.path.join(folder, name)) for name in sorted(os.listdir(folder)) if name.endswith((".webp", ".png"))}
    if "--json" in sys.argv:
        print(json.dumps(report, indent=1))
        return
    for slug, files in report.items():
        canvases = sorted({tuple(row["size"]) for row in files.values()})
        feet = [row["feet"] for row in files.values() if row["feet"]]
        drift = [name for name, row in files.items() if row["feet"] and row["feet"] < GROUND - DRIFT]
        opaque = [name for name, row in files.items() if not row["clearCorners"]]
        kb = sum(row["bytes"] for row in files.values()) / 1024
        print(f"{slug}: {len(files)} poses, canvas {canvases}, feet median {statistics.median(feet):.3f}, "
              f"{len(drift)} off the line{(' (' + ', '.join(drift[:6]) + (' …' if len(drift) > 6 else '') + ')') if drift else ''}, "
              f"{len(opaque)} with opaque corners, {kb / len(files):.0f} KB a pose")


if __name__ == "__main__":
    main()
