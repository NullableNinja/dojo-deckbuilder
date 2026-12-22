// A fighter's Personnel Track (docs/design/gold-stars-fighter-track.md): their own ladder of permanent upgrades, one
// level at a time for Gold Stars, shown as five promotion ranks of two levels (docs/design/fighter-ranks-study.md).
// A rank ladder sits on top; the rank being worked toward is open level by level, every other rank is one line, and a
// stamp marks a rank-up. Also the Specialty and Cross-Training picks once filed (changed for free between matches), the button that
// files the next level, and the way to return Gold Stars spent in this visit. Story Mode's Gold Stars for the
// fighter's own case are spent on their track first. Shown on the fighter's Personnel File and on the Forge's Upgrade
// a fighter screen. Every change goes through app/forge/workshop.ts; the caller keeps it and announces it.
import { useId, useLayoutEffect, useRef, useState, type FocusEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { availableFor, chooseSpecialty, completesRank, fileTrackLevel, filedLabel, filedLine, nextRankAt, nextTrackLevel, openChoices, playedChoice, rankAt, returnable, returnSpend, trackCosmetics, trackLevel, trackLevels, trackRanks, UPGRADE_RULES, type RankInfo, type StampWallet, type TrackLevel, type Workshop, type WorkshopResult } from "../forge/workshop";
import { WORKSHOP_VISIT } from "../forge/workshop-store";
import { FORGE_FIVE_POLICY } from "../forge/forge-five";
import { ModeLink } from "../play/mode-link";
import type { Seal } from "./personnel";
import { BrassStamp } from "../forge/workshop-stamp";
import "../forge/workshop.css";

type Props = {
  fighter: { catalogId: string; name: string };
  workshop: Workshop;
  wallet: StampWallet;
  /** This fighter's Mastery seals and their progress (app/career/personnel.ts sealsFor), since some levels ask for one. */
  seals: Seal[];
  /** Keep a change; `message` is what the page announces when it is kept. */
  onChange: (result: WorkshopResult, message: string) => void;
  /**
   * Where the File and Return buttons go (mobile app-feel #1): left out, they stay in the track; an element, they render
   * there (a phone screen's action row, app/forge/forge-gold-stars.tsx); null, that row is not mounted yet.
   */
  actionsInto?: HTMLElement | null;
};

/** The track's buttons in place, in the row they were sent to, or nowhere until that row exists. */
function placed(into: HTMLElement | null | undefined, actions: ReactNode): ReactNode {
  if (into === undefined) return actions;
  return into ? createPortal(actions, into) : null;
}

/** A second tap this soon after a file or a return is the same tap again (a quick double tap never files and returns). */
const TAP_GAP_MS = 400;

type TrackActionsProps = {
  id: string; into: HTMLElement | null | undefined; blocked: boolean; why: ReactNode;
  /** Taps on a blocked File so far: each one remounts the note as a status, so it is read out again. */
  nudged: number;
  fileLabel: string | null; returnLabel: string | null; onFile: () => void; onReturn: () => void;
};

/**
 * File and Return, and the note on why a level waits. In place, or in a phone screen's action row (`into`), where the
 * note joins them above the buttons while the level is blocked, so a tap on a waiting File shows why where it was made.
 * One element carries the note's id either way (File is described by it). Moving between the two places (a phone
 * turned) remounts the buttons, so focus follows to the same one.
 */
function TrackActions({ id, into, blocked, nudged, why, fileLabel, returnLabel, onFile, onReturn }: TrackActionsProps) {
  const lastTap = useRef(-Infinity), box = useRef<HTMLDivElement>(null), focused = useRef<number | null>(null);
  const once = (act: () => void) => () => {
    const now = performance.now();
    if (now - lastTap.current < TAP_GAP_MS) return;
    lastTap.current = now;
    act();
  };
  useLayoutEffect(() => {
    const index = focused.current;
    if (index !== null && !box.current?.contains(document.activeElement)) box.current?.querySelectorAll("button")[index]?.focus();
  }, [into]);
  const onFocus = (event: FocusEvent<HTMLDivElement>) => { const target: EventTarget = event.target; focused.current = Array.from(event.currentTarget.querySelectorAll("button")).findIndex((button) => button === target); };
  // Focus moving to something else forgets the button; a button removed under the focus (relatedTarget null) does not.
  const onBlur = (event: FocusEvent<HTMLDivElement>) => { if (event.relatedTarget) focused.current = null; };
  const note = <p className="workshop-note" id={`${id}-why`} key={nudged} role={nudged ? "status" : undefined}>{why}</p>;
  const noteInRow = into !== undefined && blocked;
  return <>
    {placed(into, <>{noteInRow && note}<div ref={box} className="workshop-actions" onFocus={onFocus} onBlur={onBlur}>
      {fileLabel && <button type="button" className="button primary" aria-disabled={blocked || undefined} aria-describedby={`${id}-status ${id}-why`} onClick={once(onFile)}>{fileLabel}</button>}
      {returnLabel && <button type="button" className="button ghost" onClick={once(onReturn)}>{returnLabel}</button>}
    </div></>)}
    {!noteInRow && note}
  </>;
}

const stars = (count: number) => `${count} Gold ${count === 1 ? "Star" : "Stars"}`;
const SEAL_NAME: Record<string, string> = { bronze: "Bronze Seal", silver: "Silver Seal", gold: "Gold Seal" };

type Rung = "filed" | "next" | "ahead";
function LevelRow({ level, rung, label, line, seals }: { level: TrackLevel; rung: Rung; label: string; line: string; seals: ReadonlySet<string> }) {
  const sealMissing = level.needs && !seals.has(level.needs);
  return <li className="track-level" data-rung={rung} aria-current={rung === "next" ? "step" : undefined}>
    <span className="track-level__mark" aria-hidden="true">{rung === "filed" ? "★" : level.level}</span>
    <span className="track-level__body">
      <b>{label}</b>
      <span className="track-level__line">{line}</span>
      <span className="track-level__tags">
        {level.effect || level.choices ? <span className="track-tag" data-kind="play">Plays in your matches</span> : null}
        {level.cosmetic ? <span className="track-tag" data-kind="look">{level.cosmetic.stamp ? "Stamp" : "Look"}: {level.cosmetic.label}</span> : null}
        {rung !== "filed" ? <span className="track-tag" data-kind="price">{stars(level.price)}</span> : null}
        {rung !== "filed" && level.needs ? <span className="track-tag" data-kind={sealMissing ? "locked" : "seal"}>{sealMissing ? `Needs the ${SEAL_NAME[level.needs]}` : SEAL_NAME[level.needs]}</span> : null}
      </span>
    </span>
    <span className="sr-only">{rung === "filed" ? "Filed." : rung === "next" ? "Next." : "Still ahead."}</span>
  </li>;
}

/** The five rungs: filed ranks in brass, the rank being worked toward outlined in ink, the rest muted paper. */
function RankLadder({ ranks, level, fighter }: { ranks: RankInfo[]; level: number; fighter: string }) {
  const next = nextRankAt(level);
  return <ol className="rank-ladder" aria-label={`${fighter}'s ranks`}>
    {ranks.map((rank) => {
      const state = rank.top <= level ? "held" : rank.id === next?.id ? "next" : "ahead";
      return <li key={rank.id} data-state={state} aria-current={state === "next" ? "step" : undefined}>
        <b>{rank.title}</b>
        <small>{rank.seal ? SEAL_NAME[rank.seal].replace(" Seal", "") : "No seal"}</small>
        <span className="sr-only">{state === "held" ? " (held)" : state === "next" ? " (next)" : " (still ahead)"}</span>
      </li>;
    })}
  </ol>;
}

/** A rank that is filed or still ahead, in one line: its title and its two levels. */
function RankLine({ rank, state, labels }: { rank: RankInfo; state: "held" | "ahead"; labels: string[] }) {
  const price = rank.levels.reduce((sum, level) => sum + level.price, 0);
  return <li className="rank-line" data-state={state}>
    <b>{rank.title}</b> <span>{labels.join(", ")}</span>
    {state === "ahead" && <small>{stars(price)}{rank.seal ? ` · ${SEAL_NAME[rank.seal]}` : ""}</small>}
  </li>;
}

/** Only the rank being worked toward is open, level by level; the others are one line each, so a phone shows two to
 * four rows instead of ten (fighter ranks study, "On a phone"). */
function RankedLevels({ workshop, fighter, seals, level }: { workshop: Workshop; fighter: Props["fighter"]; seals: ReadonlySet<string>; level: number }) {
  const working = nextRankAt(level);
  const labelOf = (item: TrackLevel) => (item.level <= level ? filedLabel(workshop, fighter.catalogId, item) : item.label);
  const rungOf = (item: TrackLevel): Rung => (item.level <= level ? "filed" : item.level === level + 1 ? "next" : "ahead");
  return <ol className="track-levels" aria-label={`${fighter.name}'s ranks and levels`}>
    {trackRanks().map((entry) => {
      if (entry.id !== working?.id) return <RankLine key={entry.id} rank={entry} state={entry.top <= level ? "held" : "ahead"} labels={entry.levels.map(labelOf)} />;
      return <li key={entry.id} className="rank-open"><b className="rank-open__title">{entry.title}</b>
        <ol className="track-levels">{entry.levels.map((item) => <LevelRow key={item.id} level={item} seals={seals} rung={rungOf(item)} label={labelOf(item)} line={item.level <= level ? filedLine(workshop, fighter.catalogId, item) : item.line} />)}</ol>
      </li>;
    })}
  </ol>;
}

type TrackChoice = NonNullable<TrackLevel["choices"]>[number];
/** A level's picks: the one it plays marked once it is filed (changed for free), or the one to file it with. */
function ChoicePicker({ name, label, choices, filed, current, picked, onPick }: { name: string; label: string; choices: TrackChoice[]; filed: boolean; current: string | null; picked: string | null; onPick: (stat: string) => void }) {
  return <fieldset className="workshop-options">
    <legend className="workshop-legend">{filed ? `${label} (change it for free between matches)` : `Pick: ${label}`}</legend>
    {choices.map((choice) => <label key={choice.id} className="workshop-option" data-current={(filed && current === choice.stat) || undefined}>
      <input type="radio" name={name} value={choice.stat} checked={picked === choice.stat} onChange={() => onPick(choice.stat)} />
      <span><strong>{choice.label}</strong> <small>{choice.stat}</small><br /><span className="workshop-option__line">{choice.line}</span></span>
    </label>)}
  </fieldset>;
}

/**
 * The pickers of each filed level with choices (changed for free: a change is kept at once) and of the next level when
 * it offers one (the pick it is filed with).
 */
function TrackPicks({ name, fighter, workshop, level, next, picked, onPickNext, onChange }: { name: string; fighter: Props["fighter"]; workshop: Workshop; level: number; next: TrackLevel | null; picked: string | null; onPickNext: (stat: string) => void; onChange: Props["onChange"] }) {
  const offerings = trackLevels().filter((entry) => entry.choices?.length && (entry.level <= level || entry.id === next?.id));
  const played = (record: Workshop, offering: TrackLevel) => playedChoice(record, fighter.catalogId, offering);
  const choose = (offering: TrackLevel, stat: string) => {
    if (offering.level > level) { onPickNext(stat); return; }
    if (stat === played(workshop, offering)?.stat) return;
    const result = chooseSpecialty(workshop, fighter.catalogId, stat, offering.id);
    // A later pick that matched the new stat plays its first choice now (never the same edge twice): say so.
    const moved = offerings.filter((later) => later.level > offering.level && later.level <= level).flatMap((later) => {
      const after = played(result.workshop, later);
      return after && after.stat !== played(workshop, later)?.stat ? [` ${later.label} is now ${after.label}.`] : [];
    });
    onChange(result, `${fighter.name}'s ${offering.label} is now ${offering.choices?.find((choice) => choice.stat === stat)?.label}.${moved.join("")}`);
  };
  return <>{offerings.map((offering) => {
    const filed = offering.level <= level;
    const current = filed ? played(workshop, offering)?.stat ?? null : null;
    return <ChoicePicker key={offering.id} name={`${name}-${offering.id}`} label={offering.label} choices={openChoices(workshop, fighter.catalogId, offering)} filed={filed} current={current} picked={filed ? current : picked} onPick={(stat) => choose(offering, stat)} />;
  })}</>;
}

/**
 * Why the next level waits, as guidance: the seal it needs with what is left ("Bronze Seal: play 2 more matches as
 * Auntie Parry"), or the Gold Stars it costs; null when it can be filed.
 */
function blockedWords(fighterName: string, next: TrackLevel | null, seals: Seal[], have: number) {
  if (!next) return { text: "This fighter's track is complete.", seal: false };
  const seal = next.needs ? seals.find((entry) => entry.id === next.needs && !entry.earned) : undefined;
  if (seal) return { text: `${seal.name}: ${seal.toGo} as ${fighterName}.`, seal: true };
  if (have < next.price) return { text: `You have ${stars(have)} for ${fighterName}; this level costs ${stars(next.price)}.`, seal: false };
  return null;
}

export function FighterTrack({ fighter, workshop, wallet, seals: sealList, onChange, actionsInto }: Props) {
  const id = useId();
  const seals = new Set(sealList.filter((seal) => seal.earned).map((seal) => seal.id));
  const levels = trackLevels();
  const level = trackLevel(workshop, fighter.catalogId);
  const next = nextTrackLevel(workshop, fighter.catalogId);
  const choosing = Boolean(next?.choices?.length);
  const [nextPick, setNextPick] = useState<string | null>(null);
  const nextChoices = next && choosing ? openChoices(workshop, fighter.catalogId, next) : [];
  const picked = nextChoices.find((choice) => choice.stat === nextPick)?.stat ?? nextChoices[0]?.stat ?? null;
  // Story Mode's Gold Stars for this fighter's case count here first; the rest of the wallet after them.
  const own = wallet.earmarked[fighter.catalogId] ?? 0;
  const have = availableFor(wallet, fighter.catalogId);
  const blocked = blockedWords(fighter.name, next, sealList, have);
  // A tap on a level that waits says why again in the note beside the button (read out anew), not in a toast.
  const [nudged, setNudged] = useState(0);

  const ranks = trackRanks();
  const rank = rankAt(level);
  const working = nextRankAt(level);
  // The rank-up moment: set when the level just filed completed a rank; the stamp shows until the next change.
  const [promoted, setPromoted] = useState<string | null>(null);
  const file = () => {
    if (!next) return;
    if (blocked) { setNudged((count) => count + 1); return; }
    const result = fileTrackLevel(workshop, wallet, fighter.catalogId, { seals, stat: choosing ? picked : null, at: new Date().toISOString(), visit: WORKSHOP_VISIT });
    const rankUp = !result.error && completesRank(next.level) ? rankAt(next.level).title : null;
    setPromoted(rankUp);
    onChange(result, `${rankUp ? `Promoted: ${fighter.name} is now ${rankUp}. ` : ""}${fighter.name}: level ${next.level}, ${next.label}, filed. ${stars(next.price)} spent.`);
  };
  const giveBack = () => { setPromoted(null); onChange(returnSpend(workshop, "track", fighter.catalogId, WORKSHOP_VISIT), `Gold Stars returned. ${fighter.name} is back to level ${level - 1}.`); };

  return <section className="workshop-fighter track" aria-labelledby={`${id}-title`} data-open={level > 0 || undefined}>
    <header className="workshop-fighter__head">
      <div>
        <p className="workshop-eyebrow">{UPGRADE_RULES.fighterTrack.name}</p>
        <h3 id={`${id}-title`}>{fighter.name}</h3>
      </div>
      {level > 0 && <div className="track-stamps">
        <BrassStamp label={`Rank: ${rank.title}, level ${level} of ${levels.length}`}>{rank.title}</BrassStamp>
        {trackCosmetics(level).filter((look) => look.stamp).map((look) => <BrassStamp key={look.id} label={`Stamp: ${look.label}`}>{look.label}</BrassStamp>)}
      </div>}
    </header>
    {/* The new rank is on the stamp above, so the banner says "Promoted" once; a screen reader hears the rank too. */}
    {promoted && <p className="rank-up" data-rank={promoted}><span aria-hidden="true">Promoted</span><span className="sr-only">Promoted to {promoted}</span></p>}
    <RankLadder ranks={ranks} level={level} fighter={fighter.name} />
    <p className="workshop-line" id={`${id}-status`}>{next ? `${rank.title}, level ${level} of ${levels.length}. Next: ${next.label}${working ? ` toward ${working.title}` : ""}, ${stars(next.price)} (you have ${have}${own ? `, ${own} of them from ${fighter.name}'s Story case` : ""}).` : `${rank.title}: every level filed.`}</p>
    <TrackPicks name={id} fighter={fighter} workshop={workshop} level={level} next={next} picked={picked} onPickNext={setNextPick} onChange={onChange} />
    <TrackActions id={id} into={actionsInto} blocked={Boolean(blocked)} nudged={nudged} onFile={file} onReturn={giveBack}
      fileLabel={next ? `File level ${next.level}: ${next.label} · ${stars(next.price)}` : null}
      returnLabel={returnable(workshop, "track", fighter.catalogId, WORKSHOP_VISIT) ? `Return level ${level}'s Gold Stars` : null}
      why={blocked
        ? <>{blocked.text}{blocked.seal && <> <ModeLink route={{ page: "personnel", tab: "seals" }}>See the Seals tab</ModeLink></>}</>
        : `${FORGE_FIVE_POLICY.playsIn} A match in progress keeps the upgrades it started with.`} />
    <RankedLevels workshop={workshop} fighter={fighter} seals={seals} level={level} />
  </section>;
}
