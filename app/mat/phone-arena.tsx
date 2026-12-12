// The phone mat's arena: both fighters facing off on the scene, the High / Mid / Low bands and the clash.

import { type CSSProperties } from "react";
import { artistUrl, fighterIllustrationUrl, hasLocationBackdrop, locationBackdropUrl } from "../cards/card-art";
import type { EngineCard } from "./clash-engine.ts";
import type { EngineGame, EngineSeat } from "./engine-session.ts";
import { FighterSprite, useFighterPose } from "./fighter-sprite";
import { resolveSprite } from "./fighter-sprites";
import { useSpriteBounds } from "./sprite-frame";
import { HitFeedback } from "./hit-feedback";
import { CardPicture, GoesFirstNote, cardKind, previewSentence, type MatCard, type Vfx } from "./mat-parts";
import { type Exchange, type PreviewLine } from "./mat-view.ts";
import cardPlaceholderUrl from "../assets/art/card-placeholder-v2.webp";
import type { PhoneMatProps } from "./phone-mat";

// ---------- Arena ----------

export const ZONES = ["High", "Mid", "Low"] as const;

export type ArenaProps = PhoneMatProps["arena"] & { game: EngineGame; me: EngineSeat; them: EngineSeat; selected: EngineCard | null; selectedPreview: PreviewLine | null; still: boolean; onInspect: (card: MatCard) => void };

export function PhoneArena({ game, me, them, incoming, exchange, latest, takeTheHit, thinking, vfx, location, selected, selectedPreview, still, onInspect }: ArenaProps) {
  const hotZone = game.pendingChoice?.zone ?? (selected ? selected.zone : incoming?.zone ?? exchange?.zone ?? exchange?.attackCard?.zone) ?? null;
  const scene = locationBackdropUrl(location);
  const backdrop = hasLocationBackdrop(location);
  const line = (selected && selectedPreview) || (incoming ? takeTheHit : null);
  return <section className={`pm-arena${hotZone ? " has-zone" : ""}${incoming ? " has-incoming" : ""}`} aria-label="The mat">
    <div className={`pm-scene${backdrop ? " has-backdrop" : ""}`} aria-hidden="true">
      {scene && <img key={scene} src={scene} alt="" decoding="async" />}
      {!backdrop && <span className="pm-floor" />}
    </div>
    <div className="pm-arena-rail">
      {location && <button type="button" className="pm-location" onClick={() => onInspect(location)} aria-label={`Scene: ${location.name}. Read its rule`}><span>Scene</span><b>{location.name}</b></button>}
      {incoming && <IncomingStrike card={incoming} zone={game.pendingChoice?.zone ?? incoming.zone} attackTotal={takeTheHit?.attackTotal} onInspect={onInspect} />}
      {thinking && <span className="pm-thinking"><i /><i /><i /> {thinking}</span>}
      {!incoming && <GoesFirstNote game={game} me={me.id} them={them.id} variant="phone" />}
    </div>
    <div className="pm-zones" aria-hidden="true">{ZONES.map((zone) => <span key={zone} className={hotZone?.includes(zone) || hotZone === "Any" ? "is-hot" : ""}><b>{zone}</b></span>)}</div>
    <PhoneFighter game={game} seat={me} side="player" vfx={vfx} still={still} onInspect={onInspect} />
    <PhoneFighter game={game} seat={them} side="ai" vfx={vfx} still={still} onInspect={onInspect} />
    {!incoming && <PhoneClash exchange={exchange} latest={latest} me={me.id} onInspect={onInspect} />}
    {/* Always mounted, so screen readers hear each new preview. */}
    <p className="sr-only" role="status" aria-live="polite">{line ? `${selected ? selected.name : "Taking the hit"}. ${previewSentence(line)}` : ""}</p>
  </section>;
}

export function IncomingStrike({ card, zone, attackTotal, onInspect }: { card: EngineCard; zone?: string | null; attackTotal?: number; onInspect: (card: MatCard) => void }) {
  const label = `Incoming · ${zone && zone !== "—" ? zone : "Any"}`;
  return <button type="button" className="pm-incoming" data-tour="incoming" onClick={() => onInspect(card as MatCard)} aria-label={`${label}: ${card.name}${attackTotal === undefined ? "" : `, ${attackTotal} ATK`}. Inspect`}>
    <span>{label}</span>
    <strong>{attackTotal === undefined ? card.name : <>{attackTotal} <small>ATK</small></>}</strong>
  </button>;
}

/** How much of the fighter's box a standing fighter fills, top to toe. */
export const STANDING_HEIGHT = .94;

