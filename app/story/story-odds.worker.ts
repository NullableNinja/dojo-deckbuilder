// The bout odds worker (framework §3.6, SM2-013, SM2-136): plays bouts off the main thread so the board never freezes.
// "odds" plays a setup from the fixed seed set (engine/story/odds.mjs) and tallies it; "play" plays one bout from its
// own seed (Quick-file). Loaded only when a bout card or a level-up asks for odds.
import { boutOdds } from "../../engine/story/odds.mjs";
import { playSagaBout, quickFileSagaBout, type BoutToPlay } from "./story-bout-play";
import type { TableOptions } from "../mat/engine-session";

type Request = { id: number; type: "odds" | "play"; setup: BoutToPlay; table: TableOptions };

self.onmessage = (event: MessageEvent<Request>) => {
  const { id, type, setup, table } = event.data;
  try {
    const result = type === "odds" ? boutOdds(setup, (seeded: BoutToPlay) => playSagaBout(seeded, table)) : quickFileSagaBout(setup, table);
    self.postMessage({ id, result });
  } catch (error) {
    self.postMessage({ id, error: error instanceof Error ? error.message : String(error) });
  }
};
