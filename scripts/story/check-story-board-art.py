#!/usr/bin/env python3
"""Check the shipped Story boards and playing pieces without starting the game."""

import argparse
import hashlib
import json
from pathlib import Path
import re
import runpy

from PIL import Image


ROOT = Path(__file__).resolve().parents[2]
STORY = ROOT / "app/assets/story"
PACKAGE = ROOT / "content/story/packages/act-one-invoices"
FULL_SIZE = (1080, 1920)
PHONE_SIZE = (540, 960)
BOARD_LIMIT = 120_000
TILE_CREAM = (255, 245, 223)
WEBP_COLOR_TOLERANCE = 8


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def exact_entries(actual, expected, label):
    missing = sorted(expected - actual)
    extra = sorted(actual - expected)
    if missing or extra:
        raise ValueError(f"{label}: {len(missing)} missing {missing[:4]}, {len(extra)} extra {extra[:4]}")


def shipped_chapters():
    saga = read_json(PACKAGE / "package.json")["saga"]
    arcs = [read_json(PACKAGE / "arcs" / f"{arc}.json") for arc in saga["arcs"]]
    chapters = [chapter for arc in arcs for chapter in arc["chapters"]]
    # The count moves as acts become cases (docs/story/rebuild-2026-12.md), so it is read from the package: the Saga
    # lists every chapter folder exactly once, and a chapter dropped from an arc (or a stray folder) fails here.
    if not chapters or len(set(chapters)) != len(chapters):
        raise ValueError("Saga must list its chapters once each")
    folders = {path.name for path in (PACKAGE / "chapters").iterdir() if (path / "chapter.json").is_file()}
    exact_entries(set(chapters), folders, "Saga chapters against chapter folders")
    return chapters, {arc["protagonistId"] for arc in arcs}


def check_image(path, size, image_format, seen, *, alpha=False, tiles=()):
    with Image.open(path) as image:
        if image.format != image_format or image.size != size:
            raise ValueError(f"{path.name}: expected {image_format} {size}, got {image.format} {image.size}")
        expected_mode = "RGBA" if alpha else "RGB"
        if image.mode != expected_mode:
            raise ValueError(f"{path.name}: expected {expected_mode}, got {image.mode}")
        pixels = image.load()
        if alpha:
            width, height = size
            corners = [(0, 0), (width - 1, 0), (0, height - 1), (width - 1, height - 1)]
            if image.getchannel("A").getextrema() != (0, 255) or any(pixels[point][3] for point in corners):
                raise ValueError(f"{path.name}: expected a visible piece on a transparent canvas")
        tolerance = WEBP_COLOR_TOLERANCE if image_format == "WEBP" else 0
        for name, (x, y) in tiles:
            # The renderer uses coordinates in full-size board pixels. Both
            # WebPs may vary by a few channel values around the cream center.
            pt = (round(x * size[0] / FULL_SIZE[0]), round(y * size[1] / FULL_SIZE[1]))
            if not (0 <= pt[0] < size[0] and 0 <= pt[1] < size[1]):
                raise ValueError(f"{path.name}: tile {name} center at {pt} is outside the canvas")
            pixel = pixels[pt]
            if max(abs(actual - target) for actual, target in zip(pixel, TILE_CREAM)) > tolerance:
                raise ValueError(f"{path.name}: tile {name} center at {pt} is {pixel}, expected cream")
        digest = hashlib.sha256(image.tobytes()).digest()
        if digest in seen:
            raise ValueError(f"{path.name}: same decoded pixels as {seen[digest]}")
        seen[digest] = path.name
    return path.stat().st_size


