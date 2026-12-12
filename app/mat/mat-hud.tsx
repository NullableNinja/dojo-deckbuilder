// The table mat's score bar fighters, its team roster rail and a fighter's spoken line.

import { useEffect, useState, type CSSProperties } from "react";
import { artistUrl, facingProps, fighterIllustrationUrl } from "../cards/card-art";
import { type EngineAction, type EngineGame, type EngineSeat } from "./engine-session.ts";
import cardPlaceholderUrl from "../assets/art/card-placeholder-v2.webp";
import { deliveryNote } from "./banter-runtime";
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
    <span><small>{side === "player" ? (kicker && kicker !== "Field Agent" ? `YOU · ${kicker}` : "YOU") : seat.isBoss ? "BOSS" : kicker ?? "COMPUTER"} · {seat.character.name}</small></span><b>{title}</b>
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

/** Tag Team / Boss Blitz roster: who is active, who is benched, who is down, and the tag buttons. */
export function EngineRosterRail({ seat, tags, onTag }: { seat: EngineSeat; tags: EngineAction[]; onTag?: (action: EngineAction) => void }) {
  const { me: HUMAN } = useSeats();
  const roster = seat.roster ?? [];
  const side = seat.id === HUMAN ? "player" : "ai";
  const owner = side === "player" ? "Your team" : "Their team";
  const standing = roster.filter((entry) => !entry.knockedOut).length;
  return <section className={`roster-rail roster-rail--${side}`} aria-label={`${owner}: ${standing} of ${roster.length} fighters standing`}>
    <header><span>{owner}</span><b>{standing} / {roster.length} standing</b></header>
    <ol>{roster.map((entry, index) => {
      const active = index === seat.activeIndex;
      const hp = active ? seat.hp : entry.hp ?? 0;
      const maxHp = active ? seat.maxHp : entry.maxHp ?? seat.maxHp;
      const percent = Math.max(0, Math.min(100, Math.round(hp / Math.max(1, maxHp) * 100)));
      const tag = tags.find((action) => action.fighterIndex === index);
      const card = entry.character as MatCard;
      return <li key={`${card.catalogId}-${index}`} className={`roster-slot${active ? " is-active" : ""}${entry.knockedOut ? " is-ko" : ""}`}>
        <span className="roster-portrait" aria-hidden="true"><img src={fighterIllustrationUrl(card) ?? artistUrl(card) ?? cardPlaceholderUrl} alt="" />{entry.knockedOut && <b>K.O.</b>}</span>
        <span className="roster-copy"><b>{card.name}</b><span className="roster-hp" role="meter" aria-label={`${card.name} HP`} aria-valuemin={0} aria-valuemax={maxHp} aria-valuenow={hp}><i style={{ width: `${percent}%` }} /></span><small>{entry.knockedOut ? "K.O." : active ? "On the mat" : `${hp}/${maxHp} HP`}</small></span>
        {tag && onTag && <button type="button" className="roster-action roster-action--tag" data-label="Tag in" onClick={() => onTag(tag)} aria-label={`Tag ${card.name} in`} />}
      </li>;
    })}</ol>
  </section>;
}

export function MatchCue({ said, name, side, still }: { said: { text: string; delivery: string }; name: string; side: "player" | "ai"; still: boolean }) {
  const [visible, setVisible] = useState(true);
  useEffect(() => { const timer = window.setTimeout(() => setVisible(false), still ? 6000 : 4200); return () => window.clearTimeout(timer); }, [still]);
  if (!visible) return null;
  const note = deliveryNote(said.delivery);
  return <div className={`match-cue match-cue--${side}${note ? ` is-${note}` : ""}${still ? " is-still" : ""}`} role="status" aria-live="polite"><b>{name}</b><span>{note === "writes" ? `(writes) ${said.text}` : note === "captioned" ? `[${said.text}]` : `“${said.text}”`}</span></div>;
}
