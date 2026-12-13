#!/usr/bin/env python3
"""Render Story standees, outcome stamps, space illustrations and dice accessories.

Usage: python3 scripts/story/render-story-pieces.py
Use --masters DIR to export the full-size transparent PNG sources as well.
Requires Pillow with WebP support.
"""

import argparse
import json
import re
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageOps


ROOT = Path(__file__).resolve().parents[2]
INK = "#243247"
DEEP = "#161f2d"
CREAM = "#fffaf0"
PAPER = "#f3e4c7"
MANILA = "#dfc49a"
BRASS = "#b8823f"
EMBER = "#b65035"
SLATE = "#788da5"
OCEAN = "#53728b"
PLUM = "#755779"
RUST = "#9b483e"


class Drawing:
    """Paint on a small logical grid, then downsample the result for the game."""

    def __init__(self, size, scale):
        self.scale = scale
        self.image = Image.new("RGBA", tuple(value * scale for value in size))
        self.draw = ImageDraw.Draw(self.image)

    def box(self, values):
        return tuple(round(value * self.scale) for value in values)

    def rect(self, pos, color, *, radius=0, edge=None, width=1):
        self.draw.rounded_rectangle(
            self.box(pos), radius=round(radius * self.scale), fill=color,
            outline=edge, width=round(width * self.scale),
        )

    def ellipse(self, pos, color, edge=None, width=1):
        self.draw.ellipse(self.box(pos), fill=color, outline=edge, width=round(width * self.scale))

    def polygon(self, points, color, edge=None, width=1):
        self.draw.polygon(
            [self.box(point) for point in points], fill=color, outline=edge,
            width=round(width * self.scale),
        )

    def line(self, points, color, width=1):
        self.draw.line([self.box(point) for point in points], fill=color, width=round(width * self.scale), joint="curve")

    def arc(self, pos, start, end, color, width=1):
        self.draw.arc(self.box(pos), start=start, end=end, fill=color, width=round(width * self.scale))


