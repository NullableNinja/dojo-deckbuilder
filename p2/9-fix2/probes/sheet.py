# Contact sheet of the HUD matrix: one row per status, one column per tier, the player's bar (main above branch if two dirs).
import sys
from PIL import Image, ImageDraw
out, size, theme, motion, *dirs = sys.argv[1:]
statuses = ["none", "rushed", "creased", "frozen", "soaked", "shocked", "poisoned", "bleeding", "burning", "guarded", "heal"]
tiers = ["healthy", "warning", "critical"]
cw, ch, label = 420, 44, 90
sheet = Image.new("RGB", (label + cw * 3, ch * len(dirs) * len(statuses) + 20), "white")
draw = ImageDraw.Draw(sheet)
for c, tier in enumerate(tiers): draw.text((label + c * cw + 4, 4), tier, fill="black")
for r, status in enumerate(statuses):
    for d, folder in enumerate(dirs):
        y = 20 + (r * len(dirs) + d) * ch
        draw.text((4, y + 14), f"{status}{' main' if len(dirs) > 1 and d == 0 else ' branch' if len(dirs) > 1 else ''}", fill="black")
        for c, tier in enumerate(tiers):
            im = Image.open(f"{folder}/{tier}-{status}-{size}-{theme}-{motion}.png").crop((0, 58, cw, 58 + ch))
            sheet.paste(im, (label + c * cw, y))
sheet.save(out)
