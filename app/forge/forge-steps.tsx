// The Card Forge builder's five steps, one decision each (app/forge/forge-builder.tsx frames them): Type (Attack, Defense or
// Kata, then the zone on a body diagram), Power (a big − / + and the price slip), Effect (good first picks, then More
// effects grouped On them / On you), Look (the name with a new idea, the picture with Change pose, and the art desk for
// everything else) and Finish (a checklist, then where the card goes: the Market by default, or just My cards). Every
// control the Forge's how-to can light carries a data-tour hook (docs/card-forge-v6-plan.md lists them).
import { useState, type ReactNode, type Ref } from "react";
import { FORGE_KINDS, FORGE_MENU, type ForgeDesign, type ForgeKind, type MenuEffect } from "./card-forge";
import { effectChoices, effectSide, finishChecklist, priceStep, type Destination, type FinishPlan } from "./forge-flow";
import { effectCost, effectHelp } from "./forge-pricing";
import { RadioSegment } from "./forge-segment";
import { PriceSlip } from "./forge-slip";
import { ForgeTerm } from "./forge-words";
import { CAST_MEMBERS, poseLabel, poseRetired } from "./forge-assets";
import { ForgePosePicker } from "./forge-pose-sheet";
import type { Scene } from "./forge-scene";
import type { BinderEntry } from "./forge-binder";

/** A step's question and the line under it. */
type StepCopy = { question: string; lead: string };

export function stepCopy(design: ForgeDesign, step: string): StepCopy {
  const kind = FORGE_MENU.kinds[design.kind];
  switch (step) {
    case "type": return { question: "What kind of card?", lead: "This decides what it does in a match. You can change it later." };
    case "power": return kind.stat
      ? { question: design.kind === "Defense" ? "How much does it block?" : "How hard does it hit?", lead: design.kind === "Defense" ? "Guard is how much damage it stops. Each point adds 1 to the price." : "Attack Power is the damage it deals if it gets through. Each point adds 1 to the price." }
      : { question: "What does it cost?", lead: "A Kata has no power and no zone: its price is its effects." };
    case "effect": return {
      question: design.kind === "Kata" ? "What does it do?" : `What else happens when it ${design.kind === "Defense" ? "blocks" : "hits"}?`,
      lead: design.kind === "Kata" ? `Pick one or two. A Kata needs at least one.` : `Pick up to ${FORGE_MENU.maxEffects === 2 ? "two" : FORGE_MENU.maxEffects}. None is fine too: a plain card is cheaper.`,
    };
    case "look": return { question: "Name it and pick the picture", lead: "The Forge gave it a name and a picture that fits. Keep them or change them." };
    default: return { question: "Ready. Where should it go?", lead: "" };
  }
}

// ---------- 1 Type ----------

const KIND_LINES: Record<ForgeKind, { badge: string; line: string }> = {
  Attack: { badge: "ATK", line: "A strike. If it gets through, it deals damage." },
  Defense: { badge: "DEF", line: "A block. It stops an Attack aimed at its zone." },
  Kata: { badge: "KATA", line: "A move for your own turn: a boost, with no damage and no zone." },
};
const ZONE_WORDS: Record<string, string> = { High: "Head", Mid: "Body", Low: "Legs", Any: "+½ price" };

/** The body diagram: head, body and legs, the chosen zone inked in (Any inks all three). Decoration: the radios say it. */
function ZoneFigure({ zone }: { zone: string }) {
  const on = (part: string) => zone === part || zone === "Any" ? "true" : undefined;
  return <svg className="forge-zone-figure" viewBox="0 0 40 92" aria-hidden="true">
    <circle cx="20" cy="11" r="9" data-on={on("High")} />
    <rect x="9" y="24" width="22" height="30" rx="4" data-on={on("Mid")} />
    <rect x="9" y="57" width="10" height="33" rx="4" data-on={on("Low")} />
    <rect x="21" y="57" width="10" height="33" rx="4" data-on={on("Low")} />
  </svg>;
}

