// The Overhaul v2 FX atlases as components, loaded lazily by their pages (React.lazy), so the art and CSS wait for a landing (docs/overhaul-v2/README.md, "Art integration"): a brass stamp slam with an
// ink-splat ring where a token lands (paper confetti for a cleared chapter or floor is app/ui/fx/atlas-confetti.tsx). Each takes the tier from
// useFx(); the "static" tier (reduced motion) draws the README's still cells with no movement at all. Decorative only:
// aria-hidden, never in the way of a click. The game sets the timing.
import { useEffect, useState, type CSSProperties } from "react";
import inkRings from "../../assets/fx/ink-splat-rings.webp";
import stampSlam from "../../assets/fx/brass-stamp-slam.webp";
import { seeded, type Fx } from "./fx-tier.ts";
import "./fx.css";

/** One atlas cell as a background: `cols` x `rows` grid, cell `index` (left to right, then top to bottom). */
export const cell = (image: string, cols: number, rows: number, index: number): CSSProperties => ({
  backgroundImage: `url(${image})`,
  backgroundSize: `${cols * 100}% ${rows * 100}%`,
  backgroundPosition: `${cols > 1 ? ((index % cols) / (cols - 1)) * 100 : 0}% ${rows > 1 ? (Math.floor(index / cols) / (rows - 1)) * 100 : 0}%`,
});

const SLAM_STILL = 2;
const SLAM_MS = 520;

/** The landing slam: the ink ring spreads under the token, the brass dust ring plays its six frames, then both clear. */
export default function LandingSlam({ fx, seed }: { fx: Fx; seed: number }) {
  const [done, setDone] = useState(false);
  const ms = fx.ms(fx.tier === "static" ? 900 : SLAM_MS);
  useEffect(() => { const timer = window.setTimeout(() => setDone(true), ms); return () => window.clearTimeout(timer); }, [ms]);
  if (done) return null;
  const ring = Math.floor(seeded(seed)() * 4);
  return <span className={`fx-slam is-${fx.tier}`} aria-hidden="true" style={{ "--fx-ms": `${ms}ms` } as CSSProperties}>
    <i className="fx-slam__ring" style={cell(inkRings, 2, 2, ring)} />
    {fx.tier !== "quiet" && <i className="fx-slam__dust" style={fx.animate ? { backgroundImage: `url(${stampSlam})` } : cell(stampSlam, 3, 2, SLAM_STILL)} />}
  </span>;
}
