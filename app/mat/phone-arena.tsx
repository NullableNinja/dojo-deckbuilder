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
import { arenaCardDecor } from "./arena-card-fx";

// ---------- Arena ----------

export const ZONES = ["High", "Mid", "Low"] as const;

type ArenaProps = PhoneMatProps["arena"] & { game: EngineGame; me: EngineSeat; them: EngineSeat; selected: EngineCard | null; selectedPreview: PreviewLine | null; still: boolean; onInspect: (card: MatCard) => void; onLoadout: (seat: number) => void; onLog: () => void };

export function PhoneArena({ game, me, them, incoming, exchange, latest, takeTheHit, thinking, vfx, location, selected, selectedPreview, still, onInspect, onLoadout, onLog }: ArenaProps) {
  const hotZone = game.pendingChoice?.zone ?? (selected ? selected.zone : incoming?.zone ?? exchange?.zone ?? exchange?.attackCard?.zone) ?? null;
  const scene = locationBackdropUrl(location);
  const backdrop = hasLocationBackdrop(location);
  const sceneRule = location?.rulesText?.split(/Scene Change:/i, 1)[0]?.trim();
  const line = (selected && selectedPreview) || (incoming ? takeTheHit : null);
  return <section className={`pm-arena${hotZone ? " has-zone" : ""}${incoming ? " has-incoming" : ""}`} aria-label="The mat">
    <div className={`pm-scene${backdrop ? " has-backdrop" : ""}`} aria-hidden="true">
      {scene && <img key={scene} src={scene} alt="" decoding="async" />}
      {!backdrop && <span className="pm-floor" />}
    </div>
    <div className="pm-arena-rail">
      {location && <button type="button" className="pm-location" onClick={() => onInspect(location)} aria-label={`Location: ${location.name}. Read its rule`}><span>Location</span><b>{location.name}</b>{sceneRule && <small>{sceneRule}</small>}</button>}
      {incoming && <IncomingStrike card={incoming} zone={game.pendingChoice?.zone ?? incoming.zone} attackTotal={takeTheHit?.attackTotal} damage={takeTheHit?.amount} onInspect={onInspect} />}
      {thinking && <span className="pm-thinking"><i /><i /><i /> {thinking}</span>}
      {!incoming && <GoesFirstNote game={game} me={me.id} them={them.id} variant="phone" />}
    </div>
    <div className="pm-zones" aria-hidden="true">{ZONES.map((zone) => <span key={zone} className={hotZone?.includes(zone) || hotZone === "Any" ? "is-hot" : ""}><b>{zone}</b></span>)}</div>
    <PhoneFighter game={game} seat={me} side="player" vfx={vfx} still={still} onLoadout={() => onLoadout(me.id)} />
    <PhoneFighter game={game} seat={them} side="ai" vfx={vfx} still={still} onLoadout={() => onLoadout(them.id)} />
    {!incoming && <PhoneClash exchange={exchange} latest={latest} standing={Boolean(selected)} me={me.id} onInspect={onInspect} onLog={onLog} />}
    {/* Always mounted, so screen readers hear each new preview. */}
    <p className="sr-only" role="status" aria-live="polite">{line ? `${hotZone ? `${hotZone} lane. ` : ""}${selected ? selected.name : "Taking the hit"}. ${previewSentence(line)}` : hotZone ? `${hotZone} lane active.` : ""}</p>
  </section>;
}

function IncomingStrike({ card, zone, attackTotal, damage, onInspect }: { card: EngineCard; zone?: string | null; attackTotal?: number; damage?: number; onInspect: (card: MatCard) => void }) {
  const label = `Incoming · ${zone && zone !== "—" ? zone : "Any"}`;
  return <button type="button" className="pm-incoming" data-tour="incoming" onClick={() => onInspect(card as MatCard)} aria-label={`${label}: ${card.name}${attackTotal === undefined ? "" : `, ${attackTotal} ATK`}${damage === undefined ? "" : `, ${damage} damage without a card`}. Inspect`}>
    <span><i className="pm-lane-icon" aria-hidden="true">◆</i> {label}{attackTotal === undefined ? "" : ` · ${attackTotal} ATK`}</span>
    <strong>{card.name}</strong>
    {damage !== undefined && <small>{damage} damage without a card</small>}
  </button>;
}

