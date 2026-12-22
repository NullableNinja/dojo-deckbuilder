// The table mat's arena: a fighter's seat panel and the combat stage between them.

import { carriedUpgrades } from "../forge/workshop-table";
import { useFighterRank } from "../forge/fighter-rank";
import { type DragEvent, type ReactNode } from "react";
import { artistUrl, fighterIllustrationUrl, presentationSlug } from "../cards/card-art";
import type { EngineCard } from "./clash-engine.ts";
import { type EngineGame, type EngineSeat } from "./engine-session.ts";
import { comboChip, seatStats, statusLabels, type Exchange, type MatPhase, type PreviewLine } from "./mat-view.ts";
import cardPlaceholderUrl from "../assets/art/card-placeholder-v2.webp";
import { HitFeedback, type Impact } from "./hit-feedback";
import { FighterSprite, useFighterPose } from "./fighter-sprite";
import { CardPicture, ComboChip, GoesFirstNote, type VfxKind, phaseWord, PREVIEW_ICON, StatGlyph, healthTier, hpText, previewClass, previewSentence, useSeats, zoneText, type MatCard } from "./mat-parts";
import type { LivePose } from "./fighter-sprite";
import type { PoseId } from "./fighter-sprites";

/** Posing sprites instead of the fixed portrait (experimental fighter sprites). `pinned` holds a pose per seat id. */
export type MatSprites = { pinned?: Partial<Record<number, PoseId>>; onPose?: (seatId: number, live: LivePose) => void };

