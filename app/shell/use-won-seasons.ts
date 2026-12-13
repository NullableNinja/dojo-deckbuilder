// The Department Rivalry seasons your side won, for the stamp on the Field Agent ID card (app/platform/agent-card.tsx).
// Read-only: it shows the existing rivalry record (app/home/rivalry-store.ts) and writes nothing. The record module is
// loaded only when the card opens, so the seeded season maths never weighs on the shell's first load.
import { useEffect, useState } from "react";
import type { RivalryStamp } from "../home/rivalry.ts";
import { softFailure } from "../platform/soft-failure.ts";

/** The won seasons, re-read every time the card opens; empty until the record has loaded. */
export function useWonSeasons(cardOpen: boolean): readonly RivalryStamp[] {
  const [won, setWon] = useState<readonly RivalryStamp[]>([]);
  useEffect(() => {
    if (!cardOpen) return;
    let live = true;
    import("../home/rivalry-store.ts")
      .then((record) => { if (live) setWon(record.rivalryStamps()); })
      .catch((error) => softFailure("rivalry-stamps-load", error));
    return () => { live = false; };
  }, [cardOpen]);
  return won;
}
