// Fight a Friend's Pass and play panel (one device): the saved friendly to resume, the slip (names, fighters, Escalate
// to HR, how defenses are answered) and Start duel. Each edit to the slip is stored as it is made
// (app/play/pass-and-play-slip.ts), so Home and back, or Back to setup, finds it as the friends left it. Player 2's name starts empty, with a placeholder.
import { useState, type HTMLAttributes } from "react";
import { matchEdition } from "../result/match-edition";
import type { HouseMemo } from "./office-memos/memo-store";
import { cleanName, friendSetup, newDuelId } from "./friend-duel.ts";
import { hotseatRecord } from "./hotseat-save.ts";
import { newSeed } from "../mat/engine-session.ts";
import { readUserPreferences } from "../platform/user-preferences";
import { useDrawnOnce } from "../platform/use-drawn-once.ts";
import { DefendingChoice, EscalateChoice, FighterPicker, launchFriends, randomFighter, RULES_VERSION } from "./friend-slip-parts";
import { FriendSlot } from "./friends-screen";
import { DEFAULT_DEFENDING, editSlip, hotseatOrders, passAndPlaySlipRecord, type PassAndPlaySlip } from "./pass-and-play-slip.ts";

function freshSlip(): PassAndPlaySlip {
  const first = randomFighter();
  return { version: 1, names: [readUserPreferences().displayName, ""], fighters: [first, randomFighter(first)], escalate: false, defending: DEFAULT_DEFENDING };
}

function ResumeFriendly() {
  const paused = hotseatRecord.read();
  if (!paused) return null;
  return <div className="friend-resume">
    <p><b>Saved friendly</b> · {paused.meta.names.join(" vs ")}</p>
    <button type="button" className="button primary" onClick={() => {
      const current = hotseatRecord.read();
      if (current) launchFriends(current.saved, current.meta, current.viewSeat, current.meta.id);
    }}>Resume Pass and Play</button>
  </div>;
}

type PanelProps = { memo: HouseMemo | null; panel: HTMLAttributes<HTMLElement> };

/** The stored slip, or a fresh one whose fighters are drawn once the panel is on the page, never while it renders. */
const drawSlip = () => passAndPlaySlipRecord.read() ?? freshSlip();

export function PassAndPlayPanel(props: PanelProps) {
  const first = useDrawnOnce(drawSlip);
  return first ? <SlipPanel {...props} first={first} /> : null;
}

function SlipPanel({ memo, panel, first }: PanelProps & { first: PassAndPlaySlip }) {
  const [slip, setSlip] = useState(first);
  const { names, fighters: [p1, p2], escalate, defending } = slip;
  const change = (edit: Partial<PassAndPlaySlip>) => setSlip(editSlip(slip, edit));
  const startHotseat = () => {
    const older = hotseatRecord.read();
    if (older && !window.confirm("Start a new friendly and replace the saved Pass and Play match? Cancel to keep it.")) return;
    passAndPlaySlipRecord.write(slip);
    const id = newDuelId();
    const setup = friendSetup({ seed: newSeed(), fighters: [p1, p2], rulesVersion: RULES_VERSION, id, kind: "hotseat", edition: matchEdition("friend"), escalate: escalate && !memo, memo });
    launchFriends({ format: 1, setup, decisions: [] }, { kind: "hotseat", id, names: [cleanName(names[0], "Player 1"), cleanName(names[1], "Player 2")], orders: hotseatOrders(defending) }, 0, older?.meta.id ?? null);
  };
  return <section className="friend-panel" aria-labelledby="hotseat-title" {...panel}>
    <span className="eyebrow">One device</span>
    <h2 id="hotseat-title">Pass and play</h2>
    <p>Two friends, one screen. When it is the other player's move, a cover goes over the mat until they take the device, so nobody sees the other hand.</p>
    <ResumeFriendly />
    <div className="friend-slips">
      <div className="friend-slip"><label className="friend-name">Player 1<input value={names[0]} maxLength={24} placeholder="Player 1" onChange={(event) => change({ names: [event.target.value, names[1]] })} /></label><FighterPicker label="Player 1 fights as" value={p1} onChange={(id) => change({ fighters: [id, p2] })} /></div>
      <div className="friend-slip"><label className="friend-name">Player 2<input value={names[1]} maxLength={24} placeholder="Player 2" onChange={(event) => change({ names: [names[0], event.target.value] })} /></label><FighterPicker label="Player 2 fights as" value={p2} onChange={(id) => change({ fighters: [p1, id] })} /></div>
    </div>
    {p1 === p2 && <p className="friend-mirror" role="status">Mirror match · both players picked the same fighter.</p>}
    <DefendingChoice value={defending} onChange={(value) => change({ defending: value })} />
    {!memo && <EscalateChoice checked={escalate} onChange={(value) => change({ escalate: value })} name="hotseat-escalate" />}
    <FriendSlot to="action"><div className="friend-start-dock"><button type="button" className="bout-fight friend-start" onClick={startHotseat}>Start duel <span aria-hidden="true">→</span></button></div></FriendSlot>
  </section>;
}