export function TypeStep({ design, onChange }: { design: ForgeDesign; onChange: (patch: Partial<ForgeDesign>) => void }) {
  const range = FORGE_MENU.kinds[design.kind];
  return <div className="forge-step-body">
    <RadioSegment<ForgeKind> label="Type" options={FORGE_KINDS} value={design.kind} onChange={(kind) => onChange({ kind })} className="forge-kinds" tour="forge-type"
      optionLabel={(kind) => `${kind}: ${KIND_LINES[kind].line}`}
      render={(kind) => <><span className="forge-kind-badge" data-kind={kind} aria-hidden="true">{KIND_LINES[kind].badge}</span><span className="forge-kind-copy"><b>{kind}</b><span>{KIND_LINES[kind].line}</span></span></>} />
    <p className="forge-hint forge-kind-line" aria-hidden="true">{KIND_LINES[design.kind].line}</p>
    {range.zone ? <div className="forge-zone">
      <h3 className="forge-group-title">{design.kind === "Defense" ? "What does it block?" : "Where does it aim?"}</h3>
      <div className="forge-zone-row">
        <ZoneFigure zone={design.zone} />
        <div className="forge-zone-pick">
          <RadioSegment label="Zone" options={FORGE_MENU.zones} value={design.zone} onChange={(zone) => onChange({ zone })} className="forge-segment forge-zones" tour="forge-zone"
            optionLabel={(zone) => `${zone}: ${ZONE_WORDS[zone] ?? zone}`} render={(zone) => <><b>{zone}</b><small>{ZONE_WORDS[zone] ?? ""}</small></>} />
          <p className="forge-hint">{design.zone === "Any"
            ? design.kind === "Attack" ? "Any zone: you choose High, Mid or Low each time you play it. Costs a little more." : "Any zone: it can block an Attack to any zone. Costs a little more."
            : design.kind === "Attack" ? `It hits Attacks aimed ${design.zone === "Mid" ? "at the body" : design.zone === "High" ? "at the head" : "at the legs"}: a ${design.zone} Defense stops it.` : `It stops Attacks aimed here.`}</p>
        </div>
      </div>
    </div> : <p className="forge-hint">A Kata is played on your own turn for its effect: no zone and no power.</p>}
  </div>;
}

// ---------- 2 Power ----------

export function PowerStep({ design, onChange }: { design: ForgeDesign; onChange: (patch: Partial<ForgeDesign>) => void }) {
  const range = FORGE_MENU.kinds[design.kind];
  return <div className="forge-step-body">
    {range.stat && <div className="forge-power" role="group" aria-labelledby="forge-power-label">
      <span className="forge-group-title" id="forge-power-label">{range.stat}</span>
      <div className="forge-power-stepper">
        <button type="button" data-tour="forge-power-minus" onClick={() => onChange({ power: design.power - 1 })} disabled={design.power <= range.min} aria-label={`${range.stat}: less`}>−</button>
        <output aria-live="polite" aria-label={range.stat}>{design.power}</output>
        <button type="button" data-tour="forge-power-plus" onClick={() => onChange({ power: design.power + 1 })} disabled={design.power >= range.max} aria-label={`${range.stat}: more`}>+</button>
      </div>
      <small>{range.min} to {range.max}</small>
    </div>}
    <PriceSlip design={design} />
  </div>;
}

// ---------- 3 Effect ----------

const LIMIT_NOTE = `At most ${FORGE_MENU.maxEffects} effects. Remove one to add this.`;

function Amount({ effect, value, onAmount }: { effect: MenuEffect; value: number; onAmount: (amount: number) => void }) {
  return <span className="forge-amount" role="group" aria-label={`${effect.label}: how much`}>
    <button type="button" onClick={() => onAmount(value - 1)} disabled={value <= effect.min} aria-label={`${effect.label}: less`}>−</button>
    <b>{value}</b>
    <button type="button" onClick={() => onAmount(value + 1)} disabled={value >= effect.max} aria-label={`${effect.label}: more`}>+</button>
  </span>;
}

