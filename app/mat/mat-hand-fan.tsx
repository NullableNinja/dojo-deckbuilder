// The table mat's hand: the fan of cards, one hand card and a played card on the stage.

import { type CSSProperties, type DragEvent, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import type { EngineCard } from "./clash-engine.ts";
import { type EnginePending } from "./engine-session.ts";
import { type PreviewLine } from "./mat-view.ts";
import { CardPicture, tourCard, PREVIEW_ICON, cardKind, previewClass, previewSentence, zoneText, type MatCard } from "./mat-parts";
import { buyLabel, wearPrice } from "./durability";
import { useWearTable, WearGlyph } from "./durability-parts";
import { carePackageCardWords } from "../play/care-package";
import { CarePackageMark } from "../play/care-package-parts";
import { RefinedMark, refinedCardWords } from "../cards/refined-mark";
import { hasDigitalFace, liftedWhy, playStateOf, useBadgedFace, useHandCardSpeech } from "./phone-hand-card";
import { type HandWhy, type WhyReason } from "./why-chip.ts";

function beginCardDrag(event: DragEvent<HTMLElement>, card: EngineCard, allowed: boolean) {
  if (!allowed || !card.instanceId) { event.preventDefault(); return; }
  event.dataTransfer.effectAllowed = "move";
  event.dataTransfer.setData("application/x-dojo-card", card.instanceId);
}

type HandFanProps = {
  cards: EngineCard[];
  raised: boolean;
  idle: boolean;
  answering: EnginePending["kind"] | null;
  heading: string;
  selectedId: string | null;
  enabled: (card: EngineCard) => boolean;
  hintFor: (card: EngineCard) => string | undefined;
  previewFor: (card: EngineCard) => PreviewLine | null;
  onPress: (card: EngineCard) => void;
  /** A mouse pointer entered or left the hand: raising it saves a click on "Show hand". */
  onHover: (inside: boolean) => void;
  onInspect: (card: MatCard) => void;
  onToggle: () => void;
  /** Why a card the engine did not offer can't be played now, by instance ID (engine/why-not.mjs via app/mat/why-chip.ts). */
  why: HandWhy;
  pill: ReactNode;
  /** Auto is playing the seat: the hand is dimmed, to read only, and the card Auto picked stands up. */
  auto?: boolean;
};

/**
 * The hand as a free-floating fan along the bottom edge: no panel, cards tucked low until hover,
 * keyboard focus, a tap, a selection or an answer window raises them. The ledger (counters) and
 * the action pill sit in their own columns, so the fan can never cover them.
 */
export function HandFan({ cards, raised, idle, answering, heading, selectedId, enabled, hintFor, previewFor, onPress, onHover, onInspect, onToggle, why, pill, auto }: HandFanProps) {
  const moveFocus = (event: ReactKeyboardEvent<HTMLOListElement>) => {
    const faces = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>(".qd-hand-card-face"));
    const index = faces.findIndex((face) => face.parentElement?.contains(document.activeElement));
    if (index < 0) return;
    const target = ({ ArrowRight: index + 1, ArrowDown: index + 1, ArrowLeft: index - 1, ArrowUp: index - 1, Home: 0, End: faces.length - 1 } as Record<string, number>)[event.key];
    if (target === undefined) return;
    event.preventDefault();
    faces[Math.max(0, Math.min(faces.length - 1, target))]?.focus();
  };
  const middle = (cards.length - 1) / 2;
  return <section className={`qd-hand${raised ? " is-raised" : ""}${idle ? " is-idle" : ""}${answering ? ` is-answering is-answering--${answering}` : ""}${selectedId ? " has-selection" : ""}${auto ? " is-auto" : ""}`} aria-label="Your hand">
    <div className="qd-hand-fan-zone" data-pager-ignore="" onPointerEnter={(event) => event.pointerType === "mouse" && onHover(true)} onPointerLeave={(event) => event.pointerType === "mouse" && onHover(false)}>
      <ol className="qd-hand-fan" id="qd-hand-fan" aria-label={`Your hand, ${cards.length} card${cards.length === 1 ? "" : "s"}. ${heading}`} onKeyDown={moveFocus}>
        {cards.map((card, index) => <HandCard key={card.instanceId} card={card} offset={index - middle} total={cards.length} selected={selectedId === card.instanceId} playable={enabled(card)} why={why(card.instanceId)} answer={Boolean(answering) && enabled(card)} hint={hintFor(card)} preview={previewFor(card)}
          auto={auto} onPress={() => onPress(card)} onInspect={() => onInspect(card)} />)}
      </ol>
    </div>
    <div className="qd-hand-bar">
      <div className="qd-hand-handle">
        <button type="button" className="qd-hand-toggle" aria-expanded={raised} aria-controls="qd-hand-fan" onClick={onToggle}><i aria-hidden="true">{raised ? "▾" : "▴"}</i>{raised ? "Tuck hand" : "Show hand"}</button>
      </div>
      {pill}
    </div>
  </section>;
}

