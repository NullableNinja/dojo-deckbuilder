// One card in the phone hand fan (docs/card-faces-plan.md, section 3, row 1), kept apart from app/mat/phone-mat.tsx so
// the mat file's merge surface stays small. A Second Printing (or forged) card is its Standard face: the badge, number,
// word and zone in the strip the fan leaves visible, its playable state by height and a why-chip, and an accessible
// name built by faceSpeech. A First Printing card keeps its printed raster and today's corner index chip.
import type { CSSProperties } from "react";
import type { EngineCard } from "./clash-engine.ts";
import { CardPicture, cardKind, isAttackCard, isDefenseCard, isDigitalCard, num, previewSentence, tourCard, type MatCard } from "./mat-parts";
import { faceModel, faceSpeech, type FaceCard } from "../cards/card-face-model.ts";
import { useCardProgram } from "../cards/card-programs";
import { whyChip, whySentence, type PlayState, type WhyReason } from "./why-chip.ts";
import type { PreviewLine } from "./mat-view.ts";
import { carePackageCardWords } from "../play/care-package";
import { CarePackageMark } from "../play/care-package-parts";
import { RefinedMark, refinedCardWords } from "../cards/refined-mark";
import { useCardFace } from "../cards/card-style";
import type { HandSlot } from "./hand-layouts";

/** A Second Printing card or a forged one: drawn as a digital face, with the shape language. */
export const hasDigitalFace = (card: EngineCard) => isDigitalCard(card) || Boolean((card as { custom?: boolean }).custom);

/**
 * Whether the card wears a badged face (Standard Issue or Two Faces), which shows its own type, number, zone and
 * why-chip. A First Printing raster and the Case File face have no badge, so the hand keeps today's index chip, action
 * hint and playable ring for them.
 */
export function useBadgedFace(card: EngineCard): boolean {
  const face = useCardFace();
  return hasDigitalFace(card) && face !== "case-file";
}

/** The corner index a First Printing raster shows: what kind of card it is and its number that matters most. */
function rasterIndex(card: EngineCard) {
  if (isAttackCard(card)) return { glyph: "✦", value: num(card.stats?.["Attack Power"]), label: "Attack Power" };
  if (isDefenseCard(card)) return { glyph: "◆", value: num(card.stats?.Guard), label: "Guard" };
  const focus = card.focusValue ?? (card as MatCard).details?.["Focus Value"];
  return { glyph: "◎", value: focus === undefined || focus === null || focus === "—" ? null : focus, label: "Focus value" };
}
const zoneMark = (card: EngineCard) => card.zone && card.zone !== "—" ? card.zone : null;

/** What a hand card says about itself, without the closing full stop (marks such as "Refined" follow it). */
export function useHandCardSpeech(card: EngineCard, state: PlayState) {
  const program = useCardProgram(isDigitalCard(card) ? card.catalogId : undefined);
  if (!hasDigitalFace(card)) {
    const mark = rasterIndex(card);
    const zone = zoneMark(card);
    return `${card.name}, ${card.subtype ?? card.cardType}${zone ? `, ${zone}` : ""}${mark.value !== null ? `, ${mark.label} ${mark.value}` : ""}`;
  }
  const face = card as unknown as FaceCard;
  // The play state is said by the caller, with what to do next.
  return faceSpeech(face, faceModel(face, program)).replace(/\.$/, "");
}

/** The play state the face shows: playable, or not and why (the engine's reason, engine/why-not.mjs). */
export const playStateOf = (playable: boolean, why: WhyReason): PlayState => playable ? { playable: true } : { playable: false, why };

/** The sentence the lifted card shows when it can't be played. */
export const liftedWhy = (card: EngineCard, why: WhyReason) => whySentence(why, card as unknown as FaceCard);

export type { HandSlot };

/** The playable mark on a card's edge strip: ember ▲ and the action word, or hatched ✕ and why not, in the why-chip's
 *  short words ("Not now", "Locked", "Spent"…); none while Auto plays. */
