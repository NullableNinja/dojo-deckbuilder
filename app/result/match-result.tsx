// The match result (docs/design/result-page/plan.md, "the Beats summary, settled on paper"). After a knockout: one
// short K.O. beat (app/mat/ko-beat.tsx), then ONE result sheet that fits a phone screen, with one primary button pinned
// under the thumb. Nothing opens over it by itself: the payroll, the Incident Report, the K.O. Comic and Sensei's
// Review are sheets the player opens, one at a time (app/result/result-flow.ts), and Escape or "‹ Result" closes them.
//
// Top to bottom: the mode line and case number; a short headline and one sentence (app/result/result-view-model.ts); the
// player's own fighter on the Character card (decision 283), win or lose, wearing the outcome stamp beside it; HP left
// and the opponent; the winner's line or, on a loss, Sensei's tip; the Incident Report folder with what decided it;
// the payroll receipt with Merit stated once and the receipt lines ideas add (app/result/receipt-lines.ts); the tiles,
// with Redo the Meeting's "Redo a moment" (app/result/redo.ts, practice: pays nothing); the dock. A level-up is one "Promoted" line on the receipt:
// its ceremony waits until the player has left the result (app/collection/deferred-ceremony.ts).
// Presentation only: every number comes from the engine's finished game, the filed payroll and the match replay.
import { useCallback, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from "react";
import { closedItYourself } from "../ladder/finish-it-armed.ts";
import { careerStore, economy, matchIdFor, type Payroll } from "../career/career";
import { clearanceGoalLabel } from "../career/clearance-words";
import { plural, rewardLabel } from "../career/career-labels";
import { CharacterCard, characterArt, type CharacterCardData } from "../cards/character-card";
import { PayrollReceipt, PayrollSlip, refusalWords } from "../career/career-payroll";
import { healthTier } from "../ui/hp-words.ts";
import { deliveryNote, usePostMatchBanter } from "../mat/banter-runtime";
import { oweCeremony } from "../collection/deferred-ceremony.ts";
import { decidedItWords, incidentReport } from "../replay/incident-report.ts";
import { IncidentCaseFile, replayLink, useReplayArchive } from "../replay/incident-report-ui";
import { KoBeat } from "../mat/ko-beat";
import { KoComic } from "../replay/ko-comic";
import type { KoStory } from "../replay/ko-story.ts";
import { levelMeritOf } from "./payroll-reveal";
import { eventReturn, matchLabel } from "./match-events";
import type { EngineGame, EngineSession, SavedSession } from "../mat/engine-session";
import type { FiledMatch } from "./match-filing";
import { initialFlow, resultFlow, skipsBeat, type ResultSheet } from "./result-flow.ts";
import { keepResultFor, keepShownFor, replayForPractice } from "./result-return.ts";
import { ResultPrimaryScope, type ClaimedPrimary, type FoldedPay } from "./result-primary";
import { combinePayrolls } from "./payroll-combine.ts";
import { CardPicture } from "../mat/mat-parts";
import { sessionCard, type CardNameSource } from "../mat/session-card-name.ts";
import { caseNumber, resultView, withClaimedPrimary, type ResultStamp, type ResultTile } from "./result-view-model.ts";
import { navigate } from "../shell/routing";
import { ModeButton } from "../play/mode-link";
import { senseiReview } from "../learn/sensei-review.ts";
import { SenseiReviewPanel } from "../learn/sensei-review-ui";
import { fighterIllustrationUrl } from "../cards/card-art";
import { Term, TermChips, TermScope } from "../ui/term";
import { LAYER, TopLayer } from "../shell/top-layer";
import { receiptLines, type ReceiptLine } from "./receipt-lines.ts";
import { isPractice } from "./match-events.ts";
import { launchRedo, useRedosOpen } from "./redo-launch.ts";
import { RedoPicker } from "./redo-picker";
import { useFirstPack } from "../collection/first-pack";
import "./match-result.css";
import { formatAmount } from "../ui/amount.ts";

const SENSEI_ART = fighterIllustrationUrl({ name: "Sensei Ducktape", catalogId: "" });

type MatchResultProps = {
  game: EngineGame;
  session: EngineSession;
  human: number;
  /** The finished match as setup + decisions (the Incident Report and Sensei's Review replay it). */
  saved: SavedSession | null;
  /** What the mat filed when the match ended: the payroll with its split. */
  filed: FiledMatch | null;
  friendly?: boolean;
  /** The knockout, as the K.O. beat and the comic tell it; null when the match did not end on one. */
  story: KoStory | null;
  matchId: string;
  banterMode: string;
  personnelId: string;
  /** The Incident Report and Sensei's Review apply (a two-fighter Quick Duel). */
  reportable: boolean;
  /** Sensei reviews this match (not a friendly, not a set-up position). */
  reviewable: boolean;
  /** The player already saw how the bout ended (the Auto pop-up's or the finished card's "See the result"). */
  arrivedFinished: boolean;
  still: boolean;
  motion?: string;
  /** A special match's verdict (app/result/match-verdicts.tsx): it files the match into its mode and may claim the primary. */
  verdict?: ReactNode;
  /** House-rule notes (Durability, a Care Package). */
  notes?: ReactNode;
  /** Auto played the player's side from the first bell (the Corporate Ladder's auto-battle, which has no person seat). */
  autoPlayed?: boolean;
  /** Watch the bout back as the bout reel, when it can be. */
  onWatch?: () => void;
  onRematch: () => void;
  onExit: () => void;
};

const TILE_WORDS: Record<ResultTile, { label: string; sub: string }> = {
  comic: { label: "K.O. Poster", sub: "The poster of this match" },
  sensei: { label: "Sensei's Review", sub: "Notes on your play" },
  replay: { label: "Watch it back", sub: "Replay and review" },
};

function TileIcon({ tile }: { tile: ResultTile }) {
  if (tile === "comic") return <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" /><path d="M12 4v16M3 12h9" /></svg>;
  if (tile === "sensei") return <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M4 21c1-4 4.5-6 8-6s7 2 8 6" /></svg>;
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>;
}

/** The stamp's middle word steps down a size past three letters: the impact face is wide, and "OPEN" spilled its ring. */
const longStampWord = (word: string) => word.replace(/[^A-Za-z]/g, "").length > 3;

function Stamp({ stamp }: { stamp: ResultStamp }) {
  return <span className="mr-stamp" data-shape={stamp.shape} data-tone={stamp.tone} data-long={longStampWord(stamp.mid) || undefined} aria-hidden="true">
    <span>{stamp.top}</span><b>{stamp.mid}</b>{stamp.bottom && <span>{stamp.bottom}</span>}
  </span>;
}

/** A verdict's own pay (a Job Board fee, a Quarterly Review milestone) folded into the one receipt, by verdict id. */
function useFoldedPays() {
  const [folded, setFolded] = useState<Record<string, FoldedPay>>({});
  const fold = useCallback((id: string, pay: FoldedPay | null) => setFolded((now) => {
    if (pay ? now[id]?.payroll === pay.payroll : !now[id]) return now;
    const next = { ...now };
    if (pay) next[id] = pay; else delete next[id];
    return next;
  }), []);
  return [folded, fold] as const;
}

export function MatchResult(props: MatchResultProps) {
  const { game, human, story, still, arrivedFinished } = props;
  const [flow, dispatch] = useReducer(resultFlow, undefined, initialFlow);
  useEffect(() => { dispatch({ type: "settled", skipBeat: skipsBeat({ reducedMotion: still, arrivedFinished }) || !story }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // While the result is up, a reload or a discarded tab brings it back (result-return.ts); leaving it forgets it. A filing
  // that arrives after the result mounts keeps it then.
  useEffect(() => keepShownFor({ saved: props.saved, filed: props.filed, friendly: props.friendly }), [props.saved, props.filed?.resultId, props.friendly]);
  // A level-up on this payroll is owed its ceremony, played after the player leaves the result.
  const paid = payroll(props.filed, props.session.setup.event?.kind);
  useEffect(() => { if (paid?.eligible) oweCeremony(paid); }, [paid]);
  if (flow.phase === "playing") return null;
  if (flow.phase === "beat" && story) return <KoBeat game={game} story={story} onDone={() => dispatch({ type: "beat-done" })} />;
  return <ResultSheetPage {...props} human={human} sheet={flow.sheet} onOpen={(sheet) => dispatch({ type: "open", sheet })} onClose={() => dispatch({ type: "close" })} />;
}

type ResultActionTargets = { claimed: ClaimedPrimary | null; onRematch: () => void; onExit: () => void; openFirstPack: () => void; primary: ReturnType<typeof resultView>["primary"]; returnTo: ReturnType<typeof eventReturn> };
/** What a result action does: the claimed primary, a rematch, back to setup, the first pack, the Fundamentals, or home to its event. */
function pressResultAction(id: string, { claimed, onRematch, onExit, openFirstPack, primary, returnTo }: ResultActionTargets) {
  if (id === "claimed") claimed?.onPress();
  else if (id === "rematch") onRematch();
  else if (id === "setup") onExit();
  else if (id === "first-pack") openFirstPack();
  else if (id === "fundamentals") navigate({ page: "fundamentals" });
  else if (id === "return" && primary.id === "return") window.location.hash = returnTo ? returnTo.hash : primary.hash;
}

function ResultSheetPage({ game, session, human, saved, filed, friendly = false, story, matchId, banterMode, personnelId, reportable, reviewable, still, motion, verdict, notes, autoPlayed = false, onWatch, onRematch, onExit, sheet, onOpen, onClose }: MatchResultProps & { sheet: ResultSheet | null; onOpen: (sheet: ResultSheet) => void; onClose: () => void }) {
  const kind = session.setup.event?.kind;
  const won = game.winner === human;
  const me = game.players[human];
  const them = game.players.find((seat) => seat.id !== human && (won ? true : seat.id === game.winner)) ?? game.players.find((seat) => seat.id !== human)!;
  const split = session.turnSplit(human);
  const allAuto = autoPlayed || (split.turns > 0 && split.autoTurns >= split.turns);
  const report = useMemo(() => (reportable && saved ? incidentReport(saved, human) : null), [reportable, saved, human]);
  // A practice redo files nothing, the Incident Archive included (it would take its match's place there).
  const practice = isPractice(session.setup) || Boolean(filed?.practice);
  const code = useReplayArchive(reportable && !practice ? saved : null, report);
  // Redo the Meeting: any finished match one person played, cut at any decision (never between friends), once Kata is open.
  const redoable = Boolean(useRedosOpen() && saved && saved.decisions.length > 1 && !friendly && session.setup.humanSeats.length <= 1);
  const onRedo = redoable && saved ? (at: number) => { launchRedo(saved, at); } : undefined;
  const review = useMemo(() => (reviewable && reportable && saved && !allAuto ? senseiReview(saved, human) : null), [reviewable, reportable, saved, human, allAuto]);
  const hasReview = Boolean(review && (review.notes.length || review.praise));
  const banter = usePostMatchBanter({ matchId, mode: banterMode, game, humanSeat: human, personnelId });
  const returnTo = eventReturn(kind, kind === "forge" ? session.setup.event?.id : session.setup.event?.from);
  const label = matchLabel(session.setup.mode, kind);
  const firstPack = useFirstPack(kind === "orientation", () => document.querySelector<HTMLElement>(".mr-dock .mr-btn-primary") ?? headingRef.current);
  const view = resultView({
    kind, eventName: label, returnTo, won, friendly, allAuto, firstPack: firstPack.offered,
    // The K.O. Poster draws the knockout's two fighters at any seat count (app/replay/ko-poster-model.ts posterSeats).
    comic: Boolean(story), sensei: hasReview, replay: Boolean(onWatch || code), round: game.round, opponent: them.character.name,
  });
  const [claimed, setClaimed] = useState<ClaimedPrimary | null>(null);
  const [folded, fold] = useFoldedPays();
  const extras = Object.values(folded);
  const total = useMemo(() => combinePayrolls([payroll(filed, kind), ...extras.map((extra) => extra.payroll)]), [filed, kind, folded]); // eslint-disable-line react-hooks/exhaustive-deps
  const notesOnReceipt = receiptLines({ kind, won, practice, payroll: payroll(filed, kind), event: filed?.event, closedItYourself: closedItYourself(matchIdFor(session.setup), won, session.marks, human) });
  useEffect(() => { for (const extra of extras) oweCeremony(extra.payroll); }, [folded]); // eslint-disable-line react-hooks/exhaustive-deps
  const actions = withClaimedPrimary(view, claimed);
  const actionLabel = (action: { id: string; label: string }) => action.id === "rematch" && !kind ? "New bout" : action.label;
  const practiceReplay = replayForPractice(session.setup.event);
  const openReplay = code && saved ? (move = 0) => watchOnReplayPage(code, saved, move) : undefined;
  const headingRef = useRef<HTMLHeadingElement>(null);
  const openers = useRef(new Map<ResultSheet, HTMLElement | null>());
  useEffect(() => { headingRef.current?.focus({ preventScroll: true }); }, []);

  const open = (next: ResultSheet, from: HTMLElement | null) => { openers.current.set(next, from); onOpen(next); };
  const close = () => {
    const back = sheet ? openers.current.get(sheet) : null;
    onClose();
    window.setTimeout(() => (back ?? headingRef.current)?.focus({ preventScroll: true }), 0);
  };
  const press = (id: string) => pressResultAction(id, { claimed, onRematch, onExit, openFirstPack: firstPack.open, primary: view.primary, returnTo });
  const tile = (which: ResultTile, from: HTMLElement) => {
    if (which === "comic") open("comic", from);
    else if (which === "sensei") open("sensei", from);
    else if (openReplay) openReplay();
    else onWatch?.();
  };

  // What the player hears once: the headline, how it ended, HP and the pay.
  const decided = report ? decidedItWords(report, human, them.character.name) : null;
  // The best card as the mat shows it (CardPicture, in this match's printing); decorative, since the words beside it say the same.
  const bestCard = report?.mvp ? sessionCard(game as unknown as CardNameSource, report.mvp.card) : null;
  const bestFace = bestCard ? <span aria-hidden="true"><CardPicture card={bestCard as never} lazy={false} /></span> : null;
  const winnerLine = banter?.winner ? spoken(banter.winner) : null;
  const tip = !won && review?.notes[0] ? review.notes[0].text : null;
  const pay = payrollSpoken(total, view.receipt);
  const live = `${view.h1} ${view.sentence} ${me.hp > 0 ? `${me.hp} of ${me.maxHp} HP left.` : ""} ${pay}`.replace(/\s+/g, " ").trim();
  const [announce, setAnnounce] = useState("");
  useEffect(() => { const timer = window.setTimeout(() => setAnnounce(live), 250); return () => window.clearTimeout(timer); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const themArt = characterArt(them.character as unknown as CharacterCardData);
  // Who says the winner's line: their portrait starts the bubble, and its tail points at them (app-feel R3).
  const speaker = game.players[game.winner ?? 0];
  const speakerArt = characterArt(speaker.character as unknown as CharacterCardData);
  return <TopLayer rank={LAYER.page}>
    <div className={`mr${still ? " is-still" : ""}`}>
      <span className="mr-mat" aria-hidden="true" />
      <section className="mr-paper" aria-labelledby="mr-title">
        <TermScope>
          <header className="mr-top">
            <p className="mr-mode"><b>{view.modeLine}</b>{allAuto && " · Auto played"}</p>
          </header>
          <div className="mr-grid">
            <div className="mr-headline">
              <h1 id="mr-title" ref={headingRef} tabIndex={-1}>{view.h1}</h1>
              <p className="mr-sentence">{view.sentence}</p>
              {report && decided && <button type="button" className="mr-folder mr-headline-takeaway" onClick={(event) => open("ir", event.currentTarget)} aria-label={`Incident Report. What decided it: ${decided} Open the report.`}>
                <span className="mr-folder-tab" aria-hidden="true">Incident Report</span>
                <span className="mr-folder-body" aria-hidden="true"><span className="mr-folder-label">What decided it</span><span className="mr-folder-text">{decided}</span></span>
                <span className="mr-row-chevron" aria-hidden="true">›</span>
              </button>}
            </div>
            <section className="mr-hero" aria-label="Your fighter">
              <div className="mr-card">
                <CharacterCard fighter={me.character as unknown as CharacterCardData} lazy={false} />
                {allAuto && <span className="mr-tape-clip" aria-hidden="true"><span className="mr-auto-tape">Auto played</span></span>}
                <Stamp stamp={view.stamp} />
              </div>
              <div className="mr-facts">
                <ResultHp hp={me.hp} maxHp={me.maxHp} won={won} />
                <p className="mr-vs">
                  {themArt ? <img src={themArt} alt="" /> : <i className="mr-vs-blank" aria-hidden="true" />}
                  <span>vs <b>{them.character.name}</b>{won ? `Down in round ${game.round}` : `Left on ${Math.max(0, them.hp)} HP`}</span>
                </p>
              </div>
            </section>
            <div className="mr-side">
              {tip ? <figure className="mr-quote is-tip">
                {SENSEI_ART && <img src={SENSEI_ART} alt="" />}
                <div><blockquote>{tip}</blockquote><figcaption>Sensei Ducktape</figcaption></div>
              </figure> : winnerLine && <figure className="mr-quote">
                {speakerArt && <img src={speakerArt} alt="" />}
                <div><blockquote>“{winnerLine}”</blockquote><figcaption>{speaker.character.name}</figcaption></div>
              </figure>}
              <Receipt kind={view.receipt} payroll={total} caseNo={caseNumber(matchId)} onOpen={(from) => open("pay", from)} />
              <ReceiptNotes lines={notesOnReceipt} />
              {(verdict || notes) && <ResultPrimaryScope onClaim={setClaimed} onFold={fold}><div className="mr-verdict">{verdict}{notes}</div></ResultPrimaryScope>}
              {(view.tiles.length > 0 || redoable) && <nav className="mr-tiles" aria-label="More from this match">
                {view.tiles.map((which) => <button key={which} type="button" className="mr-tile" onClick={(event) => tile(which, event.currentTarget)}>
                  <TileIcon tile={which} /><span>{TILE_WORDS[which].label}<small>{TILE_WORDS[which].sub}</small></span>
                </button>)}
                {redoable && <button type="button" className="mr-tile" onClick={(event) => open("redo", event.currentTarget)}>
                  <RedoIcon /><span>Redo a moment<small>Practice: take over from any turn</small></span>
                </button>}
              </nav>}
            </div>
          </div>
          <footer className="mr-dock">
            {practiceReplay
              ? <button type="button" className="mr-btn mr-btn-secondary" onClick={() => navigate({ page: "replay", code: practiceReplay.code })}>Back to move {practiceReplay.move}</button>
              : actions.secondary?.id === "cards"
                ? <ModeButton route={{ page: "cards" }} className="mr-btn mr-btn-secondary" lockedClassName="mr-locked">{actionLabel(actions.secondary)}</ModeButton>
                : actions.secondary && <button type="button" className="mr-btn mr-btn-secondary" onClick={() => press(actions.secondary!.id)}>{actionLabel(actions.secondary)}</button>}
            <button type="button" className="mr-btn mr-btn-primary" onClick={() => press(actions.primary.id)}>{actionLabel(actions.primary)}{actions.primary.id !== "rematch" && <span aria-hidden="true"> →</span>}</button>
          </footer>
        </TermScope>
      </section>
      <p className="sr-only" aria-live="polite">{firstPack.filed === null ? announce : `Pack opened: ${firstPack.filed} ${firstPack.filed === 1 ? "card" : "cards"} filed. Next: ${actionLabel(actions.primary)}.`}</p>
    </div>
    {firstPack.ceremony}
    {sheet === "pay" && <ResultSheet kind="pay" eyebrow="Department payroll · Form PF-1" title={view.receipt === "orientation" ? "Certificate of Orientation" : "How it adds up"} onClose={close}>
      {view.receipt === "orientation" ? <>
        <p className="mr-sheet-lede">Orientation Day pays a one-time welcome bonus. From your first real match on, every match pays Merit and tickets.</p><TermChips ids={["merit"]} />
        <PayrollReceipt payroll={payroll(filed, kind)} motion={motion} startDelay={still ? 0 : 200} ceremony={false} />
      </> : <PayrollSlip session={session} filed={filed} motion={motion} startDelay={still ? 0 : 200} ceremony={false} />}
      {extras.map((extra) => <section key={extra.id} className="mr-sheet-extra" aria-label={extra.label}><h3>{extra.label}</h3><PayrollReceipt payroll={extra.payroll} motion={motion} startDelay={0} ceremony={false} /></section>)}
    </ResultSheet>}
    {sheet === "ir" && report && <ResultSheet kind="ir" eyebrow={`Form IR-7 · Case ${caseNumber(matchId)} · ${game.round} rounds`} title="Incident Report" onClose={close}
      foot={(onWatch || code) && <ReplayFoot code={code} saved={saved} onWatch={onWatch} />}>
      <IncidentCaseFile report={report} labels={game.players.map((seat) => seat.character.name)} human={human} decided={decided}
        review={allAuto ? <p className="mr-sheet-note">Auto played every turn, so Sensei has nothing to say about your play this time.</p> : hasReview && saved ? <SenseiReviewPanel saved={saved} onRedo={onRedo} onJump={openReplay} /> : null}
        onRecord={winnerLine ? { text: winnerLine, by: game.players[game.winner ?? 0].character.name } : null} bestFace={bestFace} />
    </ResultSheet>}
    {sheet === "sensei" && saved && <ResultSheet kind="sensei" eyebrow="Sensei's Review" title="Notes on your play" onClose={close}>
      <SenseiReviewPanel saved={saved} onRedo={onRedo} onJump={openReplay} />
    </ResultSheet>}
    {sheet === "redo" && redoable && saved && <ResultSheet kind="redo" eyebrow="Redo the Meeting · practice" title="Try a moment again" onClose={close}>
      <RedoPicker saved={saved} human={human} />
    </ResultSheet>}
    {sheet === "comic" && story && <TopLayer rank={LAYER.sheet}><KoComic game={game} story={story} still={still} onDone={close} saved={saved} human={human} mode={label} auto={split.autoTurns > 0} onWatch={onWatch ? () => { close(); onWatch(); } : undefined} /></TopLayer>}
  </TopLayer>;
}

/** The HP the player ends on: the number, and a bar in its health tier's colour (app/ui/hp-words.ts). */
function ResultHp({ hp, maxHp, won }: { hp: number; maxHp: number; won: boolean }) {
  const left = Math.max(0, hp);
  const percent = maxHp ? Math.min(100, (left / maxHp) * 100) : 0;
  return <dl className="mr-hp">
    <dt>{won ? "Your HP left" : "Your HP"}</dt>
    <dd>{left}<small> / {maxHp}</small></dd>
    <dd className={`mr-hp-bar hp-tier-${healthTier(left, maxHp)}`} aria-hidden="true"><i style={{ width: `${percent}%` }} /></dd>
  </dl>;
}

/** The Instant Replay page, with a way back to this result (app/result/result-return.ts). */
function watchOnReplayPage(code: string, saved: SavedSession, move = 0) {
  keepResultFor(code, saved, move);
  navigate({ page: "replay", code });
}

const spoken = (said: { text: string; delivery: string }) => deliveryNote(said.delivery) === "writes" ? `(writes) ${said.text}` : deliveryNote(said.delivery) === "captioned" ? `[${said.text}]` : said.text;
/** What this result paid: the match's payroll, or Orientation Day's one-time welcome bonus (app/result/match-kind-filers.ts). */
const payroll = (filed: FiledMatch | null, kind: string | undefined): Payroll | null =>
  kind === "orientation" ? (filed?.event as Payroll | null | undefined) ?? null : filed?.payroll ?? null;

function payrollSpoken(pay: Payroll | null, kind: string) {
  if (kind === "orientation") return `Certificate of Orientation filed.${pay?.eligible ? ` Welcome bonus: ${formatAmount(pay.merit)} Merit.` : ""}`;
  if (kind === "friendly" || !pay) return "";
  if (!pay.eligible) return "No payroll this time.";
  const promoted = pay.levelAfter > pay.levelBefore ? ` Promoted to Clearance Level ${pay.levelAfter}.` : "";
  return `Paid ${formatAmount(pay.merit)} Merit.${promoted}`;
}

/**
 * The pay at a glance, as a phone app's summary card: the Merit with the case it was filed under, the level bar and what
 * else was paid, one line each (app-feel R1, R3). Everything else (the Clearance split, Spare Merit, the Timesheet, a folded
 * verdict's pay) is in the "How it adds up" sheet, PayrollSlip, so the receipt is not a statement.
 */
function Receipt({ kind, payroll: pay, caseNo, onOpen }: { kind: string; payroll: Payroll | null; caseNo: string; onOpen: (from: HTMLElement) => void }) {
  const filedAs = <span className="mr-receipt-case">Case #{caseNo}</span>;
  const more = (label: string) => <button type="button" className="mr-receipt-more" onClick={(event) => onOpen(event.currentTarget)}><span>{label}</span><span className="mr-row-chevron" aria-hidden="true">›</span></button>;
  if (kind === "orientation") return <section className="mr-receipt" aria-label="Filed">
    <p className="mr-receipt-row"><span className="mr-receipt-label">Filed</span><span className="mr-receipt-paid" aria-hidden="true">Filed</span></p>
    <p className="mr-receipt-title">Certificate of Orientation</p>
    {pay?.eligible ? <>
      <p className="mr-receipt-row"><span className="mr-receipt-merit">+{pay.merit}<small> <Term id="merit">Merit</Term></small></span><span className="mr-receipt-note">welcome bonus</span>{filedAs}</p>
      <LevelLine pay={pay} />
    </> : <p className="mr-receipt-note">{pay?.reason === "already-paid" ? "Your welcome bonus was paid on your first Orientation Day." : "Payroll starts with your first real match."}</p>}
    {more("Details")}
  </section>;
  if (kind === "friendly") return <section className="mr-receipt" aria-label="Payroll">
    <p className="mr-receipt-row"><span className="mr-receipt-label">Payroll</span></p>
    <p className="mr-receipt-note">No payroll for friendlies. Bragging rights only.</p>
  </section>;
  if (!pay || pay.reason === "unlock-everything") return null;
  if (!pay.eligible) {
    const refusal = refusalWords(pay.reason);
    return <section className="mr-receipt" aria-label="Payroll">
      <p className="mr-receipt-row"><span className="mr-receipt-label">Payroll</span><span className="mr-receipt-paid is-ink" aria-hidden="true">{refusal.stamp}</span></p>
      <p className="mr-receipt-note">{refusal.text}</p>
    </section>;
  }
  const chips = [pay.tickets ? `+${plural(pay.tickets, "Booster Ticket")}` : "", pay.stubs ? `+${plural(pay.stubs, "Ticket Stub")}` : ""].filter(Boolean);
  return <section className="mr-receipt" aria-label="Payroll">
    <p className="mr-receipt-row">
      <span className="mr-receipt-label">Payroll</span>
      <span className="mr-receipt-merit">+{pay.merit}<small> <Term id="merit">Merit</Term></small></span>
      {filedAs}
      <span className="mr-receipt-paid" aria-hidden="true">Paid</span>
    </p>
    <LevelLine pay={pay} />
    {chips.length > 0 && <p className="mr-receipt-chips">{chips.map((chip) => <span key={chip}>{chip}</span>)}</p>}
    {more("How it adds up")}
  </section>;
}

/** The lines ideas add to the receipt (app/result/receipt-lines.ts): a stamp word and one sentence each. */
function ReceiptNotes({ lines }: { lines: ReceiptLine[] }) {
  if (!lines.length) return null;
  return <section className="mr-receipt mr-receipt-lines" aria-label="Receipt notes">
    {lines.map((line) => <div key={line.id} className="mr-receipt-line">
      <p className="mr-receipt-row"><span className="mr-receipt-label">{line.label}</span></p>
      <p className="mr-receipt-note">{line.text}</p>
    </div>)}
  </section>;
}

function RedoIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.3-5.6" /><path d="M4 4v4.5h4.5" /></svg>;
}

/** The level meter after this match: brass up to before, this match's gain hatched; a level-up is one Promoted line. */
/**
 * The step bar under the payroll (design study W2-15): the level so far in brass, this match's filed gain as a striped
 * brass segment with its "+N" tag (N is what the filed payroll counted toward the level, never worked out again), and a
 * marker at the next reward: the first quarter milestone not yet paid, else the next level. The gain grows in and its
 * tag lands after it; under reduced motion both are simply there.
 */
function LevelLine({ pay }: { pay: Payroll }) {
  const state = careerStore.get().state;
  if (!state) return null;
  if (pay.levelAfter > pay.levelBefore) return <p className="mr-promoted"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l3 7 7 .6-5.3 4.7 1.6 7.2L12 17.8 5.7 21.5l1.6-7.2L2 9.6 9 9z" /></svg>Promoted: <Term id="clearance-level">Clearance Level {pay.levelAfter}</Term></p>;
  const progress = economy.progressOf(state);
  if (progress.next === null || !progress.span) return null;
  const gained = levelMeritOf(pay);
  const now = Math.max(state.merit, progress.floor);
  const before = Math.max(progress.floor, now - gained);
  const was = ((before - progress.floor) / progress.span) * 100;
  const after = ((now - progress.floor) / progress.span) * 100;
  const milestone = progress.maxed ? undefined : progress.quarters.find((mark) => !mark.claimed);
  const next = milestone ? { at: milestone.quarter, words: milestone.rewards.map(rewardLabel).join(", ") } : { at: 100, words: clearanceGoalLabel(progress) };
  return <div className="mr-meter">
    <p className="mr-meter-label"><b><Term id="clearance-level">Clearance Level {progress.level}</Term></b><span>{formatAmount(now - progress.floor)} / {formatAmount(progress.span)}</span></p>
    <span className="mr-meter-track">
      {gained > 0 && <span className="mr-meter-gain-tag" style={{ left: `${Math.min(Math.max(after, 8), 92)}%` }} aria-hidden="true">+{formatAmount(gained)}</span>}
      <span className="mr-meter-bar" role="img" aria-label={`${Math.round(after)} per cent of the way to ${clearanceGoalLabel(progress, true)}${gained > 0 ? `, ${formatAmount(gained)} Merit toward your level from this match` : ""}`}>
        <span className="was" style={{ width: `${was}%` }} />
        <span className="gain" style={{ left: `${was}%`, width: `${Math.max(0, after - was)}%` }} />
        {!progress.maxed && [25, 50, 75].map((tick) => <span key={tick} className="tick" style={{ left: `${tick}%` }} />)}
      </span>
      <span className="mr-meter-next" style={{ left: `${next.at}%` }} aria-hidden="true" />
    </span>
    <p className="mr-meter-next-label">Next reward{milestone ? ` at ${milestone.quarter}%` : ""}: <b>{next.words}</b></p>
  </div>;
}

/** A sheet over the result: a bottom sheet on a phone, a right-hand drawer on a wide screen. Escape and "‹ Result" close it. */
/** The Incident Report's pinned foot: watch the bout back (the one primary in the sheet) and copy its replay link. */
function ReplayFoot({ code, saved, onWatch }: { code: string | null; saved: SavedSession | null; onWatch?: () => void }) {
  const [copied, setCopied] = useState("");
  const copy = async () => {
    if (!code) return;
    try { await navigator.clipboard.writeText(replayLink(code)); setCopied("Replay link copied."); } catch { setCopied("Copying was blocked by the browser."); }
  };
  return <>
    {code && <button type="button" className="mr-btn mr-btn-secondary" onClick={copy}>Copy link</button>}
    <button type="button" className="mr-btn mr-btn-primary" onClick={() => (code && saved ? watchOnReplayPage(code, saved) : onWatch?.())}>Watch the replay <span aria-hidden="true">▶</span></button>
    <span className="sr-only" role="status">{copied}</span>
  </>;
}

function ResultSheet({ kind, eyebrow, title, onClose, foot, children }: { kind: ResultSheet; eyebrow: string; title: string; onClose: () => void; foot?: ReactNode; children: ReactNode }) {
  const backRef = useRef<HTMLButtonElement>(null);
  const done = useRef(onClose);
  done.current = onClose;
  useEffect(() => {
    backRef.current?.focus({ preventScroll: true });
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape" && !event.defaultPrevented) { event.preventDefault(); done.current(); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return <TopLayer rank={LAYER.sheet}>
    <div className="mr-sheet-scrim" onClick={onClose} aria-hidden="true" />
    <section className="mr-sheet" data-kind={kind} role="dialog" aria-modal="true" aria-labelledby={`mr-sheet-${kind}`}>
      <header className="mr-sheet-head">
        <button type="button" ref={backRef} className="mr-sheet-back" onClick={onClose}><span aria-hidden="true">‹</span> Result</button>
        <div><p className="mr-sheet-eyebrow">{eyebrow}</p><h2 id={`mr-sheet-${kind}`}>{title}</h2></div>
      </header>
      <div className="mr-sheet-body"><TermScope>{children}</TermScope></div>
      {foot && <footer className="mr-sheet-foot">{foot}</footer>}
    </section>
  </TopLayer>;
}
