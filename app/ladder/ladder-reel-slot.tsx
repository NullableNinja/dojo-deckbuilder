// The run view's reel slot (app/ladder/ladder-run-view.tsx): where a bout plays out as a reel, either the bout the
// player just auto-battled from its stop or a bout auto-continue played. The slot owns how a reel is shown; the run
// view only says which reel is playing and what happens when it closes. Lane 23 (the reel) works here.
import { useEffect } from "react";
import { BoutReelDialog } from "../mat/bout-reel-dialog";
import type { AutoContinue } from "../mat/use-auto-continue";
import type { Reel } from "./ladder-bout";
import { ChainAfterSwitch, type useChainAfter } from "./ladder-chain-after";
import { handFloorNote } from "./ladder-orders-ui";
import { cardName, currentStop, type FieldRun } from "./ladder-run";
import { reelFighter, shortName } from "./ladder-fighters";
import { reelStampWords } from "./ladder-merit-stamp";
import type { Payoff } from "../career/reel-payoff-model";
import { useFinishPrompt } from "./ladder-finish-it";
import { readLadderReelSpeed, writeLadderReelSpeed, type LadderReelSpeed } from "./ladder-reel-speed";
import { formatAmount } from "../ui/amount";

/** A reel's playback rate (Ringside's Step, 1×, 2×, 4×), as BoutReelDialog's speed control takes it. */
export type ReelRate = 0 | 1 | 2 | 4;

/**
 * A bout auto-continue played, told as a reel inline in the split stage, under the board (ladder-chain-split.tsx). The
 * split's control bar carries Stop and the log; the reel's own footer keeps Speed, Take over and Skip. `speed` is the
 * session's rate, carried from bout to bout. It files when it closes (chain.reelDone), as before.
 */
export function ChainReel({ chain, speed, onSpeed }: { chain: AutoContinue; speed: ReelRate; onSpeed: (rate: ReelRate) => void }) {
  const reel = chain.reel;
  // The reel starts at the session's rate: its watch verdict counts the fastest rate it ran at (Step counts as 1x).
  useEffect(() => { if (reel) chain.reelPace(speed); }, [reel, speed]); // eslint-disable-line react-hooks/exhaustive-deps
  const prompt = useFinishPrompt(reel, { finish: chain.takeOver, onBeat: chain.reelBeat, inChain: true, resumeAt: chain.reelStart });
  if (!reel) return null;
  return <BoutReelDialog host="inline" beats={prompt.beats} between={prompt.between} start={reel.start} place={reel.place} cardName={cardName} fighters={[reelFighter(reel, 0), reelFighter(reel, 1)]} eyebrow={`Auto-continue · ${reel.place}`} finishLabel="Carry on" speed={speed} onSpeed={onSpeed} closeAfterMs={1400} initialBeat={prompt.initialBeat} onSkip={chain.reelSkip} onWatched={chain.reelPlayed} onBeat={prompt.onBeat} onClose={chain.reelDone} onTakeOver={chain.takeOver} payoff={chain.payoff} />;
}

/** The bout the player auto-battled from its stop, told as a reel, with the switch that carries on into auto-continue and
 * Take over (the bout is filed when the reel closes, so taking over files it on the mat instead). `merit`: what the bout
 * pays, stamped on the finished frame ("+12 Merit") in place of Won / Lost (the caption still says who won), and said to a
 * screen reader as a forecast with the stamp, in the reel's one payoff sentence. The Ringside speeds (Step, 1×, 2×, 4×)
 * start where this player last left them (W1-10). `payoff`: what the bout will do for the fighter, from the same forecast. */
export function BoutReel({ run, reel, place, chain, after, merit, payoff, onClose, onSkip, onPace, onWatched, onBeat, onTakeOver }: { run: FieldRun; reel: Reel; place: string; chain: AutoContinue; after: ReturnType<typeof useChainAfter>; merit: number | null; payoff: Payoff | null; onClose: () => void; onSkip: () => void; onPace: (speed: number) => void; onWatched: (seconds: number) => void; onBeat: (index: number) => void; onTakeOver: (eventIndex: number) => void }) {
  const prompt = useFinishPrompt(reel, { finish: onTakeOver, onBeat, inChain: false });
  return <><p className="field-flavor">The bout is under way…</p><div className={`ladder-reel${merit ? " is-merit" : ""}`}><BoutReelDialog beats={prompt.beats} between={prompt.between} start={reel.start} place={place || reel.place} cardName={cardName} fighters={[reelFighter(reel, 0), reelFighter(reel, 1)]} stamp={merit ? `+${formatAmount(merit)} Merit` : undefined} stampSaid={reelStampWords(merit)} payoff={payoff} onClose={onClose} onSkip={onSkip} speed={readLadderReelSpeed()} onSpeed={(speed: LadderReelSpeed) => { writeLadderReelSpeed(speed); onPace(speed); }} onWatched={onWatched} onBeat={prompt.onBeat} onTakeOver={onTakeOver} finishLabel={after.on ? "Carry on" : undefined} closeAfterMs={after.on ? 1400 : undefined} ticker={<><ChainAfterSwitch on={after.on} onToggle={after.toggle} closed={chain.handFloor < (currentStop(after.run() ?? run)?.floor ?? 0) + 1 ? handFloorNote(shortName(run.fighterId), chain.handFloor) : null} /></>} /></div></>;
}