/** `auto`: Auto holds the hand; pressing a card reads it, and the selected card is the one Auto is about to play. */
function HandCard({ card, offset, total, selected, playable, why, answer, hint, preview, auto = false, onPress, onInspect }: { card: MatCard; offset: number; total: number; selected: boolean; playable: boolean; why: WhyReason; answer: boolean; hint?: string; preview: PreviewLine | null; auto?: boolean; onPress: () => void; onInspect: () => void }) {
  const kindLabel = String(card.details?.Type ?? card.subtype ?? card.cardType);
  const zone = card.zone && card.zone !== "—" ? card.zone : null;
  const focus = card.focusValue ?? card.details?.["Focus Value"];
  const action = playable && hint ? hint : null;
  const autoPick = auto && selected;
  // A badged face names its own type, number and zone (the shape language); the file tab is for faces without a badge
  // (First Printing rasters and the Case File face). While Auto holds the hand no card wears a why-chip.
  const badged = useBadgedFace(card);
  const playState = auto ? undefined : playStateOf(playable, why);
  const speech = useHandCardSpeech(card, playStateOf(playable, why));
  const state = auto ? (autoPick ? "Auto is playing this card. Press to read it." : "Press to read it.")
    : selected ? (action ? `Selected. Press again to ${action}.` : `Selected. ${liftedWhy(card, why)}`) : action ? `Press to look closer, then again to ${action}.` : `Not playable now. ${badged ? liftedWhy(card, why) : ""} Press to look closer.`;
  const label = `${badged ? speech : `${card.name}, ${kindLabel}${zone ? `, ${zone}` : ""}`}${refinedCardWords(card)}${carePackageCardWords(card)}. ${state}${preview ? ` ${previewSentence(preview)}` : ""}`;
  // The fan pose lives on the slot, so the card inside stays free for useCardMotion's draw animation.
  return <li className={`qd-hand-slot${playable ? " is-playable" : " is-unplayable"}${answer ? " is-answer" : ""}${selected ? " is-selected" : ""}${autoPick ? " is-auto-pick" : ""}${badged ? " is-digital" : ""}`} style={{ "--fan-offset": offset, "--fan-total": total } as CSSProperties}>
    <article className={`qd-hand-card qd-hand-card--${cardKind(card)}`} draggable={playable} onDragStart={(event) => beginCardDrag(event, card, playable)} data-card-id={card.id}>
      <button type="button" className="qd-hand-card-face" data-hand-card="" {...tourCard(selected && !auto ? "hand-card standing-card" : "hand-card", card)} aria-disabled={!playable || undefined} aria-label={label} onClick={onPress}>
        {!badged && <span className="qd-hand-card-tab" aria-hidden="true"><b>{action ?? kindLabel}</b>{zone && <i>{zone}</i>}{focus !== undefined && focus !== null && focus !== "—" && <em title="Focus value">{focus}</em>}</span>}
        <span className="qd-hand-card-art"><CardPicture card={card} state={playState} /></span>
        <CarePackageMark card={card} />
        <RefinedMark card={card} />
        {preview && <span className={`qd-hand-card-preview ${previewClass(preview)}`} aria-hidden="true">
          <b><i>{PREVIEW_ICON[preview.tone]}</i>{preview.whose === "opponent" ? "→ " : ""}{preview.headline}</b>
          {/* The numbers behind it read once the card stands up and zooms. */}
          <span className="qd-hand-card-preview-more"><small>{preview.detail}</small>{preview.zones && preview.zones.length > 1 && <small>{zoneText(preview)}</small>}{preview.breakdown && <small>{preview.breakdown}</small>}</span>
        </span>}
      </button>
      {/* The whole card at reading size, popped above a hovered, focused or selected digital card. */}
      {badged && <span className="qd-hand-pop" aria-hidden="true"><CardPicture card={card} state={playState} /></span>}
      {/* Auto's pick carries the Auto tape instead: the card itself already opens it to read. */}
      {autoPick ? <span className="qd-hand-card-auto" aria-hidden="true">Auto</span> : <button type="button" className="qd-hand-card-inspect" onClick={onInspect} aria-label={`Inspect ${card.name}`}>Inspect</button>}
    </article>
  </li>;
}