/** How much of the fighter's box a standing fighter fills, top to toe. */
const STANDING_HEIGHT = .94;

export function PhoneFighter({ game, seat, side, vfx, still, onLoadout }: { game: EngineGame; seat: EngineSeat; side: "player" | "ai"; vfx: Vfx | null; still: boolean; onLoadout: () => void }) {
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
  const moments = vfx?.arenaMoments?.filter((moment) => moment.player === seat.id) ?? [];
  const decor = arenaCardDecor(seat.arena, moments, mine ? "right" : "left");
  return <figure className={`pm-fighter pm-fighter--${side}${kind ? ` is-${kind}` : ""}${decor ? ` fx-compact fx-no-tabs ${decor.className}` : ""}`} data-framed={frame ? "" : undefined} style={frame}>
    <button type="button" onClick={onLoadout} aria-haspopup="dialog" aria-label={`Fighter info: ${fighter.name}`}>
      <FighterSprite card={fighter} pose={pose} alt="" still={still} fallback={fighterIllustrationUrl(fighter) ?? artistUrl(fighter) ?? cardPlaceholderUrl} />
    </button>
    {decor?.panel}
    <HitFeedback hp={seat.hp} maxHp={seat.maxHp} impact={impact} impactKey={vfx?.id} still={still} />
  </figure>;
}

/**
 * The middle of the arena shows the last exchange, or else the latest filing as a small chip on the floor. The chip
 * stays away while a card stands (the card is the news) and for a scene change (the Scene chip already names it).
 */
function PhoneClash({ exchange, latest, standing, me, onInspect, onLog }: { exchange: Exchange | null; latest: { text: string; kind: string } | null; standing: boolean; me: number; onInspect: (card: MatCard) => void; onLog: () => void }) {
  if (exchange) {
    const hit = exchange.damage > 0;
    const yours = exchange.attacker === me;
    const modifier = exchange.notes.find((note) => !/^(card|base|fighter)\b/i.test(note));
    const singleCard = !exchange.attackCard || !exchange.defenseCard;
    return <div className={`pm-clash is-settled is-${hit ? "hit" : "block"}${singleCard ? " is-single" : ""}`} key={exchange.key}>
      {exchange.attackCard && <ClashCard card={exchange.attackCard} ribbon={yours ? "Your strike" : "Their strike"} onInspect={onInspect} />}
      {exchange.defenseCard && <ClashCard card={exchange.defenseCard} ribbon={yours ? "Their guard" : "Your guard"} onInspect={onInspect} />}
      <button type="button" className="pm-result" data-tour="clash-result" aria-haspopup="dialog" onClick={onLog} aria-label={`${exchange.attackCard?.name ?? "Attack"}: ${exchange.attack} attack minus ${exchange.block} defense, ${hit ? `${exchange.damage} damage` : "blocked"}${modifier ? `, ${modifier}` : ""}. Open the fight log.`}>
        <strong>{hit ? `−${exchange.damage}` : "Blocked"}</strong>
        <small>{exchange.attack} ATK − {exchange.block} DEF{exchange.reversal ? " · Reversal" : ""}</small>
        <small className="pm-result-modifier">{modifier ?? "Fight log"} ›</small>
      </button>
    </div>;
  }
  if (standing || latest?.kind === "scene-change") return null;
  return <div className="pm-clash is-quiet"><p className="pm-latest">{latest?.text ?? "The mat is ready."}</p></div>;
}

function ClashCard({ card, ribbon, onInspect }: { card: EngineCard; ribbon: string; onInspect: (card: MatCard) => void }) {
  return <button type="button" className={`pm-clash-card pm-clash-card--${cardKind(card)}`} onClick={() => onInspect(card as MatCard)} aria-label={`${ribbon}: ${card.name}. Inspect`}>
    <span className="pm-clash-ribbon">{ribbon}</span>
    <CardPicture card={card} lazy={false} />
  </button>;
}
