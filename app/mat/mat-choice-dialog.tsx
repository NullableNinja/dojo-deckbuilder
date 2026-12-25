// A decision the engine asks the mat's human seat to answer in a dialog.

import { useEffect, useRef, type MouseEvent as ReactMouseEvent } from "react";
import { pressThenRun } from "./press-then-run.ts";
import { artistUrl } from "../cards/card-art";
import { useSheetTabTrap } from "./sheet-tab-trap";
import { type EngineGame, type EnginePending } from "./engine-session.ts";
import { choicePrompt, choiceTitle, findInstance, type PreviewLine } from "./mat-view.ts";
import cardPlaceholderUrl from "../assets/art/card-placeholder-v2.webp";
import { CardPicture, useSeats, type MatCard } from "./mat-parts";
import { optionGlyph } from "./choice-glyph.ts";
import { decisionSourceId, orderQuestionCards, orderQuestionPrompt } from "./order-question.ts";

const SECONDARY_OPTION = /^(pass|skip|cancel|decline|keep)$/i;
const SECONDARY_LABEL = /^(skip|keep|leave|decline|cancel|no\b)/i;
const ZONE_LETTER: Record<string, string> = { High: "H", Mid: "M", Low: "L" };

/**
 * A decision the engine is waiting on: a centred sheet over the mat. Zones are three big buttons with their damage
 * preview; cards show as small cards; an option with an amount is a glyph tile ("+1 Focus", then what it does: "Focus
 * 3 → 4"; app/mat/choice-glyph.ts); "skip / keep / cancel" options sit in a quieter row. Number keys pick an option and
 * Tab stays inside; once it closes, the mat hands focus back (app/mat/mat-focus-keeper.ts). It cannot be dismissed and has no Back: the engine allows no cancel, the game needs an answer.
 * Each option carries a spotlight hook (data-tour="choice-option", its id as data-tour-value) so a guided tour can light
 * the one it asks for; outside a tour the hooks do nothing. The sheet covers the mat's AUTO button, so when Auto may take
 * the seat it offers "Let Auto play" (`onAuto`): Auto takes the seat and answers this decision with its own judgement.
 */
