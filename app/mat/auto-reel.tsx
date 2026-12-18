// "Watch it back" on the "Your fighter finished the bout" card (docs/auto-battle-plan.md §3.7): the finished match as the
// bout reel Instant Replay plays (app/replay/replay-reel.ts, app/mat/bout-reel-dialog.tsx). Loaded only when asked for, so the card
// stays light on every page.
import { useEffect, useMemo } from "react";
import { BoutReelDialog } from "./bout-reel-dialog";
import type { SavedSession } from "./engine-session.ts";
import { buildReel } from "../replay/replay-reel.ts";
import { matchHighlights } from "../replay/match-highlights.ts";

export default function AutoReel({ saved, onClose, decisive = false, finishLabel = "Back to the result" }: { saved: SavedSession; onClose: () => void; decisive?: boolean; finishLabel?: string }) {
  const reel = useMemo(() => buildReel(saved), [saved]);
  // A save that no longer replays (other rules) has no reel: close at once rather than show an empty stage.
  useEffect(() => { if (!reel) onClose(); }, [reel]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!reel) return null;
  const highlights = decisive ? matchHighlights(reel) : null;
  const moment = highlights?.finisher ?? highlights?.turn ?? highlights?.biggest;
  const initialBeat = moment ? reel.beats.indexOf(moment) : decisive ? reel.beats.length - 1 : -1;
  return <BoutReelDialog beats={reel.beats} start={reel.start} fighters={reel.fighters} place="Auto" eyebrow={decisive ? "Away sparring · decisive moment" : "Auto · watch it back"}
    cardName={reel.cardName} opening={reel.opening} closing={reel.closing} calls={reel.calls} initialBeat={initialBeat} finishLabel={finishLabel} onClose={onClose} onDismiss={onClose} />;
}