export function SeatPanel({ game, seat, label, enemy, vfx, vfxVariant, onInspect, onOpenCombo, onLoadout, overlay, decor, impact, impactKey, still = false, sprites, moment }: { sprites?: MatSprites; moment?: { id: number; zone: string | null; damage: number; reversal: boolean } | null; impact?: Impact | null; impactKey?: number; still?: boolean; game: EngineGame; seat: EngineSeat; label: string; enemy?: boolean; vfx?: VfxKind; vfxVariant?: number; onInspect: (card: MatCard) => void; onOpenCombo?: () => void; onLoadout: () => void; overlay?: ReactNode; decor?: { className?: string; panel?: ReactNode } | null }) {
  const belts = game.definition.progression.belts;
  const fighter = seat.character as MatCard;
  const art = fighterIllustrationUrl(fighter) ?? artistUrl(fighter) ?? cardPlaceholderUrl;
  const belt = belts[seat.beltIndex];
  const nextBelt = belts[seat.beltIndex + 1];
  const xpProgress = nextBelt ? Math.max(0, Math.min(100, (seat.xp - belt.xp) / Math.max(1, nextBelt.xp - belt.xp) * 100)) : 100;
  const hpProgress = Math.max(0, Math.min(100, seat.hp / Math.max(1, seat.maxHp) * 100));
  const stats = seatStats(game, seat);
  const statuses = statusLabels(seat, game);
  // What the player's Gold Stars bought for this seat's fighter (app/forge/workshop-table.ts), as the table recorded it.
  const rank = useFighterRank(seat.id, fighter.catalogId);
  const perks = carriedUpgrades((game as unknown as { tableOptions?: Parameters<typeof carriedUpgrades>[0] }).tableOptions, seat.id, fighter.catalogId).perks;
  // The Combos a fighter knows are looked up in their loadout, and in Known Combos from the Combos chip.
  const combos = comboChip(game, seat);
  const pose = useFighterPose({ game, seat, vfx: vfx === "attack" || vfx === "hit" || vfx === "block" || vfx === "ko" || vfx === "promotion" ? vfx : undefined, vfxId: moment?.id, zone: moment?.zone, damage: moment?.damage, reversal: moment?.reversal, pinned: sprites?.pinned?.[seat.id] ?? null, still });
  return <section className={`fighter-panel fighter-dossier living-fighter-card paper-stack hp-tier-${healthTier(seat.hp, seat.maxHp)} ${enemy ? "is-enemy" : ""}${seat.isBoss ? " is-boss" : ""}${decor?.className ? ` ${decor.className}` : ""}${vfx ? ` ddb-vfx-${vfx} ddb-vfx-v${vfxVariant ?? 0}` : ""}`} data-side={enemy ? "ai" : "player"} data-fighter={presentationSlug(fighter.name)}>
    <i className="fighter-paperclip" aria-hidden="true" />
    <header className="fighter-card-heading"><div><span>{label}</span><button className="fighter-dossier-name" onClick={() => onInspect(fighter)}>{fighter.name}</button>{rank && <small className="fighter-rank">{rank}</small>}</div><b className="fighter-belt-badge" data-belt={presentationSlug(belt.name)}>{belt.name}<small>BELT</small></b></header>
    <div className="fighter-vitality">
      <div><StatGlyph stat="HP" /><b>{seat.hp}</b><span>/ {seat.maxHp} HP</span></div>
      <span className="fighter-hp-track" role="progressbar" aria-label={`${fighter.name} HP`} aria-valuemin={0} aria-valuemax={seat.maxHp} aria-valuenow={seat.hp}><i style={{ width: `${hpProgress}%` }} /></span>
    </div>
    <button type="button" className="fighter-panel-art fighter-card-illustration" onClick={() => onInspect(fighter)} aria-label={`Inspect ${fighter.name}`}><span className="fighter-art-halo" aria-hidden="true" />{sprites ? <FighterSprite card={fighter} pose={pose} alt={fighter.name} still={still} fallback={art} onPose={(live) => sprites.onPose?.(seat.id, live)} /> : <img src={art} alt={fighter.name} decoding="async" />}{overlay}<HitFeedback hp={seat.hp} maxHp={seat.maxHp} impact={impact} impactKey={impactKey} still={still} /><span>Inspect fighter</span></button>
    <div className="fighter-stats fighter-stats--combat" role="group" aria-label={`${fighter.name} combat statistics`}>
      {([["ATK", stats.atk], ["DEF", stats.def], ["SPD", stats.speed]] as const).map(([stat, value]) => <b key={stat}><StatGlyph stat={stat} /><small>{stat}</small><span>{value}</span></b>)}
    </div>
    <div className="fighter-resource-strip">
      <div className="fighter-xp-meter"><span><b>{seat.xp} XP</b><small>{nextBelt ? `${nextBelt.xp} for ${nextBelt.name}` : "Final certification"}</small></span><i role="progressbar" aria-label={`${fighter.name} Belt progress`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(xpProgress)}><em style={{ width: `${xpProgress}%` }} /></i></div>
      <b className="fighter-focus-seal"><StatGlyph stat="FP" /><span>{seat.focus}</span><small>FOCUS</small></b>
    </div>
    <div className="fighter-status-tray" role="group" tabIndex={0} aria-label={`${fighter.name} current statuses`}>{statuses.map((status) => <span key={status}>{status}</span>)}</div>
    <p className="fighter-ability"><b>Registered ability</b><span>{fighter.rulesText ?? "No additional ability."}</span>{perks.length > 0 && <span className="fighter-commendation"><b>Personnel Track</b> {perks.map((perk) => perk.label).join(" · ")}</span>}</p>
    <button type="button" className="fighter-loadout" onClick={onLoadout} aria-haspopup="dialog" aria-label={`${fighter.name} loadout: ${seat.equipment.length} Equipment${combos ? `, ${combos.known} Combos known` : ""}, see every stat source`}>
      <span className="fighter-loadout__label">Loadout</span>
      <span className="fighter-loadout__gear" aria-hidden="true">{seat.equipment.slice(0, 4).map((item) => <i key={item.instanceId} className={seat.exhaustedEquipment.includes(item.instanceId ?? "") ? "is-exhausted" : ""}>{(item.subtype ?? "E").slice(0, 1)}</i>)}{seat.equipment.length > 4 && <i>+{seat.equipment.length - 4}</i>}</span>
      <small>{seat.equipment.length ? `${seat.equipment.length} equipped` : "Stats"}{combos ? ` · ${combos.known}/${combos.slots} Combos` : ""}</small>
    </button>
    {onOpenCombo && <ComboChip game={game} seat={seat} onOpen={onOpenCombo} className="fighter-combo-chip" />}
    {decor?.panel}
  </section>;
}