export function EffectStep({ design, onToggle, onAmount, say }: { design: ForgeDesign; onToggle: (id: string) => void; onAmount: (id: string, amount: number) => void; say: (message: string) => void }) {
  const [blocked, setBlocked] = useState<string | null>(null);
  const { picks, onThem, onYou } = effectChoices(design.kind);
  const chosenMore = design.effects.some((chosen) => !picks.some((effect) => effect.id === chosen.id));
  const full = design.effects.length >= FORGE_MENU.maxEffects;
  const toggle = (effect: MenuEffect, chosen: boolean) => {
    if (!chosen && full) { setBlocked(effect.id); say(LIMIT_NOTE); return; }
    setBlocked(null);
    onToggle(effect.id);
  };
  const row = (effect: MenuEffect) => {
    const chosen = design.effects.find((entry) => entry.id === effect.id);
    const adds = effectCost(design.kind, effect, chosen?.amount ?? effect.min);
    const side = effectSide(effect);
    return <li key={effect.id} className={chosen ? "is-on" : ""}>
      <button type="button" className="forge-effect" aria-pressed={Boolean(chosen)} aria-disabled={!chosen && full || undefined} aria-describedby={blocked === effect.id ? "forge-limit-note" : undefined}
        data-tour="forge-effect" data-tour-value={effect.id} onClick={() => toggle(effect, Boolean(chosen))}>
        <span className="forge-effect-name"><b>{effect.label}</b><small className="forge-on" data-side={side}>On {side}</small></span>
        <span className="forge-effect-help">{effectHelp(effect)}</span>
        <span className="forge-effect-price" aria-label={`adds ${adds} to the price`}>{priceStep(adds)} to price</span>
      </button>
      {chosen && effect.max > effect.min && <Amount effect={effect} value={chosen.amount} onAmount={(amount) => onAmount(effect.id, amount)} />}
      {blocked === effect.id && <p id="forge-limit-note" className="forge-limit-note">{LIMIT_NOTE}</p>}
    </li>;
  };
  const more = onThem.length + onYou.length;
  return <div className="forge-step-body">
    <p className="forge-count">{design.effects.length} of {FORGE_MENU.maxEffects} chosen</p>
    <h3 className="forge-group-title">Good first picks</h3>
    <ul className="forge-effects">{picks.map(row)}</ul>
    {more > 0 && <details className="forge-more-effects" open={chosenMore || undefined}>
      <summary>More effects ({more})</summary>
      {onThem.length > 0 && <><h3 className="forge-group-title">On your opponent</h3><ul className="forge-effects">{onThem.map(row)}</ul></>}
      {onYou.length > 0 && <><h3 className="forge-group-title">On you</h3><ul className="forge-effects">{onYou.map(row)}</ul></>}
    </details>}
  </div>;
}

// ---------- 4 Look ----------

const NAME_LIMIT = 40;

export function LookStep({ design, nameRef, onName, onNewName, onPose, artDesk, onNext }: {
  design: ForgeDesign; nameRef: Ref<HTMLInputElement>; onName: (name: string) => void; onNewName: () => void;
  onPose: (scene: Scene) => void; artDesk: ReactNode; onNext: () => void;
}) {
  // The field shows what is being typed, spaces and an empty field included; the card gets the cleaned name.
  const [typing, setTyping] = useState<string | null>(null);
  const shown = typing ?? design.name;
  const cast = design.scene.layers.map((layer, index) => ({ layer, index })).filter(({ layer }) => layer.kind === "cast");
  const setPose = (index: number, pose: string | null) => onPose({ ...design.scene, layers: design.scene.layers.map((layer, at) => at === index ? { ...layer, pose } : layer) });
  return <div className="forge-step-body">
    <div className="forge-name">
      <label htmlFor="forge-name-field" className="forge-group-title">Name</label>
      <div className="forge-name-row">
        <input id="forge-name-field" ref={nameRef} data-tour="forge-name" value={shown} maxLength={NAME_LIMIT} placeholder="Untitled" autoComplete="off" aria-describedby="forge-name-count"
          onChange={(event) => { setTyping(event.target.value); onName(event.target.value); }} onBlur={() => setTyping(null)}
          onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); onNext(); } }} />
        <button type="button" className="button ghost" onClick={() => { setTyping(null); onNewName(); }}><span aria-hidden="true" className="forge-dice" />New idea</button>
      </div>
      <small id="forge-name-count">{shown.length} of {NAME_LIMIT} letters</small>
    </div>
    <div className="forge-picture">
      <h3 className="forge-group-title">Picture</h3>
      {design.picture ? <p className="forge-hint">Your own picture is on this card. The art desk below can remove it.</p>
        : cast.length ? <ul className="forge-cast">{cast.map(({ layer, index }, order) => {
          const member = CAST_MEMBERS.find((entry) => entry.id === layer.id);
          if (!member) return null;
          const pose = member.poses.find((entry) => entry.id === layer.pose);
          return <li key={index}>
            {pose && <img src={pose.thumb} alt="" width={64} height={48} />}
            <span><b>{member.name}</b><small>{poseRetired(layer) ? "Ready stance" : pose?.name ?? poseLabel(layer.pose, member.id)}</small></span>
            <ForgePosePicker member={member} pose={layer.pose} retired={poseRetired(layer)} onPick={(next) => setPose(index, next)} label="Change pose" tour={order === 0 ? "forge-pose" : undefined} />
          </li>;
        })}</ul>
        : <p className="forge-hint">No one is on the card yet. Add a character in the art desk below.</p>}
    </div>
    <details className="forge-art-more">
      <summary>Art desk: stage, backdrop, props, flavor, foil, your own picture</summary>
      {artDesk}
    </details>
  </div>;
}

