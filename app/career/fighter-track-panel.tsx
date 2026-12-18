// A fighter's Personnel Track (docs/design/gold-stars-fighter-track.md): their own ladder of permanent upgrades, one
// level at a time for Gold Stars. Shows every level (filed, next, or still ahead, with its price and any Mastery seal it
// asks for), the Specialty pick once it is filed (changed for free between matches), the button that files the next
// level, and the way to return Gold Stars spent in this visit. Story Mode's Gold Stars for the fighter's own case are
// spent on their track first. Shown on the fighter's Personnel File and on the Forge's
// Upgrade a fighter screen. Every change goes through app/forge/workshop.ts; the caller keeps it and announces it.
import { useId, useState } from "react";
import { availableFor, chooseSpecialty, fileTrackLevel, filedLabel, filedLine, nextTrackLevel, returnable, returnSpend, specialtyOf, trackLevel, trackLevels, UPGRADE_RULES, type StampWallet, type TrackLevel, type Workshop, type WorkshopResult } from "../forge/workshop";
import { WORKSHOP_VISIT } from "../forge/workshop-store";
import { BrassStamp } from "../forge/workshop-stamp";
import "../forge/workshop.css";

type Props = {
  fighter: { catalogId: string; name: string };
  workshop: Workshop;
  wallet: StampWallet;
  /** The Mastery seals this fighter has earned (app/career/personnel.ts sealsFor), since some levels ask for one. */
  seals: ReadonlySet<string>;
  /** Keep a change; `message` is what the page announces when it is kept. */
  onChange: (result: WorkshopResult, message: string) => void;
};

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
        <span className="track-tag" data-kind={level.cosmetic ? "look" : "play"}>{level.cosmetic ? "Look" : "Plays in your matches"}</span>
        {level.cosmetic && rung === "filed" ? <span className="track-tag" data-kind="pending">Art on order</span> : null}
        {rung !== "filed" ? <span className="track-tag" data-kind="price">{stars(level.price)}</span> : null}
        {rung !== "filed" && level.needs ? <span className="track-tag" data-kind={sealMissing ? "locked" : "seal"}>{sealMissing ? `Needs the ${SEAL_NAME[level.needs]}` : SEAL_NAME[level.needs]}</span> : null}
      </span>
    </span>
    <span className="sr-only">{rung === "filed" ? "Filed." : rung === "next" ? "Next." : "Still ahead."}</span>
  </li>;
}

export function FighterTrack({ fighter, workshop, wallet, seals, onChange }: Props) {
  const id = useId();
  const levels = trackLevels();
  const level = trackLevel(workshop, fighter.catalogId);
  const next = nextTrackLevel(workshop, fighter.catalogId);
  const offering = levels.find((entry) => entry.choices?.length);
  const specialty = specialtyOf(workshop, fighter.catalogId);
  const [picked, setPicked] = useState<string | null>(specialty);
  const choosing = Boolean(next?.choices?.length);
  // Story Mode's Gold Stars for this fighter's case count here first; the rest of the wallet after them.
  const own = wallet.earmarked[fighter.catalogId] ?? 0;
  const have = availableFor(wallet, fighter.catalogId);
  const blocked = !next ? "This fighter's track is complete." : next.needs && !seals.has(next.needs) ? `Earn ${fighter.name}'s ${SEAL_NAME[next.needs]} to file it.` : have < next.price ? `You have ${stars(have)} for ${fighter.name}; this level costs ${stars(next.price)}.` : null;

  const file = () => {
    if (!next) return;
    const result = fileTrackLevel(workshop, wallet, fighter.catalogId, { seals, stat: choosing ? picked : null, at: new Date().toISOString(), visit: WORKSHOP_VISIT });
    onChange(result, `${fighter.name}: level ${next.level}, ${next.label}, filed. ${stars(next.price)} spent.`);
  };
  const choose = (stat: string) => {
    setPicked(stat);
    if (offering && level >= offering.level && stat !== specialty) onChange(chooseSpecialty(workshop, fighter.catalogId, stat), `${fighter.name}'s Specialty is now ${offering.choices?.find((choice) => choice.stat === stat)?.label}.`);
  };
  const giveBack = () => onChange(returnSpend(workshop, "track", fighter.catalogId, WORKSHOP_VISIT), `Gold Stars returned. ${fighter.name} is back to level ${level - 1}.`);
  const showChoices = offering && (level >= offering.level || choosing);

  return <section className="workshop-fighter track" aria-labelledby={`${id}-title`} data-open={level > 0 || undefined}>
    <header className="workshop-fighter__head">
      <div>
        <p className="workshop-eyebrow">{UPGRADE_RULES.fighterTrack.name}</p>
        <h3 id={`${id}-title`}>{fighter.name}</h3>
      </div>
      {level > 0 && <BrassStamp label={`${UPGRADE_RULES.fighterTrack.name} level ${level} of ${levels.length}`}>Level {level}</BrassStamp>}
    </header>
    <div className="track-meter" role="meter" aria-label={`${fighter.name}'s ${UPGRADE_RULES.fighterTrack.name}`} aria-valuemin={0} aria-valuemax={levels.length} aria-valuenow={level} aria-valuetext={`Level ${level} of ${levels.length}`}>
      {levels.map((entry) => <i key={entry.id} data-filed={entry.level <= level || undefined} />)}
    </div>
    <p className="workshop-line" id={`${id}-status`}>{next ? `Level ${level} of ${levels.length}. Next: ${next.label}, ${stars(next.price)} (you have ${have}${own ? `, ${own} of them from ${fighter.name}'s Story case` : ""}).` : `Every level filed: ${levels.length} of ${levels.length}.`}</p>
    {showChoices && offering?.choices && <fieldset className="workshop-options">
      <legend className="workshop-legend">{level >= offering.level ? "Specialty (change it for free between matches)" : "Pick a Specialty"}</legend>
      {offering.choices.map((choice) => <label key={choice.id} className="workshop-option" data-current={(level >= offering.level && specialty === choice.stat) || undefined}>
        <input type="radio" name={`${id}-specialty`} value={choice.stat} checked={picked === choice.stat} onChange={() => choose(choice.stat)} />
        <span><strong>{choice.label}</strong> <small>{choice.stat}</small><br /><span className="workshop-option__line">{choice.line}</span></span>
      </label>)}
    </fieldset>}
    <div className="workshop-actions">
      {next && <button type="button" className="button primary" aria-disabled={Boolean(blocked) || undefined} aria-describedby={`${id}-status ${id}-why`} onClick={file}>File level {next.level}: {next.label} · {stars(next.price)}</button>}
      {returnable(workshop, "track", fighter.catalogId, WORKSHOP_VISIT) && <button type="button" className="button ghost" onClick={giveBack}>Return level {level}'s Gold Stars</button>}
    </div>
    <p className="workshop-note" id={`${id}-why`}>{blocked ?? "Levels that play count in your own matches against the computer: Quick Duel, Personnel sparring, Story Mode chapters, the Corporate Ladder and the Job Board. A match in progress keeps the upgrades it started with."}</p>
    <ol className="track-levels" aria-label={`${fighter.name}'s levels`}>
      {levels.map((entry) => <LevelRow key={entry.id} level={entry} seals={seals} rung={entry.level <= level ? "filed" : entry.level === level + 1 ? "next" : "ahead"} label={entry.level <= level ? filedLabel(workshop, fighter.catalogId, entry) : entry.label} line={entry.level <= level ? filedLine(workshop, fighter.catalogId, entry) : entry.line} />)}
    </ol>
  </section>;
}