export function PhoneFighter({ game, seat, side, vfx, still, onInspect }: { game: EngineGame; seat: EngineSeat; side: "player" | "ai"; vfx: Vfx | null; still: boolean; onInspect: (card: MatCard) => void }) {
  const fighter = seat.character as MatCard;
  const mine = side === "player";
  const kind = mine ? vfx?.human : vfx?.computer;
  const pose = useFighterPose({ game, seat, vfx: kind === "attack" || kind === "hit" || kind === "block" || kind === "ko" || kind === "promotion" ? kind : undefined, vfxId: vfx?.id, zone: vfx?.impact?.zone ?? null, damage: vfx?.impact?.damage ?? 0, reversal: vfx?.impact?.reversal ?? false, still });
  const impact = vfx?.impact && vfx.impact.side === (mine ? "human" : "computer") ? vfx.impact : null;
  // Both fighters stand the same height, feet on one line: every pose is placed by where this fighter stands in
  // their Ready Stance (app/mat/sprite-frame.ts). The opponent is mirrored, so their figure's centre is mirrored too.
  const reference = resolveSprite(fighter, "ready-stance");
  const bounds = useSpriteBounds(reference.source === "portrait" ? undefined : reference.url);
  const frame = bounds ? { "--fx-h": STANDING_HEIGHT / (bounds.bottom - bounds.top), "--fx-bottom": bounds.bottom, "--fx-cx": mine ? (bounds.left + bounds.right) / 2 : 1 - (bounds.left + bounds.right) / 2, "--fx-aspect": bounds.aspect } as CSSProperties : undefined;
  // A status landing on this fighter plays on them: a brass lift for one that helps, an ink wash for one that hurts.
  const status = vfx?.status && vfx.status.side === (mine ? "human" : "computer") ? vfx.status : null;
  return <figure className={`pm-fighter pm-fighter--${side}${kind ? ` is-${kind}` : ""}`} data-framed={frame ? "" : undefined} style={frame}>
    {status && <span key={vfx?.id} className={`pm-status-moment is-${status.polarity}`} data-effect={status.effect} aria-hidden="true"><i /><i /><i /></span>}
    <button type="button" onClick={() => onInspect(fighter)} aria-label={`Inspect ${fighter.name}`}>
      <FighterSprite card={fighter} pose={pose} alt="" still={still} fallback={fighterIllustrationUrl(fighter) ?? artistUrl(fighter) ?? cardPlaceholderUrl} />
    </button>
    <HitFeedback hp={seat.hp} impact={impact} impactKey={vfx?.id} still={still} />
  </figure>;
}

/** The middle of the arena shows the last exchange or the latest filing. */
export function PhoneClash({ exchange, latest, me, onInspect }: { exchange: Exchange | null; latest: string | null; me: number; onInspect: (card: MatCard) => void }) {
  if (exchange) {
    const hit = exchange.damage > 0;
    const yours = exchange.attacker === me;
    return <div className={`pm-clash is-settled is-${hit ? "hit" : "block"}`} key={exchange.key}>
      {exchange.attackCard && <ClashCard card={exchange.attackCard} ribbon={yours ? "Your strike" : "Their strike"} onInspect={onInspect} />}
      {exchange.defenseCard && <ClashCard card={exchange.defenseCard} ribbon={yours ? "Their guard" : "Your guard"} onInspect={onInspect} />}
      <p className="pm-result" data-tour="clash-result" aria-label={`${exchange.attackCard?.name ?? "Attack"}: ${exchange.attack} attack minus ${exchange.block} defense, ${hit ? `${exchange.damage} damage` : "blocked"}`}>
        <strong>{hit ? `−${exchange.damage}` : "Blocked"}</strong>
        <small>{exchange.attack} ATK − {exchange.block} DEF{exchange.reversal ? " · Reversal" : ""}</small>
      </p>
    </div>;
  }
  return <div className="pm-clash is-quiet"><p className="pm-latest">{latest ?? "The bell is about to ring."}</p></div>;
}

export function ClashCard({ card, ribbon, onInspect }: { card: EngineCard; ribbon: string; onInspect: (card: MatCard) => void }) {
  return <button type="button" className={`pm-clash-card pm-clash-card--${cardKind(card)}`} onClick={() => onInspect(card as MatCard)} aria-label={`${ribbon}: ${card.name}. Inspect`}>
    <span className="pm-clash-ribbon">{ribbon}</span>
    <CardPicture card={card} lazy={false} />
  </button>;
}
