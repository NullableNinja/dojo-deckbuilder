// The mat for matches between friends. Pass-and-play: when the other player must act, a privacy screen covers
// the mat until they take the device. Postcard: this device plays one seat; when the friend must act (and their
// standing orders cannot answer for them), the match is sealed into a postcard link to send them.
import { useEffect, useMemo, useRef, useState } from "react";
import { QuickDuelTable } from "../mat/match-table";
import { EngineSession, type EngineGame, type EnginePending, type SavedSession } from "../mat/engine-session.ts";
import { isRetiredSave } from "./retired-match.ts";
import { RetiredMatchNotice } from "./retired-match-notice";
import { difficultyPolicy } from "../../engine/bots/difficulty.mjs";
import { encodePostcard, seatToMove, standingAnswer, type FriendMeta } from "./friend-duel.ts";
import { fileDuel, markPostcardShared } from "./friend-store.ts";
import { navigate, serializeRoute } from "../shell/routing";
import { playFoley } from "../ui/paper-foley";
import "./friends.css";
import { softFailure } from "../platform/soft-failure.ts";

type Props = {
  saved: SavedSession;
  meta: FriendMeta;
  /** Postcard: the seat this device plays. Pass-and-play: the seat to show first. */
  viewSeat: number;
  startKey: number;
  guided: boolean;
  motion: "full" | "reduced" | "off";
  sprites?: object;
};

const best = difficultyPolicy("certified") as { chooseChoice(game: EngineGame, pending: EnginePending): { optionId: string } };

function postcardLink(code: string) {
  return `${window.location.origin}${window.location.pathname}${serializeRoute({ page: "duel", code })}`;
}

export default function FriendMat({ saved, meta, viewSeat: firstSeat, startKey, guided, motion, sprites }: Props) {
  const session = useMemo(() => EngineSession.restore(saved), [saved]);
  const postcard = meta.kind === "postcard";
  const [viewSeat, setViewSeat] = useState(firstSeat);
  const [handoff, setHandoff] = useState<number | null>(null);
  const [outgoing, setOutgoing] = useState<{ code: string; to: number; final: boolean } | null>(null);
  const sealing = useRef(false);
  const other = 1 - viewSeat;

  // A postcard answers the absent friend's defense windows by their standing orders.
  const autoChoice = postcard && session ? (game: EngineGame, pending: EnginePending) => standingAnswer(pending, 1 - firstSeat, meta.orders, (open) => best.chooseChoice(game, open).optionId) : undefined;

  /** After every move: hand the device over, or seal a postcard for the friend. */
  const afterMove = (current: EngineSession) => {
    const seat = seatToMove(current.game);
    const pending = current.game.pendingChoice;
    if (!postcard) {
      if (seat !== null && seat !== viewSeat && current.isHuman(seat)) setHandoff(seat);
      return;
    }
    const friendMustAct = seat === 1 - firstSeat && !(pending && autoChoice?.(current.game, pending));
    const over = current.game.winner !== null;
    if ((friendMustAct || over) && !sealing.current) {
      sealing.current = true;
      const to = over ? 1 - firstSeat : seat!;
      void encodePostcard({ saved: current.save(), meta, to }).then((code) => {
        sealing.current = false;
        if (!code) return;
        setOutgoing({ code, to, final: over });
        fileDuel({ id: meta.id, names: meta.names, fighters: current.setup.fighters as [string, string], mySeat: firstSeat, code, status: over ? "finished" : "their-move", winner: current.game.winner, moves: current.decisions.length, updatedAt: new Date().toISOString() });
      });
    }
  };
  // Opening a postcard on which it is already the friend's move (your own sent card) shows the send screen at once.
  useEffect(() => { if (session) afterMove(session); }, [session]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!session) return <main className="page-shell shell friends-page">{isRetiredSave(saved) ? <RetiredMatchNotice /> : <p className="replay-error">This postcard no longer matches the current rules, so it cannot be opened.</p>}<button type="button" className="button primary" onClick={() => navigate({ page: "duel" })}>Back to the Friends desk</button></main>;
  const names = meta.names;
  return <>
    <QuickDuelTable key={startKey} session={session} sessionKey={startKey} agentName={names[viewSeat]} opponentTitle={names[other]} viewSeat={viewSeat} friendly guided={guided} motion={motion} sprites={sprites as never}
      autoChoice={autoChoice} logNote={postcard ? `Postcard defenses: ${meta.orders[firstSeat] === "auto" ? "standing orders answer while you are away." : "every defense is sent to you for a decision."}` : undefined} onSave={afterMove} onExit={() => navigate({ page: "duel" })} onRematch={() => navigate({ page: "duel" })} />
    {handoff !== null && <div className="friend-handoff" role="dialog" aria-modal="true" aria-labelledby="handoff-title">
      <div className="friend-handoff-card">
        <span className="eyebrow">Pass and play · eyes off the other hand</span>
        <h2 id="handoff-title">Pass the device to {names[handoff]}</h2>
        <p>{session.game.pendingChoice?.playerId === handoff ? `${names[handoff]} has a decision to make.` : `It is ${names[handoff]}'s turn.`} The mat stays covered until they are ready.</p>
        <button type="button" className="bout-fight" autoFocus onClick={() => { playFoley("slide"); setViewSeat(handoff); setHandoff(null); }}>I'm {names[handoff]}, show my hand</button>
      </div>
    </div>}
    {outgoing && <PostcardSend id={meta.id} code={outgoing.code} to={names[outgoing.to]} final={outgoing.final} orders={meta.orders[firstSeat]} onDone={() => navigate({ page: "duel" })} />}
  </>;
}