def check_boards(chapters, masters):
    board_dir = STORY / "boards"
    manifest = read_json(board_dir / "landmarks.json")
    expected = set(chapters)
    exact_entries(set(manifest), expected, "landmark manifest")
    compact_path = board_dir / "landmark-labels.json"
    compact = read_json(compact_path) if compact_path.is_file() else None
    if compact is not None:
        exact_entries(set(compact), expected, "runtime landmark labels")
    board_files = {f"{chapter}{suffix}.webp" for chapter in chapters for suffix in ("", "-540")}
    exact_entries({path.name for path in board_dir.glob("*.webp")}, board_files, "board WebPs")
    if masters is not None:
        if not masters.is_dir():
            raise ValueError(f"{masters}: PNG master directory does not exist")
        exact_entries({path.stem for path in masters.glob("*.png")}, expected, "board PNG masters")

    # Use the author's deterministic placement to verify every label and
    # coordinate, including the clearances from authored routes and spaces.
    renderer = runpy.run_path(str(ROOT / "scripts/story/render-story-boards.py"))
    designs = renderer["find_designs"](ROOT / "art-sources/story-board-design")
    exact_entries(set(designs), expected, "authored designs")
    full_images, phone_images, master_images = {}, {}, {}
    largest_full = largest_phone = centers = 0
    for chapter in chapters:
        folder = PACKAGE / "chapters" / chapter
        definition = read_json(folder / "chapter.json")
        board_path = folder / definition["board"]["file"]
        if read_json(board_path)["art"] != f"boards/{chapter}":
            raise ValueError(f"{chapter}: art key must be boards/{chapter}")
        board = renderer["read_board"](board_path)
        plates = renderer["place_landmarks"](chapter, board, designs[chapter])
        if len(plates) != 3 or len({plate.label.casefold() for plate in plates}) != 3:
            raise ValueError(f"{chapter}: expected three distinct landmarks")
        if manifest[chapter] != [plate.metadata() for plate in plates]:
            raise ValueError(f"{chapter}: landmark labels or bounds disagree with the authored placement")
        if compact is not None:
            labels = [
                [entry["label"], entry["labelX"], entry["labelY"], entry["bounds"]["width"]]
                for entry in manifest[chapter]
            ]
            if compact[chapter] != labels:
                raise ValueError(f"{chapter}: runtime landmark labels disagree with landmarks.json")
        tiles = board.points.items()
        full = check_image(board_dir / f"{chapter}.webp", FULL_SIZE, "WEBP", full_images, tiles=tiles)
        phone = check_image(board_dir / f"{chapter}-540.webp", PHONE_SIZE, "WEBP", phone_images, tiles=tiles)
        if max(full, phone) > BOARD_LIMIT:
            raise ValueError(f"{chapter}: board exceeds {BOARD_LIMIT:,} B (full {full:,}, phone {phone:,})")
        largest_full, largest_phone = max(largest_full, full), max(largest_phone, phone)
        centers += len(board.points) * 2
        if masters is not None:
            check_image(masters / f"{chapter}.png", (2160, 3840), "PNG", master_images, tiles=tiles)
            centers += len(board.points)
    return largest_full, largest_phone, centers


def check_pieces(protagonists):
    cards = read_json(ROOT / "app/data/cards.json")["cards"]
    names = {card["catalogId"]: card["name"] for card in cards if card["cardType"] == "Character"}
    peg_slugs = {re.sub(r"[^a-z0-9]+", "-", names[id].lower()).strip("-") for id in protagonists}
    if len(protagonists) != 41 or len(peg_slugs) != 41:
        raise ValueError("Saga must have 41 distinct protagonist peg slugs")
    groups = {
        "pegs": {key: (320, 440) for key in peg_slugs | {"neutral"}},
        "stamps": {key: (400, 400) for key in ("won", "seen", "paid", "rested", "filed")},
        "vignettes": {
            key: (1080, 720)
            for key in ("shop", "rest", "training", "treasure", "shortcut", "boss-gate", "door", "key")
        },
        "pieces": {
            **{f"die-{key}": (320, 320) for key in ("d6", "slow", "sprint", "third", "loaded", "pocket")},
            "wheel-rim": (480, 480),
            "wheel-hub": (192, 192),
            "wheel-pointer": (128, 192),
        },
    }
    seen, count = {}, 0
    for folder, sizes in groups.items():
        directory = STORY / folder
        exact_entries({path.stem for path in directory.glob("*.webp")}, set(sizes), folder)
        for key, size in sizes.items():
            check_image(directory / f"{key}.webp", size, "WEBP", seen, alpha=True)
            count += 1
    return count


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--masters-dir", type=Path, help="also check the 2160 × 3840 chapter PNGs in this directory",
    )
    args = parser.parse_args()
    try:
        chapters, protagonists = shipped_chapters()
        largest_full, largest_phone, centers = check_boards(chapters, args.masters_dir)
        pieces = check_pieces(protagonists)
    except (KeyError, OSError, ValueError) as error:
        parser.exit(1, f"Story art: {error}\n")
    masters = f", {len(chapters)} PNG masters" if args.masters_dir is not None else ""
    print(
        f"Story art: {len(chapters)} board pairs{masters}, {len(chapters) * 3} landmarks, "
        f"{centers:,} tile centers, {pieces} alpha pieces."
    )
    print(f"Largest board: {largest_full:,} B full, {largest_phone:,} B phone (limit {BOARD_LIMIT:,} B each).")


if __name__ == "__main__":
    main()