def transparent_halo(image, pixels):
    """Add a narrow paper edge and ink separation for both site themes."""
    mask = image.getchannel("A")
    outer = Image.new("RGBA", image.size, CREAM)
    outer.putalpha(mask.filter(ImageFilter.MaxFilter(2 * pixels + 1)))
    ink = Image.new("RGBA", image.size, INK)
    ink.putalpha(mask.filter(ImageFilter.MaxFilter(2 * max(1, pixels // 2) + 1)))
    outer.alpha_composite(ink)
    outer.alpha_composite(image)
    return outer


# Most figures can crop at their lower ribs. The paper creatures, ghosts and
# composite fighters keep a larger slice so their identifying shapes remain.
BUST_DEPTH = {
    "baron-von-backflip": 0.65,
    "boo-fu": 0.77,
    "ink-fist": 0.73,
    "miss-direction": 0.74,
    "paper-crane": 0.83,
    "sentry-bobby": 0.67,
    "sir-kixalot": 0.72,
    "three-squirrels-in-one-gi": 0.87,
    "wavey-davey": 0.81,
    "whirlwind-wynn": 0.74,
}

APPROVED_STANDEES = ("auntie-parry", "master-bento-blitz", "neutral")
BASE_COLORS = (EMBER, BRASS, OCEAN, PLUM, RUST)


def portrait_bust(path, slug):
    with Image.open(path) as source:
        portrait = source.convert("RGBA")
    alpha = portrait.getchannel("A")
    # Retain the source’s useful translucency and discard tiny faint matte noise.
    portrait.putalpha(alpha.point(lambda value: value if value >= 30 else 0))
    x0, y0, x1, y1 = alpha.point(lambda value: 255 if value >= 100 else 0).getbbox()
    lower = y0 + round((y1 - y0) * BUST_DEPTH.get(slug, 0.63))
    bust = portrait.crop((x0, y0, x1, lower))
    trimmed = bust.getchannel("A").getbbox()
    return ImageOps.contain(bust.crop(trimmed), (468, 430), Image.Resampling.LANCZOS)


def standee(path, slug, color):
    art = Drawing((320, 440), 2)
    art.ellipse((45, 360, 275, 421), INK, CREAM, 2)
    art.ellipse((55, 351, 265, 402), color, CREAM, 2)
    art.arc((66, 355, 254, 396), 204, 320, PAPER, 1.5)
    art.rect((132, 301, 188, 380), INK, radius=11, edge=CREAM, width=2)

    bust = portrait_bust(path, slug)
    canvas = Image.new("RGBA", art.image.size)
    canvas.alpha_composite(bust, ((canvas.width - bust.width) // 2, 669 - bust.height))
    art.image.alpha_composite(transparent_halo(canvas, 8))
    return art.image


def stamp(name, color):
    art = Drawing((400, 400), 2)
    art.rect((37, 131, 363, 269), CREAM, radius=14)
    art.rect((43, 137, 357, 263), None, radius=11, edge=color, width=7)
    art.rect((56, 150, 344, 250), None, radius=6, edge=color, width=2)
    try:
        font = ImageFont.truetype("DejaVuSansCondensed-Bold.ttf", 67 * art.scale)
    except OSError:
        font = ImageFont.load_default(size=67 * art.scale)
    art.draw.text(art.box((200, 198)), name.upper(), font=font, fill=color, anchor="mm")
    # Fixed flecks simulate dry ink without making the small label difficult to read.
    for x, y, width in ((69, 139, 5), (91, 146, 3), (324, 245, 5), (290, 260, 4), (305, 159, 3)):
        art.rect((x, y, x + width, y + 2), CREAM)
    return art.image.rotate(-8, resample=Image.Resampling.BICUBIC)


def vignette(draw_scene):
    art = Drawing((360, 240), 6)
    art.polygon([(29, 29), (334, 32), (341, 204), (27, 211)], CREAM)
    art.polygon([(36, 35), (325, 38), (334, 199), (33, 204)], INK)
    art.polygon([(27, 26), (311, 26), (330, 45), (330, 193), (312, 207), (27, 207)], CREAM, INK, 2)
    art.polygon([(37, 35), (310, 35), (320, 48), (320, 188), (307, 198), (37, 198)], PAPER)
    art.line([(45, 169), (309, 169)], MANILA, 2)
    art.line([(54, 184), (302, 184)], MANILA, 2)
    draw_scene(art)
    return art.image


def vending(art):
    art.polygon([(111, 53), (212, 53), (242, 71), (242, 189), (138, 189), (111, 171)], INK, DEEP, 3)
    art.polygon([(116, 49), (212, 49), (229, 66), (229, 176), (116, 176)], EMBER, INK, 3)
    art.rect((126, 62, 203, 122), SLATE, radius=4, edge=INK, width=3)
    art.rect((134, 69, 196, 114), INK, radius=2)
    for x, color in ((141, BRASS), (161, CREAM), (181, RUST)):
        art.rect((x, 74, x + 12, 92), color, radius=2)
        art.line([(x + 2, 78), (x + 10, 78)], MANILA, 1.8)
    art.line([(137, 95), (194, 95)], SLATE, 2)
    for x in (140, 156, 172):
        art.rect((x, 100, x + 13, 109), MANILA, radius=1)
    art.rect((209, 75, 220, 103), INK, radius=2)
    art.line([(212, 81), (217, 81)], CREAM, 2)
    art.ellipse((210, 109, 220, 119), BRASS, INK, 1.5)
    art.rect((135, 140, 207, 165), INK, radius=3, edge=MANILA, width=2)
    art.polygon([(148, 145), (194, 145), (190, 156), (153, 156)], SLATE)
    art.ellipse((250, 174, 270, 186), BRASS, INK, 2)
    art.ellipse((264, 164, 283, 176), MANILA, INK, 2)


def dinner(art):
    art.polygon([(102, 137), (118, 137), (111, 188), (99, 188)], INK)
    art.polygon([(245, 138), (261, 138), (267, 188), (254, 188)], INK)
    art.ellipse((69, 101, 291, 165), RUST, INK, 3)
    art.ellipse((69, 89, 291, 153), MANILA, INK, 3)
    art.ellipse((81, 104, 130, 134), CREAM, INK, 2)
    art.ellipse((230, 104, 279, 134), CREAM, INK, 2)
    art.ellipse((92, 110, 119, 126), PAPER, BRASS, 1)
    art.ellipse((241, 110, 268, 126), PAPER, BRASS, 1)
    art.ellipse((126, 89, 234, 144), INK, DEEP, 3)
    art.ellipse((125, 84, 235, 131), EMBER, INK, 3)
    art.ellipse((160, 87, 199, 101), RUST, INK, 2)
    art.rect((171, 82, 190, 95), BRASS, radius=4, edge=INK, width=2)
    art.arc((156, 58, 178, 82), 180, 340, OCEAN, 2)
    art.arc((183, 50, 204, 78), 205, 350, OCEAN, 2)
    art.line([(129, 133), (139, 147)], INK, 2)
    art.line([(233, 134), (224, 148)], INK, 2)


def dummy(art):
    art.ellipse((121, 170, 239, 195), INK, DEEP, 2)
    art.ellipse((127, 159, 233, 184), OCEAN, INK, 3)
    art.rect((170, 139, 190, 176), INK, radius=4)
    art.polygon([(128, 98), (152, 82), (210, 82), (234, 100), (226, 144), (200, 151), (160, 151), (133, 145)], MANILA, INK, 3)
    art.rect((151, 48, 209, 111), PAPER, radius=13, edge=INK, width=3)
    art.rect((164, 75, 173, 79), INK, radius=2)
    art.rect((187, 75, 196, 79), INK, radius=2)
    art.line([(174, 89), (188, 89)], BRASS, 2)
    art.ellipse((158, 111, 202, 145), EMBER, INK, 2)
    art.ellipse((169, 119, 191, 137), CREAM)
    art.ellipse((176, 124, 184, 132), RUST)


def lost_property(art):
    art.polygon([(90, 56), (248, 56), (267, 74), (267, 187), (90, 187)], INK)
    art.rect((83, 51, 251, 173), OCEAN, radius=3, edge=INK, width=3)
    art.rect((94, 64, 239, 121), DEEP, radius=2)
    art.rect((94, 128, 239, 161), SLATE, radius=3, edge=INK, width=2)
    art.rect((143, 135, 191, 147), BRASS, radius=2, edge=INK, width=1.5)
    art.rect((154, 138, 180, 144), CREAM, radius=1)
    art.ellipse((103, 84, 171, 112), EMBER, CREAM, 2)
    art.ellipse((125, 82, 150, 92), RUST, CREAM, 1.5)
    art.polygon([(175, 77), (216, 77), (216, 98), (232, 100), (233, 118), (193, 115), (181, 103)], BRASS, CREAM, 2)
    art.line([(186, 97), (217, 109)], PAPER, 2)
    art.ellipse((216, 71, 232, 84), None, CREAM, 2)


def tube(art):
    art.line([(76, 154), (126, 154), (157, 123), (157, 99), (195, 62), (275, 62)], INK, 39)
    art.line([(76, 154), (126, 154), (157, 123), (157, 99), (195, 62), (275, 62)], SLATE, 30)
    art.line([(79, 150), (125, 150), (153, 122), (153, 99), (195, 58), (270, 58)], PAPER, 5)
    for box in ((67, 136, 83, 173), (267, 44, 282, 81)):
        art.rect(box, BRASS, radius=4, edge=INK, width=3)
    art.polygon([(173, 111), (205, 81), (221, 87), (225, 100), (193, 128), (177, 124)], EMBER, INK, 2)
    art.line([(184, 124), (216, 94)], CREAM, 3)
    art.rect((121, 169, 231, 185), MANILA, radius=4, edge=INK, width=2)
    art.rect((128, 163, 224, 177), PAPER, radius=4, edge=INK, width=2)


def boss_gate(art):
    art.rect((70, 174, 292, 191), INK, radius=3)
    art.rect((82, 63, 278, 176), INK, radius=5, edge=DEEP, width=3)
    art.rect((102, 77, 258, 171), RUST, radius=2, edge=BRASS, width=3)
    art.rect((94, 63, 107, 178), BRASS, radius=3, edge=INK, width=2)
    art.rect((251, 63, 264, 178), BRASS, radius=3, edge=INK, width=2)
    art.line([(180, 80), (180, 170)], INK, 4)
    art.line([(108, 151), (178, 95)], INK, 4)
    art.line([(183, 95), (249, 151)], INK, 4)
    art.polygon([(68, 58), (292, 58), (276, 77), (84, 77)], EMBER, INK, 3)
    art.ellipse((159, 42, 201, 80), BRASS, INK, 3)
    art.ellipse((167, 49, 193, 73), CREAM, INK, 1.6)
    art.polygon([(180, 52), (184, 59), (190, 62), (183, 65), (180, 71), (176, 65), (170, 62), (177, 58)], INK)
    art.ellipse((166, 124, 174, 132), BRASS)
    art.ellipse((187, 124, 195, 132), BRASS)


def locked_door(art):
    art.polygon([(106, 47), (235, 47), (249, 64), (249, 191), (106, 191)], INK)
    art.rect((107, 47, 231, 178), BRASS, radius=3, edge=INK, width=3)
    art.rect((120, 59, 218, 177), OCEAN, radius=2, edge=INK, width=3)
    art.rect((132, 72, 205, 110), SLATE, radius=3, edge=INK, width=3)
    art.rect((135, 119, 204, 163), None, radius=2, edge=INK, width=2)
    art.rect((195, 116, 213, 142), BRASS, radius=3, edge=INK, width=2)
    art.ellipse((200, 121, 208, 129), INK)
    art.polygon([(204, 127), (207, 137), (201, 137)], INK)
    art.rect((99, 173, 238, 187), MANILA, radius=3, edge=INK, width=2)


def lanyard_key(art):
    art.arc((88, 53, 235, 146), 174, 500, INK, 15)
    art.arc((88, 53, 235, 146), 174, 500, OCEAN, 9)
    art.line([(225, 96), (245, 117), (224, 129)], INK, 13)
    art.line([(225, 96), (245, 117), (224, 129)], OCEAN, 8)
    art.polygon([(84, 143), (125, 143), (141, 159), (124, 177), (84, 177)], RUST, INK, 2)
    art.ellipse((126, 154, 134, 162), CREAM, INK, 1)
    art.ellipse((207, 109, 236, 139), None, INK, 4)
    art.polygon([(208, 126), (218, 137), (178, 176), (169, 169), (174, 163), (168, 158), (178, 149), (184, 154)], BRASS, INK, 3)
    art.ellipse((193, 116, 223, 146), BRASS, INK, 3)
    art.ellipse((201, 123, 215, 137), PAPER, INK, 2)


VIGNETTES = {
    "shop": vending,
    "rest": dinner,
    "training": dummy,
    "treasure": lost_property,
    "shortcut": tube,
    "boss-gate": boss_gate,
    "door": locked_door,
    "key": lanyard_key,
}


def die(kind, color):
    art = Drawing((320, 320), 2)
    art.rect((26, 29, 293, 301), CREAM, radius=51)
    art.rect((31, 35, 287, 296), INK, radius=46)
    art.rect((32, 25, 279, 274), color, radius=47, edge=INK, width=5)
    art.rect((47, 36, 267, 251), PAPER, radius=36, edge=INK, width=4)
    art.rect((59, 47, 254, 239), CREAM, radius=27, edge=MANILA, width=3)
    art.arc((55, 45, 258, 244), 196, 312, "#ffffff", 4)
    # Corner accents identify dice independently of the colored edge.
    if kind == "slow":
        for y in (241, 251, 261):
            art.line([(71, y), (117, y)], OCEAN, 4)
    elif kind == "sprint":
        for x in (67, 87, 107):
            art.polygon([(x, 246), (x + 18, 246), (x + 29, 256), (x + 18, 265), (x, 265), (x + 11, 256)], CREAM)
    elif kind == "third":
        for x in (88, 109, 130):
            art.polygon([(x, 246), (x + 9, 255), (x, 264), (x - 9, 255)], CREAM)
    elif kind == "loaded":
        art.polygon([(218, 241), (249, 241), (249, 256), (236, 266), (218, 266)], INK)
        art.ellipse((229, 245, 241, 257), BRASS, CREAM, 2)
    elif kind == "pocket":
        art.polygon([(214, 225), (253, 225), (253, 255), (214, 264)], SLATE, INK, 2)
        art.line([(221, 239), (244, 235)], CREAM, 3)
    return art.image


def wheel_rim():
    art = Drawing((240, 240), 5)
    art.ellipse((2, 2, 238, 238), CREAM)
    art.ellipse((4, 4, 236, 236), INK)
    art.ellipse((8, 8, 232, 232), BRASS)
    art.ellipse((12, 12, 228, 228), PAPER)
    art.ellipse((16, 16, 224, 224), INK)
    art.ellipse((19, 19, 221, 221), (0, 0, 0, 0))
    return art.image


def wheel_hub():
    art = Drawing((240, 240), 5)
    art.ellipse((5, 5, 235, 235), CREAM)
    art.ellipse((10, 10, 230, 230), INK)
    art.ellipse((22, 22, 218, 218), BRASS)
    art.ellipse((39, 39, 201, 201), MANILA, INK, 4)
    art.ellipse((63, 63, 177, 177), PAPER, INK, 5)
    art.line([(85, 120), (155, 120)], INK, 9)
    return art.image


def wheel_pointer():
    art = Drawing((128, 192), 2)
    art.polygon([(5, 32), (25, 9), (103, 9), (123, 32), (68, 187), (59, 187)], CREAM)
    art.polygon([(10, 33), (27, 14), (101, 14), (118, 33), (65, 181), (62, 181)], INK)
    art.polygon([(16, 34), (28, 20), (99, 20), (112, 34), (64, 169)], EMBER)
    art.polygon([(32, 30), (95, 30), (105, 42), (64, 143), (55, 111)], BRASS)
    art.ellipse((53, 50, 75, 72), INK, CREAM, 2)
    return art.image


def save_asset(output, masters, folder, key, image, size, *, quality=87):
    target = output / folder / f"{key}.webp"
    target.parent.mkdir(parents=True, exist_ok=True)
    game_image = image.resize(size, Image.Resampling.LANCZOS)
    game_image.save(target, "WEBP", quality=quality, method=6, alpha_quality=95, exact=True)
    if masters is not None:
        master = masters / folder / f"{key}.png"
        master.parent.mkdir(parents=True, exist_ok=True)
        image.save(master, "PNG", optimize=True)
    return target


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=ROOT / "app/assets/story")
    parser.add_argument("--masters", type=Path)
    args = parser.parse_args()

    cards = json.loads((ROOT / "app/data/cards.json").read_text())["cards"]
    package = ROOT / "content/story/packages/act-one-invoices"
    saga = json.loads((package / "package.json").read_text())["saga"]
    protagonists = {
        json.loads((package / "arcs" / f"{arc}.json").read_text())["protagonistId"]
        for arc in saga["arcs"]
    }
    portraits = ROOT / "app/assets/fighters"
    standee_masters = ROOT / "art-sources/story-standees"
    fighter_slugs = {
        re.sub(r"[^a-z0-9]+", "-", card["name"].lower()).strip("-"): number
        for number, card in enumerate(cards)
        if card["catalogId"] in protagonists
    }

    written = []
    for slug, index in (*fighter_slugs.items(), ("neutral", 0)):
        if slug in APPROVED_STANDEES:
            with Image.open(standee_masters / f"{slug}.png") as approved:
                asset = approved.convert("RGBA")
        else:
            asset = standee(portraits / slug / "portrait.webp", slug, BASE_COLORS[index % len(BASE_COLORS)])
        written.append(save_asset(args.output, args.masters, "pegs", slug, asset, (320, 440)))

    for key, color in (("won", EMBER), ("seen", OCEAN), ("paid", "#74472c"), ("rested", "#4c6654"), ("filed", PLUM)):
        written.append(save_asset(args.output, args.masters, "stamps", key, stamp(key, color), (400, 400), quality=91))

    for key, scene in VIGNETTES.items():
        written.append(save_asset(args.output, args.masters, "vignettes", key, vignette(scene), (1080, 720)))

    dice = {"d6": INK, "slow": OCEAN, "sprint": EMBER, "third": PLUM, "loaded": BRASS, "pocket": SLATE}
    for key, color in dice.items():
        written.append(save_asset(args.output, args.masters, "pieces", f"die-{key}", die(key, color), (320, 320)))

    written.append(save_asset(args.output, args.masters, "pieces", "wheel-rim", wheel_rim(), (480, 480)))
    written.append(save_asset(args.output, args.masters, "pieces", "wheel-hub", wheel_hub(), (192, 192)))
    written.append(save_asset(args.output, args.masters, "pieces", "wheel-pointer", wheel_pointer(), (128, 192)))
    print(f"Story pieces: {len(written)} WebPs, {sum(path.stat().st_size for path in written) / 1024:.0f} KiB.")


if __name__ == "__main__":
    main()