function PostcardSend({ id, code, to, final, orders, onDone }: { id: string; code: string; to: string; final: boolean; orders: FriendMeta["orders"][number]; onDone: () => void }) {
  const [status, setStatus] = useState("");
  const link = postcardLink(code);
  const delivered = () => markPostcardShared(id, code);
  useEffect(() => { playFoley("stamp"); }, []);
  const copy = async () => {
    try { await navigator.clipboard.writeText(link); delivered(); setStatus("Link copied. Paste it to your friend in any chat."); }
    catch (error) { softFailure("friend-postcard-copy", error); setStatus("Copy the link below by hand."); }
  };
  const share = async () => {
    if (typeof navigator.share !== "function") { await copy(); return; }
    try {
      await navigator.share({ title: "A Paper-Fu postcard", text: final ? "The match is over. See how it ended:" : "Your move in our Paper-Fu duel:", url: link });
      delivered(); setStatus("Link shared.");
    } catch (error) {
      if ((error as Error)?.name !== "AbortError") await copy();
    }
  };
  return <div className="friend-postcard" role="dialog" aria-modal="true" aria-labelledby="postcard-title">
    <div className="friend-postcard-card">
      <span className="friend-postcard-stamp" aria-hidden="true">{final ? "FINAL" : "AIR MAIL"}</span>
      <span className="eyebrow">Postcard duel</span>
      <h2 id="postcard-title">{final ? `Send ${to} the result` : `Your move is filed. Send it to ${to}.`}</h2>
      <p>{final ? "The match is over. The postcard lets them watch how it ended." : "The postcard holds the whole match so far. When they open it, their browser plays your moves back and it is their turn."}</p>
      {!final && <p>{orders === "auto" ? "Your standing orders cover defenses while you wait." : "Your friend will send you each defense decision."}</p>}
      <div className="friend-postcard-actions"><button type="button" className="button primary" autoFocus onClick={share}>Send the postcard</button><button type="button" className="button" onClick={copy}>Copy link</button><button type="button" className="button ghost" onClick={onDone}>Back to the Friends desk</button></div>
      <label className="friend-postcard-link"><span>Or copy the link</span><input readOnly value={link} onFocus={(event) => event.currentTarget.select()} onCopy={delivered} /></label>
      <p role="status" aria-live="polite">{status}</p>
    </div>
  </div>;
}
