"""Web copies of the finished Second Printing artwork (art-sources/second-printing/*.png, 1536x1152) for the digital cards.

Writes app/assets/editions/second-printing/<catalog id, lower case>.webp at 640x480. Re-run after new art is
published; unchanged sources are skipped. Presentation only: the engine never reads these files.
Usage: python3 scripts/build-second-printing-art.py
"""
import json, os, sys
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SOURCE = os.path.join(ROOT, "art-sources", "second-printing")
TARGET = os.path.join(ROOT, "app", "assets", "editions", "second-printing")
SIZE = (640, 480)
CAST_SOURCE = os.path.join(ROOT, "art-sources", "cast")
CAST_TARGET = os.path.join(ROOT, "app", "assets", "editions", "cast")
CAST = {"alice": "alice-master-v1.png", "bob": "bob-master-v1.png", "dummy": "paper-dummy-master-v1.png", "form": "anonymous-form-master-v1.png"}

def cast():
    """The illustration cast, small, for the placeholder art of cards still being drawn."""
    os.makedirs(CAST_TARGET, exist_ok=True)
    for name, file in CAST.items():
        image = Image.open(os.path.join(CAST_SOURCE, file)).convert("RGBA")
        image.thumbnail((360, 360), Image.LANCZOS)
        image.save(os.path.join(CAST_TARGET, name + ".webp"), "WEBP", quality=75, method=6)

def main():
    cast()
    manifest = json.load(open(os.path.join(SOURCE, "manifest.json")))
    os.makedirs(TARGET, exist_ok=True)
    written = skipped = 0
    for entry in manifest["artworks"]:
        source = os.path.join(ROOT, entry["output"])
        if not os.path.exists(source):
            continue
        target = os.path.join(TARGET, entry["catalogId"].lower() + ".webp")
        if os.path.exists(target) and os.path.getmtime(target) >= os.path.getmtime(source):
            skipped += 1
            continue
        image = Image.open(source).convert("RGBA")
        canvas = Image.new("RGBA", image.size, (255, 255, 255, 0))
        canvas.alpha_composite(image)
        canvas.resize(SIZE, Image.LANCZOS).save(target, "WEBP", quality=78, method=6)
        written += 1
    print(f"Second Printing art: {written} written, {skipped} unchanged, in {os.path.relpath(TARGET, ROOT)}")

if __name__ == "__main__":
    sys.exit(main())
