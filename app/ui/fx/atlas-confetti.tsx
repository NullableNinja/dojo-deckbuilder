// Paper confetti from the Overhaul v2 atlas (docs/overhaul-v2/README.md: 4x3 cells, 12 separate pieces), for a cleared
// chapter or floor. Its own module so a page can load it only when something is cleared. The tier comes from useFx();
// the static twin (reduced motion) lays a few pieces still along the top instead of throwing them.
import type { CSSProperties } from "react";
import confetti from "../../assets/fx/paper-confetti.webp";
import { cell } from "./fx-atlas";
import { seeded, type Fx } from "./fx-tier.ts";

export default function AtlasConfetti({ fx, seed }: { fx: Fx; seed: number }) {
  const random = seeded(seed);
  const pieces = Array.from({ length: fx.pieces }, (_, index) => {
    const x = Math.round(random() * 92 + 4), turn = Math.round(random() * 720 - 360), drift = Math.round(random() * 40 - 20), delay = Math.round(random() * 240);
    return <i key={index} style={{ ...cell(confetti, 4, 3, Math.floor(random() * 12)), "--x": `${x}%`, "--turn": `${turn}deg`, "--drift": `${drift}px`, "--delay": `${delay}ms`, "--rest": `${Math.round(random() * 40) - 20}deg` } as CSSProperties} />;
  });
  return <span className={`fx-confetti is-${fx.tier}`} aria-hidden="true" style={{ "--fx-ms": `${fx.ms(fx.tier === "high" ? 2200 : 1600)}ms` } as CSSProperties}>{pieces}</span>;
}
