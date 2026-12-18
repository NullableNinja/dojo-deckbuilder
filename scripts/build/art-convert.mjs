// The art pipeline's one converter (scripts/build/art-intake.mjs, scripts/build/art-derived.mjs): Pillow resizes and
// encodes a batch of pictures to WebP, or AVIF for the derived files that ask for it. Pillow is the library
// scripts/build-second-printing-art.py already uses, and CI installs it for the intake (.github/workflows/deploy-pages.yml).
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// The converter reads a JSON list of jobs on stdin and prints one JSON line per job. An AVIF job with a `reference`
// (the WebP the page shows today) takes the lowest quality whose picture stays within `psnr` dB of it, composited over a
// light and a dark backdrop (both themes); when no AVIF is smaller than the reference, it keeps the reference's bytes.
const CONVERTER = String.raw`
import io, json, math, os, shutil, sys
from PIL import Image, ImageChops, ImageStat

def over(image, colour):
    back = Image.new("RGBA", image.size, colour)
    back.alpha_composite(image.convert("RGBA"))
    return back.convert("RGB")

def psnr(a, b):
    mse = sum(v * v for v in ImageStat.Stat(ImageChops.difference(a, b)).rms) / 3
    return 99.0 if mse == 0 else 10 * math.log10(255 ** 2 / mse)

def closest_avif(image, job):
    reference = Image.open(job["reference"])
    for quality in job["qualities"]:
        data = io.BytesIO()
        image.save(data, "AVIF", quality=quality, speed=job.get("speed", 6))
        decoded = Image.open(io.BytesIO(data.getvalue()))
        if min(psnr(over(reference, colour), over(decoded, colour)) for colour in ((236, 228, 212, 255), (24, 27, 31, 255))) >= job["psnr"]:
            return data.getvalue() if data.tell() < os.path.getsize(job["reference"]) else None
    return None
for job in json.load(sys.stdin):
    image = Image.open(job["src"])
    image.load()
    has_alpha = image.mode in ("RGBA", "LA", "PA") or (image.mode == "P" and "transparency" in image.info)
    image = image.convert("RGBA")
    keep_alpha = job["alpha"] or (has_alpha and image.getchannel("A").getextrema()[0] < 255)
    bw, bh = job["box"]
    w, h = image.size
    if job["fit"] == "exact":
        scale = max(bw / w, bh / h)
        sw, sh = max(bw, round(w * scale)), max(bh, round(h * scale))
        image = image.resize((sw, sh), Image.LANCZOS)
        left, top = (sw - bw) // 2, (sh - bh) // 2
        image = image.crop((left, top, left + bw, top + bh))
    elif job["fit"] == "contain":
        scale = min(1.0, bw / w, bh / h)
        if scale < 1.0:
            image = image.resize((max(1, round(w * scale)), max(1, round(h * scale))), Image.LANCZOS)
    else:
        scale = min(1.0, max(bw / w, bh / h))
        if scale < 1.0:
            image = image.resize((max(1, round(w * scale)), max(1, round(h * scale))), Image.LANCZOS)
    if not keep_alpha:
        image = image.convert("RGB")
    if job.get("format") == "avif" and job.get("reference"):
        picked = closest_avif(image, job)
        if picked is None:
            shutil.copyfile(job["reference"], job["dst"])
        else:
            open(job["dst"], "wb").write(picked)
    elif job.get("format") == "avif":
        image.save(job["dst"], "AVIF", quality=job["quality"], speed=job.get("speed", 6))
    else:
        image.save(job["dst"], "WEBP", quality=job["quality"], method=job.get("method", 6))
    print(json.dumps({"dst": job["dst"], "size": list(image.size), "alpha": keep_alpha}))
`;

/**
 * Converts each job's source (repository-relative `rel`) into `webp` (its output path, WebP or, with rule.format
 * "avif", AVIF) under root, sized by its rule. One Pillow process for the batch; returns one { dst, size, alpha } each.
 */
export function convertAll(root, jobs) {
  if (!jobs.length) return [];
  const input = JSON.stringify(jobs.map(({ rel, webp, rule }) => ({ src: join(root, rel), dst: join(root, webp), box: rule.box, fit: rule.fit, alpha: rule.alpha, quality: rule.quality, method: rule.method, format: rule.format, speed: rule.speed, reference: rule.reference && join(root, rule.reference), qualities: rule.qualities, psnr: rule.psnr })));
  const python = process.env.PYTHON || "python3";
  const output = execFileSync(python, ["-I", "-c", CONVERTER], { input, encoding: "utf8", stdio: ["pipe", "pipe", "inherit"] });
  return output.trim().split("\n").map((line) => JSON.parse(line));
}

/** The first 8 hex of a file's sha256: how the pipeline tells a changed picture from an unchanged one. */
export const shortHash = (path) => createHash("sha256").update(readFileSync(path)).digest("hex").slice(0, 8);