/**
 * A raster card's tile: the art-window crop, its type strip, its name and rules, and its cost line. A digital face prints
 * all of these itself, so it gets none of them: drawn under the face they printed over its own name and rules.
 */
function RasterTile({ card, label, price, worn }: { card: MatCard; label?: string; price?: string; worn: boolean }) {
  return <>
    <span className="play-card-art-window"><CardPicture card={card} /></span>
    <span className="play-card-kind">{label}</span>
    <span className="play-card-fallback"><b>{card.name}</b><small>{(card.rulesText ?? "No additional effect.").slice(0, 88)}</small><em>{card.catalogId}</em></span>
    <span className="play-card-meta"><b className={worn ? "is-worn" : undefined}>{worn && <WearGlyph />}{price ?? card.fpCost ?? "—"}<small> COST</small></b><strong>{card.focusValue ?? "—"}<small> FOCUS</small></strong><em>{card.zone ?? "—"} · {card.timing ?? "—"}</em></span>
  </>;
}

export function PlayCard({ card, selected, disabled, hint, onClick, onInspect, price }: { card: MatCard; selected?: boolean; disabled?: boolean; hint?: string; onClick?: () => void; onInspect: () => void; price?: string }) {
  const kind = cardKind(card);
  const wearTable = useWearTable();
  const worn = price !== undefined && wearTable === "on" && wearPrice(card) !== null;
  const canDrag = !disabled && Boolean(onClick);
  const digital = hasDigitalFace(card);
  // The move this card offers ("Buy"), in words on the tile: its reach never rests on the border's colour alone.
  const offered = hint && !disabled ? hint : null;
  return <article className={`play-card play-card--${kind} ${selected ? "is-selected" : ""} ${disabled ? "is-disabled" : ""}${digital ? " is-digital" : ""}`} draggable={canDrag} onDragStart={(event) => beginCardDrag(event, card, canDrag)} data-card-id={card.id}>
    <button className="play-card-main" {...(price !== undefined ? tourCard("market-card", card) : {})} disabled={disabled || !onClick} onClick={onClick} aria-label={price !== undefined ? buyLabel(`${hint ?? "Use"} ${card.name}`, Number(price), worn) : `${hint ?? "Use"} ${card.name}`}>
      {digital
        ? <><span className="play-card-face"><CardPicture card={card} price={price !== undefined} /></span>{offered && <span className="play-card-hint">{hint}</span>}</>
        : <RasterTile card={card} label={offered ? hint : card.subtype || card.cardType} price={price} worn={worn} />}
    </button>
    <button type="button" className="play-card-inspect" onClick={onInspect} aria-label={`Inspect ${card.name}`}><span className="play-card-inspect-lens" aria-hidden="true" /></button>
  </article>;
}
