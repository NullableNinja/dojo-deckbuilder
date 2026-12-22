// The Corporate Ladder's stop panel, in the run view's stage (app/ladder/ladder-run-view.tsx): the stop the run is on,
// with its header and its choice (a bout, an incident, finds, the Infirmary, a fork, the merchant or the corridor). Every stop is
// drawn from what app/ladder/ladder-run.ts deals; nothing here reads a card, event or layout ID.
import { useId, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { facingProps } from "../cards/card-art";
import { economy } from "../career/career";
import { opponentHpWords } from "../career/spare-uniform";
import { useFaceOffBanter } from "../mat/banter-runtime";
import { FormerEmployeeTag } from "./former-employees.tsx";
import type { AutoContinue } from "../mat/use-auto-continue";
import { bossTitle, boutSetup, directLadderChoice, buyOffer, canAfford, chooseIncident, chooseInfirmary, chooseLane, eliteDrops, flavorFor, FLOORS, forkFor, halfFloorFor, incidentFor, infirmaryFor, isFight, leaveShop, offersFor, passStop, pettyCash, placeWords, rerollOffers, rerollsLeft, resolverOf, rivalFor, shopFor, takeOffer, twistFor, type FieldRun, type Stop } from "./ladder-run";
import { DECK_LABEL, stopLabel } from "./ladder-map";
import { BossDossier, FloorRules } from "./ladder-floor-ui";
import { ChoicePanel, GrudgeSheet, MerchantPanel, NoticeSlip, RouteCards, TwistChip } from "./ladder-stops-ui";
import { IncidentChoices, OfferCard } from "./run-offers";
import { handFloorNote } from "./ladder-orders-ui";
import type { useChainAfter } from "./ladder-chain-after";
import { LadderObjectivePreview, LadderObjectiveProgress, PayChip, useLadderPayPreview } from "./ladder-objective-preview";
import { BY_ID, portrait, shortName } from "./ladder-fighters";
import { PaperDie } from "../story/story-die";
// The corridor rides in the Ladder's own lazy route chunk: a chunk of its own would add its name to Home's preload map.
import CorridorPanel from "./ladder-corridor";

const AUTO_TABLE = economy.packs.earnRules.tables.find((table) => table.id === "auto-battle");
const AUTO_SHARE = AUTO_TABLE?.meritShare ?? 0;
const LADDER_SOURCE = economy.timesheetRules?.sources["ladder-auto"];
/** The Ladder's Timesheet room a day: its dayMerit, else its dayShare of the allowance. */
const LADDER_ROOM = LADDER_SOURCE?.dayMerit ?? Math.floor((economy.timesheetRules?.dailyMerit ?? 0) * (LADDER_SOURCE?.dayShare ?? 1));
const WATCHED_FREE = Boolean(economy.timesheetRules?.sources["ladder-watched"]?.free);

type ChainAfter = ReturnType<typeof useChainAfter>;

/** The face-off before a bout: what the two fighters say (their voice files, or a taunt each). */
function BoutTalk({ matchId, left, right, compact }: { matchId: string; left: string; right: string; compact: boolean }) {
  const talk = useFaceOffBanter({ matchId, mode: "match", left, right, rightIsBoss: false });
  if (!talk || talk.kind === "silence") return null;
  const lines = talk.kind === "conversation" ? talk.turns : talk.lines.filter((line) => line !== null);
  if (!lines.length) return null;
  const linesByFighter = <ul className="field-talk" aria-label="Before the bell">
    {lines.map((line, index) => <li key={`${line.id}-${index}`} className={line.speakerId === left ? "is-you" : "is-them"}>
      <img src={portrait(line.speakerId)} alt="" {...facingProps(portrait(line.speakerId))} /><p><b>{shortName(line.speakerId)}</b>{line.text}</p>
    </li>)}
  </ul>;
  return compact ? <details className="field-briefing-compact field-bout-talk"><summary>Read all banter <span className="field-briefing-preview">{shortName(lines[0].speakerId)}: {lines[0].text}</span></summary>{linesByFighter}</details> : linesByFighter;
}

/** A floor's opening page: shown at its first stop. */
function FloorBriefing({ floorIndex, compact }: { floorIndex: number; compact: boolean }) {
  const floor = FLOORS[floorIndex];
  if (compact) return <><CompactBriefing label="Floor briefing" intro={floor.intro} preview={bossTitle(floorIndex) ? `Boss ahead · ${bossTitle(floorIndex)}` : floor.name} />{floorIndex === 0 && <FloorRules floorIndex={0} />}</>;
  return <header className="field-briefing">
    <span className="field-briefing-number">Floor {floorIndex + 1}</span>
    <h2>{floor.name}</h2>
    {floor.intro && <p>{floor.intro}</p>}
    <FloorRules floorIndex={floorIndex} />
  </header>;
}

function CompactBriefing({ label, intro, preview }: { label: string; intro?: string; preview: string }) {
  if (!intro) return null;
  return <details className="field-briefing-compact">
    <summary>{label}<span className="field-briefing-preview">{preview}</span></summary>
    <p>{intro}</p>
  </details>;
}

/** The top of the stage: a floor's briefing at its first stop, a half floor's at its landing, else one place line. */
function StopHeader({ run, stop, compact }: { run: FieldRun; stop: Stop; compact: boolean }) {
  const half = halfFloorFor(run);
  if (stop.segment === "floor" && stop.index === 0) return <FloorBriefing floorIndex={stop.floor} compact={compact} />;
  if (half && stop.part === "head") return compact
    ? <CompactBriefing label={`Half floor ${half.number} · ${half.name}`} intro={half.intro} preview="Two routes meet at the merchant" />
    : <header className="field-briefing field-briefing--half"><span className="field-briefing-number">Floor {half.number} · half floor</span><h2>{half.name}</h2><p>{half.intro}</p></header>;
  if (compact) return null;
  return <span className="eyebrow">{half ? `${half.name}, Floor ${half.number}` : `${FLOORS[stop.floor].name}, Floor ${stop.floor + 1}`}</span>;
}

function FieldOffers({ run, kind, compact, onSave }: { run: FieldRun; kind: "boon" | "supply" | "vending"; compact: boolean; onSave: (next: FieldRun) => void }) {
  const [selection, setSelection] = useState<number | null>(null);
  const offers = offersFor(run);
  const selected = selection === null ? undefined : offers[selection];
  const selectedCost = selected?.cost ?? 0;
  const take = (offer: Parameters<typeof takeOffer>[1]) => onSave(directLadderChoice(run, takeOffer(run, offer)));
  const takeSelected = () => { if (selected && canAfford(run, selected)) take(selected); };
  const reroll = () => { setSelection(null); onSave(rerollOffers(run)); };
  const rerolls = rerollsLeft(run);
  return <>
    <h2>{kind === "supply" ? "Take one card for your deck" : kind === "vending" ? "Buy one card with HP" : "Pick one reward"}</h2>
    <ul className="field-offers">{offers.map((offer, index) => <OfferCard key={`${offer.boon}-${index}`} offer={offer} disabled={!canAfford(run, offer)} selected={compact ? selection === index : undefined} onTake={() => compact ? setSelection(index) : take(offer)} />)}</ul>
    <div className="field-actions">
      <button type="button" className="button ghost field-reroll" onClick={reroll} disabled={rerolls < 1} aria-describedby="field-reroll-how"><span aria-hidden="true">↻</span> {rerolls ? `Reroll all three (${rerolls} left)` : "No rerolls left"}</button>
      <button type="button" className="button ghost field-skip" onClick={() => onSave(passStop(run))}>Leave it</button>
    </div>
    <p className="field-briefing-preview" id="field-reroll-how">One reroll per run replaces all three offers. Save it for any offer stop.</p>
    {/* The audit's phone overlap: the button pins to the thumb only once an offer is picked, so before that it sits under
        the three offers instead of over the third one's text. */}
    {compact && <button type="button" className={`button primary field-reward-accept${selected ? " pf-pinned-cta" : ""}`} onClick={takeSelected} disabled={!selected || !canAfford(run, selected)}>{selected
      ? `${kind === "vending" ? "Buy" : "Take"} ${selected.label}${selectedCost ? ` · ${run.hp - selectedCost} HP left` : ""}`
      : kind === "vending" ? "Pick a card" : "Pick a reward"} <span aria-hidden="true">→</span></button>}
  </>;
}

/** What an elite drops, in the bout's line: its Locker Key(s), or none when its twist keeps it. */
const dropWords = (keys: string[]) => keys.length ? `Drops ${keys.length > 1 ? `${keys.length} Locker Keys` : "a Locker Key"}: ${keys.join(", ")}` : "No Locker Key on this one";

/** How a bout is played from its stop: auto-battled here, fought on the mat, or handed to auto-continue. */
export type BoutControls = {
  chain: AutoContinue; after: ChainAfter; battling: boolean; autoError: boolean;
  watch: boolean; onWatch: (on: boolean) => void; onAuto: () => void; onFightYourself: () => boolean; onResume?: () => void;
  /** The bout card's heading: where focus lands when a grudge match's sheet (opened on arrival) closes. */
  boutHeading: RefObject<HTMLHeadingElement | null>;
  grudgeOpen: boolean; onGrudgeClosed: () => void;
};

/** The pay and auto-continue notes under a bout's controls. */
function BoutNotes({ run, rival, handFloor }: { run: FieldRun; rival: boolean; handFloor: number }) {
  return <>
    <p className="field-chain-note" id="field-chain-note">Auto-continue plays stop after stop on your Standing Orders and hands the run back when one of your stops comes up. {handFloorNote(shortName(run.fighterId), handFloor)}</p>
    <small className="field-pay-note">{rival ? `A grudge match pays Petty Cash and a reward, never Merit, and is never charged to your Timesheet. Losing it costs HP: you limp on, and the run goes on.` : <>Fighting it yourself pays full Merit and stamps the cards you play. An auto-battle is quick, so it pays {Math.round(AUTO_SHARE * 100)}% of the Merit, with no bonuses or tickets.{WATCHED_FREE ? " Watch its reel to the end and all of it counts toward your level, with no Timesheet. Skipped or unwatched, it" : " It"} draws on the Ladder's Timesheet: {LADDER_ROOM} Merit a day, shared with auto-continue. Both count as a match for {shortName(run.fighterId)}.</>}</small>
  </>;
}

/**
 * Hand play pays the most Merit, so on a paid bout it leads as the primary button (design study W1-11).
 * A grudge match pays nothing, so there the reel keeps the lead (owner, Dec 17).
 */
export function BoutChoices({ handFirst, battling, onAuto, onFightYourself, autoLabel, autoPayId, handPayId, chips }: { handFirst: boolean; battling: boolean; onAuto: () => void; onFightYourself: () => void; autoLabel: string; autoPayId?: string; handPayId?: string; chips?: { auto: ReactNode; hand: ReactNode } }) {
  const kind = (lead: boolean) => `button ${lead ? "primary" : "ghost"}`;
  // W2-12: with pay chips, each button stands over the Merit its way pays (the chip is its description).
  const withChip = (key: string, button: ReactNode, chip: ReactNode) => chips ? <span key={key} className="field-bout-choice">{button}{chip}</span> : button;
  const auto = withChip("auto", <button key="auto" type="button" className={kind(!handFirst)} onClick={onAuto} disabled={battling} aria-describedby={autoPayId}>{battling ? "Battling…" : autoLabel}</button>, chips?.auto);
  const hand = withChip("hand", <button key="hand" type="button" className={kind(handFirst)} onClick={onFightYourself} disabled={battling} aria-describedby={handPayId}>Fight it yourself</button>, chips?.hand);
  return <>{handFirst ? [hand, auto] : [auto, hand]}</>;
}

/**
 * Who meets whom at a bout stop (W2-12): each side's HP under its portrait, and the opponent's difficulty, where the eye
 * already is. The stop panel and auto-continue's between-bouts card share it.
 */
export function FieldVersus({ run, setup }: { run: FieldRun; setup: ReturnType<typeof boutSetup> }) {
  const them = setup.position.seats[1];
  const stillHurt = them.maxHp !== undefined && them.hp < them.maxHp;
  return <div className="field-versus">
    <figure><img src={portrait(run.fighterId)} alt="" {...facingProps(portrait(run.fighterId))} /><figcaption><b>{run.hp}/{run.maxHp} HP</b><span>You</span></figcaption></figure>
    <span aria-hidden="true">vs</span>
    <figure><img src={portrait(setup.opponentId)} alt="" {...facingProps(portrait(setup.opponentId))} /><figcaption><b>{stillHurt ? `${them.hp}/${them.maxHp}` : them.hp} HP</b><span>{setup.difficulty}<span className="sr-only"> difficulty</span></span></figcaption></figure>
  </div>;
}

/** A bout, an elite, a boss or a grudge match: who you face, its twist and stakes, and how to play it. */
function BoutPanel({ run, stop, compact, controls, lead, briefing }: { run: FieldRun; stop: Stop; compact: boolean; controls: BoutControls; lead?: ReactNode; briefing?: ReactNode }) {
  const { chain, after, battling, autoError, watch, onWatch, onAuto, onFightYourself, onResume, boutHeading, grudgeOpen, onGrudgeClosed } = controls;
  const setup = boutSetup(run);
  const opponent = BY_ID.get(setup.opponentId);
  const them = setup.position.seats[1];
  const stillHurt = them.maxHp !== undefined && them.hp < them.maxHp;
  const twist = twistFor(run, run.stop);
  const rival = stop.kind === "rival" ? rivalFor(run) : null;
  const title = rival ? `${rival.title}: ${opponent?.name ?? ""}` : `${opponent?.name}${stop.kind === "boss" ? `, ${bossTitle(stop.floor) ?? "floor boss"}` : stop.kind === "elite" ? ", elite" : ""}`;
  // On a phone the two long notes fold under one line; the controls they explain stay in view.
  const notes = <BoutNotes run={run} rival={Boolean(rival)} handFloor={chain.handFloor} />;
  const payEstimate = useLadderPayPreview(run);
  const handPayId = useId();
  const autoPayId = useId();
  const actions = <>
    <div className="field-bout-controls pf-pinned-cta">
      {onResume ? <button type="button" className="button primary" onClick={onResume}>Resume the bout</button> : <>
        <BoutChoices handFirst={!rival} battling={battling} onAuto={onAuto} onFightYourself={onFightYourself} autoLabel={rival ? "Watch the reel" : "Auto-battle"} autoPayId={payEstimate ? autoPayId : undefined} handPayId={payEstimate ? handPayId : undefined}
          chips={payEstimate ? { auto: <PayChip id={autoPayId} estimate={payEstimate.auto} />, hand: <PayChip id={handPayId} estimate={payEstimate.hand} /> } : undefined} />
        <button type="button" className="button ghost field-chain-start" onClick={battling ? after.toggle : chain.press} aria-pressed={battling ? after.on : undefined} disabled={chain.handFloor < stop.floor + 1} aria-describedby="field-chain-note">{battling && after.on ? "Starts after this bout" : <>Auto-continue <span aria-hidden="true">⇥</span></>}</button>
      </>}
    </div>
    {!onResume && payEstimate && !compact && <LadderObjectivePreview preview={payEstimate} showMeter={false} />}
  </>;
  return <div className={`field-bout${rival ? " field-bout--grudge" : ""}`}>
    {lead && <div className="field-bout-lead">{lead}</div>}
    {rival && <span className="eyebrow">Grudge match · Off the clock</span>}
    {/* LD2: who you face reads first, then the two of you, then the choice. */}
    <h2 ref={boutHeading} tabIndex={-1}>{title}</h2>
    <FieldVersus run={run} setup={setup} />
    {compact && actions}
    {briefing}
    <FormerEmployeeTag staffedBy={setup.staffedBy} />{stop.kind === "boss" && <BossDossier floorIndex={stop.floor} />}
    {twist && <TwistChip name={twist.name} text={twist.text} kind={twist.kind} />}
    {run.buildingNotice && <p className="field-bout-notice"><span className="field-bout-notice__stamp">Building Notice</span> {run.buildingNotice.line}</p>}
    {rival && <p>{rival.text}</p>}
    {stillHurt && !compact && <p>{opponentHpWords(them)}.</p>}
    {stop.kind === "elite" && <p className="field-elite-drops">{dropWords(eliteDrops(run, run.stop))}.</p>}
    {rival && <p className="lstop-stakes">{rival.stakes}</p>}
    <BoutTalk matchId={setup.event.id} left={run.fighterId} right={setup.opponentId} compact={compact} />
    {!compact && actions}
    <div className="field-actions">
      {compact ? <details className="field-notes-fold"><summary>Pay &amp; rules</summary>{!onResume && payEstimate && <LadderObjectivePreview preview={payEstimate} showMeter />}{notes}</details> : notes}
      {!onResume && <button type="button" className="button ghost field-orders-link" onClick={chain.editOrders} aria-haspopup="dialog">Standing Orders</button>}
      {!onResume && !rival && <label className="field-watch"><input type="checkbox" checked={watch} onChange={(event) => onWatch(event.target.checked)} /> Watch auto-battles play out</label>}
      {autoError && <p className="field-auto-error" role="alert">That auto-battle could not finish. Nothing was filed: try again, or fight it yourself.</p>}
    </div>
    {rival && !onResume && <GrudgeSheet open={grudgeOpen && !battling} title={rival.title} text={rival.text} opponentName={opponent?.name ?? ""} stakes={rival.stakes}
      onWatch={() => { onGrudgeClosed(); onAuto(); }} onFight={() => { if (onFightYourself()) onGrudgeClosed(); }} onClose={onGrudgeClosed} returnFocus={boutHeading} />}
  </div>;
}

/** An event stop: an Office Incident, or one of the half floors' decks (errands, wagers, ...). */
function EventPanel({ run, stop, save }: { run: FieldRun; stop: Stop; save: (next: FieldRun) => void }) {
  const incident = incidentFor(run);
  if (!incident) return null;
  const choose = (index: number) => save(directLadderChoice(run, chooseIncident(run, index)));
  const then = incident.beat === 2 ? " · What happens next" : "";
  if (incident.deck !== "office") return <ChoicePanel eyebrow={`${DECK_LABEL[incident.deck] ?? stopLabel(stop)}${then}`} title={incident.title} text={incident.text} choices={incident.choices} onChoose={choose} />;
  return <div className="field-incident">
    <span className="field-incident-stamp" aria-hidden="true">Incident report{then}</span>
    <h2>{incident.title}</h2>
    <p className="field-flavor">{incident.text}</p>
    <IncidentChoices choices={incident.choices} onChoose={choose} disabledText="Not enough Petty Cash" />
  </div>;
}

function InfirmaryPanel({ run, save }: { run: FieldRun; save: (next: FieldRun) => void }) {
  const infirmary = infirmaryFor(run);
  if (!infirmary) return <div className="field-rest"><h2>Rest for a moment</h2><button type="button" className="button primary pf-pinned-cta" onClick={() => save(passStop(run))}>Rest and move on</button></div>;
  return <ChoicePanel eyebrow="Infirmary" title={infirmary.title} text={infirmary.text} choices={infirmary.choices} onChoose={(index) => save(directLadderChoice(run, chooseInfirmary(run, index)))} />;
}

/**
 * A stop's flavor line. On a phone it keeps to two lines (W2-12); when the text runs longer, a More button opens the rest
 * (and Less folds it again), so nothing is cut without a way to read it.
 */
function FlavorLine({ text, clamp }: { text: string; clamp: boolean }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const id = useId();
  const [open, setOpen] = useState(false);
  const [long, setLong] = useState(false);
  useLayoutEffect(() => {
    const line = ref.current;
    if (line && clamp && !open) setLong(line.scrollHeight > line.clientHeight + 1);
  }, [text, clamp, open]);
  const folded = clamp && !open;
  return <div className="field-flavor-line">
    <p ref={ref} id={id} className={`field-flavor${folded ? " is-clamped" : ""}`}>{text}</p>
    {clamp && (long || open) && <button type="button" className="field-flavor-more" aria-expanded={open} aria-controls={id} onClick={() => setOpen((value) => !value)}>{open ? "Less" : "More"}</button>}
  </div>;
}

/** The stop the run is on: its header, place line, notice and flavour, then its own choice. */
export function StopPanel({ run, stop, compact, save, controls }: { run: FieldRun; stop: Stop; compact: boolean; save: (next: FieldRun) => void; controls: BoutControls }) {
  const fork = stop.kind === "fork" ? forkFor(run) : null;
  const shop = stop.kind === "shop" ? shopFor(run) : null;
  const fight = isFight(stop.kind);
  // W2-12: where you are and the stop's flavor are the fight's context, so on a phone they lead the bout card, above the
  // VS (a wider screen already shows them above it). The rest of the briefing stays under the bout's buttons.
  const stopLine = <span className="field-stop-label">{placeWords(run)} · {stopLabel(stop)}</span>;
  const flavor = stop.kind !== "event" && flavorFor(run) ? <FlavorLine text={flavorFor(run)} clamp={compact} /> : null;
  const leads = compact && fight;
  const briefing = <>
    {run.stop === 0 && run.bouts.length === 0 && run.buildingNotice && !leads && <NoticeSlip title={run.buildingNotice.title} line={run.buildingNotice.line} />}
    <StopHeader run={run} stop={stop} compact={compact} />
    {!leads && stopLine}
    {run.notice?.at === run.stop && <p className="field-notice" role="status">{run.notice.die !== undefined && <PaperDie value={run.notice.die} small />}<b>{run.notice.title}.</b> {run.notice.text}</p>}
    {!leads && flavor}
  </>;
  return <>
    {!leads && briefing}
    {fight && <BoutPanel run={run} stop={stop} compact={compact} controls={controls} lead={leads ? <>{stopLine}{flavor}</> : undefined} briefing={compact ? briefing : undefined} />}
    {stop.kind === "event" && <EventPanel run={run} stop={stop} save={save} />}
    {(stop.kind === "boon" || stop.kind === "supply" || stop.kind === "vending") && <FieldOffers key={`${run.id}:${run.stop}`} run={run} kind={stop.kind} compact={compact} onSave={save} />}
    {stop.kind === "infirmary" && <InfirmaryPanel run={run} save={save} />}
    {resolverOf(stop.kind) === "keep-one" && <CorridorPanel run={run} autopilot={controls.chain.running} save={save} />}
    {stop.kind === "fork" && fork && <section className="field-fork" aria-labelledby="field-fork-title">
      <h2 id="field-fork-title">Choose a route</h2>
      <p className="field-flavor">Both routes meet again at the merchant.</p>
      <RouteCards lanes={fork.lanes} resources={{ hp: run.hp, maxHp: run.maxHp, pettyCash: pettyCash(run) }}
        onChoose={(lane) => save(directLadderChoice(run, chooseLane(run, lane as "a" | "b")))} />
    </section>}
    {stop.kind === "shop" && shop && <MerchantPanel name={shop.name} keeper={shop.keeper} text={shop.text} cash={shop.cash} offers={shop.offers}
      onBuy={(index) => save(directLadderChoice(run, buyOffer(run, index)))} onLeave={() => save(leaveShop(run))} leaveLabel="Continue up the ladder" />}
    <LadderObjectiveProgress run={run} />
  </>;
}