// ---------- 5 Finish ----------

type FinishProps = {
  design: ForgeDesign;
  plan: FinishPlan;
  dest: Destination;
  onDest: (dest: Destination) => void;
  /** The cards in the Forge Five now (to swap one out). */
  five: BinderEntry[];
  openSlots: number;
  onSwapOut: (uid: string) => void;
  /** Why the Market cannot take it (not ready, or a design that needs reforging for the Second Printing), or null. */
  blockedBy: string | null;
  /** What changed against the saved card, when editing one. */
  changes: string[] | null;
  note: string | null;
  onSaveCopy: (() => void) | null;
  draftTrial: { start: () => void; blocked: string | null };
};

export function FinishStep({ design, plan, dest, onDest, five, openSlots, onSwapOut, blockedBy, changes, note, onSaveCopy, draftTrial }: FinishProps) {
  const slotWords = openSlots === 1 ? "your one Forge Five slot" : `one of your ${openSlots} Forge Five slots`;
  const marketLine = plan.kind === "swap" ? "It shows up in the Market of your own matches, starting with your next Quick Duel. Your slots are full, so pick one to swap. The computer can buy it too."
    : `It shows up in the Market of your own matches, starting with your next Quick Duel. Uses ${slotWords}. The computer can buy it too.`;
  return <div className="forge-step-body">
    <ul className="forge-checklist">{finishChecklist(design).map((line) => <li key={line}>{line}</li>)}</ul>
    <div className="forge-draft-trial">
      <button type="button" className="button ghost" onClick={draftTrial.start} disabled={Boolean(draftTrial.blocked)}>Try draft for two turns</button>
      <p className="forge-hint">{draftTrial.blocked ?? "Play two turns with this card in your hand. The tryout leaves your binder and Market as they are."}</p>
    </div>
    {note && <p className="forge-heads-up">{note}</p>}
    {changes && <div className="forge-changes"><h3 className="forge-group-title">What changed</h3>{changes.length ? <ul>{changes.map((line) => <li key={line}>{line}</li>)}</ul> : <p className="forge-hint">Nothing yet: this is the card as saved.</p>}</div>}
    {plan.kind === "stays" ? <p className="forge-in-market"><span aria-hidden="true">★ </span>It stays in your Market: Forge Five slot {plan.slot}.</p>
      : <RadioSegment<Destination> label="Where it goes" options={["market", "binder"]} value={dest} onChange={onDest} className="forge-dests" tour="forge-dest"
        render={(option) => option === "market"
          ? <><span className="forge-dest-title"><span aria-hidden="true">★ </span>Save and add to my Market</span><span className="forge-tag">Recommended</span><span className="forge-dest-line">{blockedBy ?? marketLine}</span></>
          : <><span className="forge-dest-title">Just save it to My cards</span><span className="forge-dest-line">Keep it for later. It won't be in any match until you add it to your Market.</span></>} />}
    {plan.kind === "swap" && <fieldset className="forge-swap" data-tour="forge-swap">
      <legend className="forge-group-title">Your Market is full. Swap out:</legend>
      {five.map((entry) => <label key={entry.uid} className="forge-swap-option">
        <input type="radio" name="forge-swap" checked={plan.out === entry.uid} onChange={() => onSwapOut(entry.uid)} />
        <span aria-hidden="true" className="forge-swap-star">★</span>
        <span><b>{entry.design.name}</b><small>Stays in My cards. Star it again any time.</small></span>
      </label>)}
    </fieldset>}
    <p className="forge-hint">What is the <ForgeTerm word="Forge Five" />?</p>
    {onSaveCopy && <button type="button" className="button ghost forge-copy" onClick={onSaveCopy}>Save as a copy instead</button>}
  </div>;
}