function EdgeMark({ playable, action, why, auto }: { playable: boolean; action?: string; why: WhyReason; auto: boolean }) {
  if (auto) return null;
  return playable ? <b className="pm-edge-mark is-playable">▲ {action ?? "Play"}</b> : <b className="pm-edge-mark is-not-now">✕ {whyChip(why)}</b>;
}

/**
 * While Auto plays the seat (app/mat/auto-battle-ui.tsx), the hand is only to look at: no card is playable or wears a
 * why-chip, a press reads the card, and the card Auto is about to play (`auto.pick`) stands up out of the fan.
 */
type HandAuto = { pick: boolean };

/** `lift` nudges a spotlight card behind up or down (px, on top of its place in the fan); `width` narrows the picked card's
 *  empty slot while it stands (mat-clunky PR 1). */
export function PhoneHandCard({ card, index, count, slot, playable, why, answering, selected, action, preview, auto, lift, width, onPress }: {
  card: EngineCard; index: number; count: number; slot: HandSlot; playable: boolean; why: WhyReason; answering: boolean; selected: boolean;
  action?: string; preview: PreviewLine | null; auto: HandAuto | null; lift?: number; width?: number; onPress: (byKeyboard: boolean) => void;
}) {
  const badged = useBadgedFace(card);
  const state = auto ? undefined : playStateOf(playable, why);
  const speech = useHandCardSpeech(card, playStateOf(playable, why));
  const autoPick = Boolean(auto?.pick);
  const now = auto ? (autoPick ? "Auto is playing this card. Press to read it." : "Press to read it.")
    : selected ? "Standing up above your hand. Press to put it back." : action ? `Playable now: ${action}.` : `Not playable now. ${liftedWhy(card, why)}`;
  const label = `${speech}${refinedCardWords(card)}${carePackageCardWords(card)}. ${now}${preview ? ` ${previewSentence(preview)}` : ""}`;
  const mark = badged ? null : rasterIndex(card);
  const zone = zoneMark(card);
  return <li className={`pm-slot${playable ? " is-playable" : " is-unplayable"}${answering && playable ? " is-answer" : ""}${selected ? " is-selected" : ""}${autoPick ? " is-auto-pick" : ""}${badged ? " is-digital" : ""}${slot.scale !== undefined && slot.scale < 1 ? " is-behind" : ""}`}
    style={{ "--pm-slot-x": `${slot.x}px`, "--pm-slot-r": `${slot.rotate}deg`, "--pm-slot-drop": `${slot.drop}px`, "--pm-slot-s": slot.scale ?? 1, translate: lift === undefined ? undefined : `0 ${lift}px`, width, zIndex: autoPick ? count + 1 : slot.z ?? index + 1 } as CSSProperties}>
    <button type="button" className={`pm-card pm-card--${cardKind(card)}`} data-card-id={card.id} {...tourCard("hand-card", card)} aria-pressed={auto ? undefined : selected} aria-label={label} onClick={(event) => onPress(event.detail === 0)}>
      {/* The hand is always on screen: lazy pictures inside its rotated, fixed fan were never painted on tablet widths. */}
      <CardPicture card={card} lazy={false} state={state} />
      {mark && <span className="pm-card-index" aria-hidden="true"><i>{mark.glyph}</i>{mark.value !== null && <b>{mark.value}</b>}{zone && <small>{zone === "Any" ? "ANY" : zone.slice(0, 1)}</small>}</span>}
      <CarePackageMark card={card} />
      <RefinedMark card={card} />
      {!badged && action && <span className="pm-card-hint" aria-hidden="true">{action}</span>}
      {!badged && !playable && !auto && <span className="pm-card-hint is-unavailable" aria-hidden="true">{whyChip(why)}</span>}
      {/* Behind the upright card only an edge shows: the card's name runs down that edge, so a full hand reads at a glance. */}
      {/* Its edge also says whether it can be played, in shape and word as well as colour (mat-clunky PR 1). */}
      {slot.behind && <span className={`pm-card-name is-${slot.behind < 0 ? "left" : "right"}`} aria-hidden="true"><EdgeMark playable={playable} action={action} why={why} auto={Boolean(auto)} />{card.name}</span>}
    </button>
  </li>;
}