export function ChoiceDialog({ game, pending, zones, onChoose, onAuto }: { game: EngineGame; pending: EnginePending; zones: PreviewLine["zones"] | null; onChoose: (optionId: string) => void; onAuto?: () => void }) {
  const { me: HUMAN } = useSeats();
  const sheetRef = useRef<HTMLElement>(null);
  const zoneChoice = pending.kind === "attack-zone";
  const best = zoneChoice ? zones?.[0]?.zone : undefined;
  const cardFor = (option: EnginePending["options"][number]) => findInstance(game, String((option as { cardId?: string }).cardId ?? option.id).replace(/^(discard|activate):/, ""));
  const secondary = pending.options.filter((option) => SECONDARY_OPTION.test(option.id) || SECONDARY_LABEL.test(option.label));
  const primary = pending.options.filter((option) => !secondary.includes(option));
  const playEffect = pending.kind === "sp-precommit";
  const sourceId = decisionSourceId(pending) ?? (playEffect ? pending.cardId : undefined);
  const source = sourceId ? findInstance(game, sourceId) : null;
  const title = playEffect ? source?.name ?? "Choose a card effect" : choiceTitle(pending);
  const asked = choicePrompt(game, pending, HUMAN);
  const prompt = playEffect ? "Choose which effect to apply when you play this card." : orderQuestionCards(pending) ? orderQuestionPrompt(source?.name ?? null, asked) : asked;
  // A Combo learned at a promotion or by Breakthrough is a certification moment: brass, like a reward.
  const tone = pending.kind === "denied-attack" ? "stamp" : pending.kind === "status-reward" || pending.kind.startsWith("combo-") || (pending as { characterAbility?: string }).characterAbility ? "brass" : zoneChoice ? "action" : "ink";
  useEffect(() => {
    const sheet = sheetRef.current;
    // Focus starts on the recommended option when there is one (the coach's call), else the first.
    (sheet?.querySelector<HTMLButtonElement>("button.is-recommended") ?? sheet?.querySelector<HTMLButtonElement>("button"))?.focus();
    const onKey = (event: KeyboardEvent) => {
      const index = Number(event.key) - 1;
      if (Number.isInteger(index) && index >= 0 && index < pending.options.length && !event.metaKey && !event.ctrlKey && !event.altKey) { event.preventDefault(); const optionId = [...primary, ...secondary][index].id; pressThenRun(sheetRef.current?.querySelector<HTMLElement>(`[aria-keyshortcuts="${index + 1}"]`) ?? null, () => onChoose(optionId)); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pending]); // eslint-disable-line react-hooks/exhaustive-deps
  useSheetTabTrap(sheetRef);
  const tap = (optionId: string) => (event: ReactMouseEvent<HTMLButtonElement>) => pressThenRun(event.currentTarget, () => onChoose(optionId));
  const key = (option: EnginePending["options"][number]) => [...primary, ...secondary].indexOf(option) + 1;
  return <div className="qd-choice" role="presentation">
    <section ref={sheetRef} className={`qd-choice__sheet tone-${tone}`} data-tour={`choice-${pending.kind}`} role="dialog" aria-modal="true" aria-labelledby="qd-choice-title" aria-describedby="qd-choice-prompt">
      <header className="qd-choice__head">
        {source && <span className="qd-choice__source"><img src={artistUrl(source as MatCard) ?? cardPlaceholderUrl} alt="" /></span>}
        <div>{source && !playEffect && <span className="qd-choice__eyebrow">{source.name}</span>}<h2 id="qd-choice-title">{title}</h2><p id="qd-choice-prompt">{prompt}</p></div>
      </header>
      {zoneChoice ? <div className="qd-choice__zones">{primary.map((option) => { const damage = zones?.find((entry) => entry.zone.toLowerCase() === option.id.toLowerCase()); return <button type="button" key={option.id} className={option.id === best ? "is-best" : ""} onClick={tap(option.id)} aria-keyshortcuts={String(key(option))}>
        <b aria-hidden="true">{ZONE_LETTER[option.id] ?? option.label[0]}</b><span>{option.label}</span>{damage && <small>{damage.amount} damage if unblocked</small>}{option.id === best && <em>Best zone</em>}<kbd aria-hidden="true">{key(option)}</kbd>
      </button>; })}</div>
        : <div className={`qd-choice__options${primary.some((option) => cardFor(option)) ? " has-cards" : ""}`}>{primary.map((option) => { const card = cardFor(option); const glyph = card || option.recommended ? null : optionGlyph(option.label, game.players[HUMAN] ?? null); if (glyph) return <button type="button" key={option.id} className={`is-glyph tone-${glyph.tone}`} data-tour="choice-option" data-tour-value={option.id} onClick={tap(option.id)} aria-keyshortcuts={String(key(option))} aria-label={`${option.label}.${glyph.result ? ` ${glyph.result.replace(/ → /g, " to ").replace(/ · /g, ". ")}.` : ""}`}>
          <b className="qd-choice__glyph" aria-hidden="true">{glyph.glyph}</b>{glyph.result && <small className="qd-choice__result" aria-hidden="true">{glyph.result}</small>}<kbd aria-hidden="true">{key(option)}</kbd>
        </button>; return <button type="button" key={option.id} className={`${card ? "is-card" : "is-text"}${option.recommended ? " is-recommended" : ""}`} data-tour="choice-option" data-tour-value={option.id} onClick={tap(option.id)} aria-keyshortcuts={String(key(option))}>
          {card && <span className="qd-choice__art"><CardPicture card={card} /></span>}
          <span className="qd-choice__text">{card && <span className="qd-choice__kind">{card.subtype || card.cardType}</span>}<b>{option.label}</b>{card?.rulesText && <small>{card.rulesText}</small>}{option.recommended && <small className="qd-choice__pick"><em>Coach's pick.</em> {option.why}</small>}</span>
          <kbd aria-hidden="true">{key(option)}</kbd>
        </button>; })}</div>}
      {(secondary.length > 0 || onAuto) && <footer className="qd-choice__secondary">{secondary.map((option) => <button type="button" key={option.id} onClick={tap(option.id)} aria-keyshortcuts={String(key(option))}>{option.label}<kbd aria-hidden="true">{key(option)}</kbd></button>)}
        {onAuto && <button type="button" className="qd-choice__auto" onClick={onAuto}>Let Auto play<small>Auto decides this and plays on</small></button>}</footer>}
    </section>
  </div>;
}

/** The one in-match line: a speech bubble by the speaker's side for a few seconds. Never blocks input. */
