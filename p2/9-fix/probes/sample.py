# Reads the meter captures of meter-pixels.mjs: the colour at the middle of the filled half and of the empty half.
import sys
from PIL import Image
for path in sys.argv[1:]:
    im = Image.open(path).convert("RGB"); w, h = im.size
    print(path.rsplit("/", 1)[-1], "fill #%02x%02x%02x" % im.getpixel((w // 4, h // 2)), "track #%02x%02x%02x" % im.getpixel((3 * w // 4, h // 2)), f"{w}x{h}")
