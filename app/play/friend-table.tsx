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
import { navigate, parseRoute, serializeRoute } from "../shell/routing";
import { playFoley } from "../ui/paper-foley";
import { useModalDialog } from "../ui/modal-dialog";
import { useSheetTabTrap } from "../mat/sheet-tab-trap";
import { hotseatRecord, leaveHotseatMat, markHotseatOnMat, matchesHotseatOpening } from "./hotseat-save.ts";
import "./friends.css";
import { softFailure } from "../platform/soft-failure.ts";

type Props = {
  saved: SavedSession;
  meta: FriendMeta;
  /** Postcard: the seat this device plays. Pass-and-play: the seat to show first. */
  viewSeat: number;
  hotseatExpectedId?: string | null;
  startKey: number;
  guided: boolean;
  motion: "full" | "reduced" | "off";
  sprites?: object;
};

const best = difficultyPolicy("certified") as { chooseChoice(game: EngineGame, pending: EnginePending): { optionId: string } };

function postcardLink(code: string) {
  return `${window.location.origin}${window.location.pathname}${serializeRoute({ page: "duel", code })}`;
}

export default function FriendMat({ saved, meta, viewSeat: firstSeat, hotseatExpectedId, startKey, guided, motion, sprites }: Props) {
  const session = useMemo(() => EngineSession.restore(saved), [saved]);
  const postcard = meta.kind === "postcard";
  const [openingSave] = useState(() => postcard ? null : hotseatRecord.raw());
  const [savedFriendly] = useState(() => hotseatRecord.fromText(openingSave));
  const resumed = savedFriendly?.meta.id === meta.id;
  const staleAtEntry = !postcard && !matchesHotseatOpening(savedFriendly, saved, hotseatExpectedId);
  const [staleAfterEntry, setStaleAfterEntry] = useState(false);
  const [viewSeat, setViewSeat] = useState(firstSeat);
  const [handoff, setHandoff] = useState<number | null>(() => {
    if (postcard || !session || session.over) return null;
    const seat = seatToMove(session.game);
    return resumed ? seat ?? firstSeat : seat !== firstSeat ? seat : null;
  });
  const [saveFailed, setSaveFailed] = useState(false);
  const [outgoing, setOutgoing] = useState<{ code: string; to: number; final: boolean } | null>(null);
  const sealing = useRef(false);
  const written = useRef<string | null>(null);
  const other = 1 - viewSeat;

  // A postcard answers the absent friend's defense windows by their standing orders.
  const autoChoice = postcard && session ? (game: EngineGame, pending: EnginePending) => standingAnswer(pending, 1 - firstSeat, meta.orders, (open) => best.chooseChoice(game, open).optionId) : undefined;

  const saveHotseat = (current: EngineSession, expected: string | null) => {
    // A second tab may have continued or replaced this friendly since we opened it.
    if (hotseatRecord.raw() !== expected) { setSaveFailed(true); return; }
    if (current.over) {
      if (hotseatRecord.fromText(expected)?.meta.id === meta.id && !hotseatRecord.clear()) setSaveFailed(true);
      leaveHotseatMat(meta.id);
      return;
    }
    const match = { saved: current.save(), meta, viewSeat };
    if (hotseatRecord.write(match)) {
      written.current = JSON.stringify(match);
      markHotseatOnMat(meta.id);
    } else setSaveFailed(true);
  };

  /** After every move: hand the device over, or seal a postcard for the friend. */
  const afterMove = (current: EngineSession) => {
    const seat = seatToMove(current.game);
    const pending = current.game.pendingChoice;
    if (!postcard) {
      if (written.current !== null) saveHotseat(current, written.current);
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
  useEffect(() => {
    if (!session || staleAtEntry) return;
    // Opening a postcard on which it is already the friend's move shows its send screen at once.
    if (postcard) { afterMove(session); return; }
    if (written.current === null) {
      if (openingSave !== hotseatRecord.raw()) setStaleAfterEntry(true);
      else if (!resumed) saveHotseat(session, openingSave);
      else { written.current = openingSave; markHotseatOnMat(meta.id); }
    }
    return () => { if (parseRoute(window.location.hash).page !== "playtest") leaveHotseatMat(meta.id); };
  }, [session]); // eslint-disable-line react-hooks/exhaustive-deps

  const exit = () => { if (!postcard) leaveHotseatMat(meta.id); navigate({ page: "duel" }); };
  if (staleAtEntry || staleAfterEntry) return <main className="page-shell shell friends-page">
    <p className="replay-error" role="status">The saved friendly changed. Open the latest match from the Friends desk.</p>
    <button type="button" className="button primary" onClick={exit}>Back to the Friends desk</button>
  </main>;
  if (!session) return <main className="page-shell shell friends-page">{isRetiredSave(saved) ? <RetiredMatchNotice /> : <p className="replay-error">This {postcard ? "postcard" : "saved friendly"} cannot be opened.</p>}<button type="button" className="button primary" onClick={exit}>Back to the Friends desk</button></main>;
  const names = meta.names;
  return <>
    <div className="friend-mat-view" hidden={handoff !== null}>
      {saveFailed && <p className="replay-error" role="status">Saving this friendly is unavailable. Keep this screen open to continue.</p>}
      <QuickDuelTable key={startKey} session={session} sessionKey={startKey} agentName={names[viewSeat]} opponentTitle={names[other]} viewSeat={viewSeat} friendly guided={guided} motion={motion} sprites={sprites as never}
        autoChoice={autoChoice} logNote={postcard ? `Postcard defenses: ${meta.orders[firstSeat] === "auto" ? "standing orders answer while you are away." : "every defense is sent to you for a decision."}` : undefined} onSave={afterMove} onExit={exit} onRematch={exit} />
    </div>
    {handoff !== null && <PrivacyCover name={names[handoff]} decision={session.game.pendingChoice?.playerId === handoff} onReady={() => {
      playFoley("slide"); setViewSeat(handoff); setHandoff(null);
    }} />}
    {outgoing && <PostcardSend id={meta.id} code={outgoing.code} to={names[outgoing.to]} final={outgoing.final} orders={meta.orders[firstSeat]} onDone={() => navigate({ page: "duel" })} />}
  </>;
}

function PrivacyCover({ name, decision, onReady }: { name: string; decision: boolean; onReady: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useModalDialog(ref, true);
  useSheetTabTrap(ref);
  return <dialog ref={ref} className="friend-handoff" aria-labelledby="handoff-title" onCancel={(event) => event.preventDefault()}>
    <div className="friend-handoff-card">
      <span className="eyebrow">Pass and play · eyes off the other hand</span>
      <h2 id="handoff-title">Pass the device to {name}</h2>
      <p>{decision ? `${name} has a decision to make.` : `It is ${name}'s turn.`} The mat stays covered until they are ready.</p>
      <button type="button" className="bout-fight" autoFocus onClick={onReady}>I'm {name}, show my hand</button>
    </div>
  </dialog>;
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
      await navigator.share({ title: "A Dojo Deckbuilder postcard", text: final ? "The match is over. See how it ended:" : "Your move in our Dojo Deckbuilder duel:", url: link });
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