function StageSlot({ card, side, label, tour, onInspect }: { card: MatCard | null; side: "player" | "ai"; label: string; tour?: string; onInspect: (card: MatCard) => void }) {
  return <div className={`clash-card-slot clash-card-slot--${side} ${card ? "is-occupied" : ""}`} data-tour={tour}>
    <span>{label}</span>
    {card ? <button type="button" onClick={() => onInspect(card)} aria-label={`Inspect ${card.name}`} key={card.instanceId ?? card.id}>
      <span className="clash-card-art"><CardPicture card={card} lazy={false} /></span>
      <span className="clash-card-copy"><b>{card.name}</b><small>{card.subtype || card.cardType}{card.zone ? ` · ${card.zone}` : ""}</small></span>
    </button> : <div className="clash-card-empty"><i aria-hidden="true" /><small>Waiting</small></div>}
  </div>;
}

export function CombatStage({ game, phase, location, selected, incoming, exchange, log, coach, preview, takeTheHit, onInspect, onDropCard }: { game: EngineGame; phase: MatPhase; location: MatCard | null; selected: EngineCard | null; incoming: EngineCard | null; exchange: Exchange | null; log: string[]; coach: string | null; preview: PreviewLine | null; takeTheHit: PreviewLine | null; onInspect: (card: MatCard) => void; onDropCard: (instanceId: string) => void }) {
  const { me: HUMAN, them: COMPUTER } = useSeats();
  const humanCard = selected ?? (incoming ? null : exchange ? (exchange.attacker === HUMAN ? exchange.attackCard : exchange.defenseCard) : null);
  const computerCard = incoming ?? (exchange ? (exchange.attacker === COMPUTER ? exchange.attackCard : exchange.defenseCard) : null);
  const hotZone = game.pendingChoice?.zone ?? (selected ? selected.zone : exchange?.zone ?? exchange?.attackCard?.zone) ?? null;
  const settled = !incoming && !selected && exchange;
  const handleDrop = (event: DragEvent<HTMLDivElement>) => { event.preventDefault(); const id = event.dataTransfer.getData("application/x-dojo-card"); if (id) onDropCard(id); };
  const human = game.players[HUMAN]; const computer = game.players[COMPUTER];
  // The selected card's preview; otherwise, while a strike is incoming, what taking it costs.
  const stageLine = (selected && preview) || (incoming ? takeTheHit : null);
  return <section className={`playtest-combat-desk combat-stage paper-stack state-${phase}`}>
    <header className="combat-stage-heading">
      <button type="button" className="combat-scene-plaque" onClick={() => location && onInspect(location)} aria-haspopup={location ? "dialog" : undefined}>
        <span>Current Location</span>
        <b>{location?.name ?? "No Location"}</b>
        {location && <i className="combat-scene-plaque-rule">Read rule</i>}
        <small><i>SCENE RULE</i>{location?.rulesText ?? "Locations are switched off for this table. No scene rules apply."}</small>
      </button>
      <div><span>ROUND</span><b>{game.round}</b><small>{phaseWord(game, phase)}</small></div>
      <GoesFirstNote game={game} me={HUMAN} them={COMPUTER} variant="desk" />
    </header>
    <div className="clash-field" onDragOver={(event) => event.preventDefault()} onDrop={handleDrop} role="group" aria-label="Combat stage. Drag a playable card here or use its button.">
      <StageSlot card={humanCard as MatCard | null} side="player" label={incoming ? "Your response" : "Your declaration"} onInspect={onInspect} />
      <div className="clash-seal" role="group" aria-label={`${hotZone ?? "No"} combat zone`}><span>{settled ? (exchange.damage > 0 ? "HIT" : "BLOCK") : phaseWord(game, phase)}</span><b>{(hotZone ?? "—").slice(0, 1)}</b><small>{hotZone ?? "Choose a card"}</small></div>
      <StageSlot card={computerCard as MatCard | null} side="ai" label={incoming ? "Incoming strike" : "Opponent filing"} tour={incoming ? "incoming" : undefined} onInspect={onInspect} />
      {stageLine && <div className={`clash-preview ${previewClass(stageLine)}`} aria-hidden="true">
        <span>{selected && preview ? `Preview · ${selected.name}` : "If you take the hit"}</span>
        <b><i>{PREVIEW_ICON[stageLine.tone]}</i>{hpText(stageLine) ?? stageLine.headline}</b>
        <small>{stageLine.headline} · {stageLine.detail}</small>
        {stageLine.zones && stageLine.zones.length > 1 && <small>{zoneText(stageLine)}</small>}
      </div>}
    </div>
    {/* Always mounted, so screen readers hear each new preview. */}
    <p className="sr-only" role="status" aria-live="polite">{stageLine ? `${selected && preview ? selected.name : "Taking the hit"}. ${previewSentence(stageLine)}` : ""}</p>
    {/* The zone strip shows only while a zone is in play; the empty filing lanes stay out of the way. */}
    <div className={`combat-zone-board${hotZone ? "" : " is-idle"}`} role="group" aria-label="Combat zones" aria-hidden={!hotZone}>{["High", "Mid", "Low"].map((zone) => <span className={hotZone?.includes(zone) ? "is-hot" : ""} key={zone}><b>{zone.slice(0, 1)}</b>{zone}</span>)}</div>
    {(() => {
      const mine = human.played.filter((card) => !human.equipment.includes(card));
      const theirs = computer.played.filter((card) => !computer.equipment.includes(card));
      return mine.length || theirs.length ? <div className="live-mat-play live-mat-play--stage">
        {mine.length > 0 && <Lane label="Your filed cards" cards={mine} onInspect={onInspect} />}
        {theirs.length > 0 && <Lane label="Opponent filings" cards={theirs} onInspect={onInspect} />}
      </div> : null;
    })()}
    {exchange ? <blockquote className={`impact-readout exchange-receipt is-${exchange.damage > 0 ? "hit" : "block"}`} data-tour="clash-result" key={exchange.key}>
      <header><span>{exchange.damage > 0 ? "Impact certified" : "Block certified"}</span><b>{exchange.zone ?? exchange.attackCard?.zone ?? ""} · {exchange.reversal ? "REVERSAL" : "STRIKE"}</b></header>
      <p><strong>{exchange.attackCard?.name ?? "Attack"}</strong>{exchange.defenseCard ? <> met <strong>{exchange.defenseCard.name}</strong></> : <> met standing defense</>}</p>
      <div><b>{exchange.attack}<small>ATK</small></b><i>−</i><b>{exchange.block}<small>DEF</small></b><i>=</i><strong>{exchange.damage}<small>HP</small></strong></div>
      {exchange.notes.length ? <small>{exchange.notes.slice(0, 4).join(" · ")}</small> : null}
    </blockquote> : <blockquote className="impact-readout"><span>Latest filing</span><p>{log[0] ?? "The mat is ready."}</p></blockquote>}
    {coach && <p className="contextual-coach-slip"><span>Decision Coach</span><b>{coach}</b></p>}
  </section>;
}

export function Lane({ label, cards, onInspect }: { label: string; cards: EngineCard[]; onInspect: (card: MatCard) => void }) {
  return <section className="mat-lane is-expanded" aria-label={`${label} cards currently on the Live Mat`}>
    <span className="mat-lane-toggle"><span>{label}</span><b>{cards.length ? `${cards.length} CARD${cards.length === 1 ? "" : "S"}` : "CLEAR"}</b></span>
    <div className="mat-lane-cards">{cards.length ? cards.map((card) => <button type="button" onClick={() => onInspect(card)} aria-label={`Inspect ${card.name} filing`} key={card.instanceId}>
      <span className="mat-card-visual"><CardPicture card={card} /></span>
      <span className="mat-card-copy"><b>{card.name}</b><small>{card.subtype || card.cardType}{card.zone ? ` · ${card.zone}` : ""}</small></span>
    </button>) : <p>No cards committed this turn.</p>}</div>
  </section>;
}
