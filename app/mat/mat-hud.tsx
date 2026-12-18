// The table mat's score bar fighters, its team roster rail and a fighter's spoken line.

import { useEffect, useState, type CSSProperties } from "react";
import { artistUrl, facingProps, fighterIllustrationUrl } from "../cards/card-art";
import { type EngineAction, type EngineGame, type EngineSeat } from "./engine-session.ts";
import { hudKicker } from "./hud-kicker.ts";
import { deliveryNote } from "./banter-runtime";
import { memberState, portraitUrl, teamMembers, TeamSheet } from "./mat-team-sheet";
import { MomentumMeter, useHpTrail, healthTier, healthTierWord, hpValueText, hpBand, hpMood, useSeats, type MatCard } from "./mat-parts";

export function HudFighter({ game, seat, side, title, kicker }: { game: EngineGame; seat: EngineSeat; side: "player" | "ai"; title: string; kicker?: string }) {
  const percent = Math.max(0, Math.min(100, seat.hp / Math.max(1, seat.maxHp) * 100));
  const { trail, healed, hurt } = useHpTrail(percent);
  const portrait = fighterIllustrationUrl(seat.character as MatCard) ?? artistUrl(seat.character as MatCard);
  const moods = hpMood(seat);
  const notches = Math.max(1, Math.floor(seat.maxHp / 5));
  return <div data-tour={side === "player" ? "hud-self" : "hud-opponent"} className={`battle-hud-fighter battle-hud-fighter--${side} hp-tier-${healthTier(seat.hp, seat.maxHp)} hp-band-${hpBand(percent)}${moods.map((mood) => ` hp-${mood}`).join("")}`} style={{ "--hp-progress": `${percent}%` } as CSSProperties}>
    {/* Phones: the fighter columns scroll away during an exchange, so the HUD carries a small portrait token. */}
    {portrait && <picture key={hurt} className={`hud-portrait${hurt ? " is-hurt" : ""}`} aria-hidden="true"><img src={portrait} alt="" decoding="async" {...facingProps(portrait)} /></picture>}
    {/* W2-18: the fighter is the headline; who plays it (your handle, or the computer's title) is the small line above. */}
    <span><small>{hudKicker(seat, side, title, kicker)}</small></span><b>{seat.character.name}</b>
    <div className="hp-row"><strong>{seat.hp}<small> HP</small><span className="hp-tier-word" aria-hidden="true">{healthTierWord(seat.hp, seat.maxHp)}</span></strong><i role="progressbar" aria-label={`${seat.character.name} health${moods.length ? `, ${moods.join(", ")}` : ""}`} aria-valuemin={0} aria-valuemax={seat.maxHp} aria-valuenow={seat.hp} aria-valuetext={hpValueText(seat.hp, seat.maxHp)}>
      <em className="hp-trail" style={{ width: `${Math.max(trail, percent)}%` }} />
      <em className="hp-fill" style={{ width: `${percent}%` }}>
        <span className="hp-gloss" />
        {moods.includes("poisoned") && <span className="hp-bubbles">{Array.from({ length: 7 }, (_, index) => <i key={index} style={{ left: `${8 + index * 13}%`, animationDelay: `${(index * 370) % 2100}ms` }} />)}</span>}
        {moods.includes("burning") && <span className="hp-flames" />}
        {moods.includes("frozen") && <span className="hp-frost" />}
        {moods.includes("soaked") && <span className="hp-wave" />}
      </em>
      <span className="hp-notches" style={{ "--notches": notches } as CSSProperties} />
      {healed > 0 && <span key={healed} className="hp-heal" />}
    </i>
    {moods.includes("guarded") && <b className="hp-shield" title="Guarded: damage is reduced">⛨</b>}
    {moods.includes("bleeding") && <span className="hp-drips"><i /><i /><i /></span>}
    {moods.includes("burning") && <span className="hp-sparks"><i /><i /><i /><i /></span>}
    </div>
    <MomentumMeter game={game} seat={seat} />
  </div>;
}

/**
 * Tag Team / Boss Blitz roster: who is active, who is benched, who is down, and the tag buttons. On a tablet or desktop the rail
 * shows portraits and HP only (tablet-mat.css) and its "Team" button opens the full team sheet (app/mat/mat-team-sheet.tsx).
 */
export function EngineRosterRail({ seat, tags, onTag }: { seat: EngineSeat; tags: EngineAction[]; onTag?: (action: EngineAction) => void }) {
  const { me: HUMAN } = useSeats();
  const [sheetOpen, setSheetOpen] = useState(false);
  const members = teamMembers(seat, tags);
  const side = seat.id === HUMAN ? "player" : "ai";
  const owner = side === "player" ? "Your team" : "Their team";
  const standing = members.filter((member) => !member.knockedOut).length;
  return <section className={`roster-rail roster-rail--${side}`} aria-label={`${owner}: ${standing} of ${members.length} fighters standing`}>
    <header><span>{owner}</span><b>{standing} / {members.length} standing</b>
      <button type="button" className="roster-sheet-open" aria-haspopup="dialog" onClick={() => setSheetOpen(true)} aria-label={`Open ${owner.toLowerCase()}: ${standing} of ${members.length} standing${members.some((member) => member.tag) ? ", a tag is ready" : ""}`}>Team</button>
    </header>
    <ol>{members.map((member) => {
      const { card, tag } = member;
      return <li key={`${card.catalogId}-${member.index}`} className={`roster-slot${member.active ? " is-active" : ""}${member.knockedOut ? " is-ko" : ""}`}>
        <span className="roster-portrait" aria-hidden="true"><img src={portraitUrl(card)} alt="" />{member.knockedOut && <b>K.O.</b>}</span>
        <span className="roster-copy"><b>{card.name}</b><span className="roster-hp" role="meter" aria-label={`${card.name} HP`} aria-valuemin={0} aria-valuemax={member.maxHp} aria-valuenow={member.hp}><i style={{ width: `${member.percent}%` }} /></span><small>{memberState(member)}</small></span>
        {tag && onTag && <button type="button" className="roster-action roster-action--tag" data-label="Tag in" onClick={() => onTag(tag)} aria-label={`Tag ${card.name} in`} />}
      </li>;
    })}</ol>
    <TeamSheet open={sheetOpen} owner={owner} members={members} onTag={onTag} onClose={() => setSheetOpen(false)} />
  </section>;
}

export function MatchCue({ said, name, side, still }: { said: { text: string; delivery: string }; name: string; side: "player" | "ai"; still: boolean }) {
  const [visible, setVisible] = useState(true);
  useEffect(() => { const timer = window.setTimeout(() => setVisible(false), still ? 6000 : 4200); return () => window.clearTimeout(timer); }, [still]);
  if (!visible) return null;
  const note = deliveryNote(said.delivery);
  return <div className={`match-cue match-cue--${side}${note ? ` is-${note}` : ""}${still ? " is-still" : ""}`} role="status" aria-live="polite"><b>{name}</b><span>{note === "writes" ? `(writes) ${said.text}` : note === "captioned" ? `[${said.text}]` : `“${said.text}”`}</span></div>;
}
