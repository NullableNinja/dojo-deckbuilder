// The run view's reel slot (app/ladder/ladder-run-view.tsx): where a bout plays out as a reel, either the bout the
// player just auto-battled from its stop or a bout auto-continue played. The slot owns how a reel is shown; the run
// view only says which reel is playing and what happens when it closes. Lane 23 (the reel) works here.
import { BoutReelDialog } from "../mat/bout-reel-dialog";
import type { AutoContinue } from "../mat/use-auto-continue";
import type { Reel } from "./ladder-bout";
import { ChainAfterSwitch, type useChainAfter } from "./ladder-chain-after";
import { ChainTicker, handFloorNote } from "./ladder-orders-ui";
import { cardName, currentStop, type FieldRun } from "./ladder-run";
import { reelFighter, shortName } from "./ladder-fighters";
import { reelStampWords } from "./ladder-merit-stamp";
import { readLadderReelSpeed, writeLadderReelSpeed, type LadderReelSpeed } from "./ladder-reel-speed";

/** A bout auto-continue played, told as a reel with the chain's ticker under it. */
export function ChainReel({ run, chain }: { run: FieldRun; chain: AutoContinue }) {
  const reel = chain.reel;
  if (!reel) return null;
  return <BoutReelDialog beats={reel.beats} start={reel.start} place={reel.place} cardName={cardName} fighters={[reelFighter(reel, 0), reelFighter(reel, 1)]} eyebrow={`Auto-continue · ${reel.place}`} finishLabel="Carry on" fastStart closeAfterMs={1400} onClose={chain.reelDone} onTakeOver={chain.takeOver}
    ticker={<ChainTicker compact entries={run.orderLog ?? []} view={chain.view} handBack={chain.handBack} onStop={chain.stopNow} onHandBack={chain.toggleHandBack} />} />;
}

/** The bout the player auto-battled from its stop, told as a reel, with the switch that carries on into auto-continue and
 * Take over (the bout is filed when the reel closes, so taking over files it on the mat instead). `merit`: what the bout
 * pays, stamped on the finished frame ("+12 Merit") in place of Won / Lost (the caption still says who won), and said to a
 * screen reader as a forecast through a polite live region that stays mounted. The Ringside speeds (Step, 1×, 2×, 4×)
 * start where this player last left them (W1-10). */
export function BoutReel({ run, reel, place, chain, after, merit, onClose, onSkip, onPace, onBeat, onTakeOver }: { run: FieldRun; reel: Reel; place: string; chain: AutoContinue; after: ReturnType<typeof useChainAfter>; merit: number | null; onClose: () => void; onSkip: () => void; onPace: (speed: number) => void; onBeat: (index: number) => void; onTakeOver: (eventIndex: number) => void }) {
  return <><p className="field-flavor">The bout is under way…</p><div className={`ladder-reel${merit ? " is-merit" : ""}`}><BoutReelDialog beats={reel.beats} start={reel.start} place={place || reel.place} cardName={cardName} fighters={[reelFighter(reel, 0), reelFighter(reel, 1)]} stamp={merit ? `+${merit} Merit` : undefined} onClose={onClose} onSkip={onSkip} speed={readLadderReelSpeed()} onSpeed={(speed: LadderReelSpeed) => { writeLadderReelSpeed(speed); onPace(speed); }} onBeat={onBeat} onTakeOver={onTakeOver} finishLabel={after.on ? "Carry on" : undefined} closeAfterMs={after.on ? 1400 : undefined} ticker={<><p className="sr-only" role="status">{reelStampWords(merit)}</p><ChainAfterSwitch on={after.on} onToggle={after.toggle} closed={chain.handFloor < (currentStop(after.run() ?? run)?.floor ?? 0) + 1 ? handFloorNote(shortName(run.fighterId), chain.handFloor) : null} /></>} /></div></>;
}
