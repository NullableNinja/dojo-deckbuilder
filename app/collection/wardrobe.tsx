// The Wardrobe and the Diploma wall on the Collection page: equip the card backs, mat frames, board tokens and titles
// your Clearance Level has paid for, and see the nine Diplomas framed as you reach them. Settings → You shows the
// board token row beside the avatar picker.
import { useRef, useState, type KeyboardEvent } from "react";
import { FileSheet, OpenTheFile } from "../ui/file-sheet";
import { COSMETICS, DIPLOMAS, SLOT_TITLE, equip, isUnlocked, listedFor, requirementLabel, useEquipped, worn, type Cosmetic, type Slot } from "./cosmetics";
import { BoardTokenArt } from "../story/board-token";
import { readUserPreferences } from "../platform/user-preferences";
import { playFoley } from "../ui/paper-foley";
import { useEntitlements } from "../career/use-entitlements";
import { useLandFocus } from "../ui/focus-landing";

/** A small picture of a cosmetic: the card back itself, a mat in its frame, the board token, or the title plate. */
export function CosmeticSwatch({ slot, item }: { slot: Slot; item: Cosmetic }) {
  const key = item.id.split(":")[1];
  if (slot === "cardBack") return <span className={`cosmetic-back cosmetic-back--${key}`} aria-hidden="true"><b>Paper-Fu</b><small>Department issue</small></span>;
  if (slot === "matFrame") return <span className={`wardrobe-frame wardrobe-frame--${key}`} aria-hidden="true"><i /></span>;
  if (slot === "boardToken") return <span className="wardrobe-token" aria-hidden="true"><BoardTokenArt id={item.id} /></span>;
  return <span className={`wardrobe-title${item.entitlement ? ` wardrobe-title--${key}` : ""}`} aria-hidden="true">{item.name}</span>;
}

const ARROW_STEP: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
const SLOT_SCREENS: Record<Slot, string> = { cardBack: "Pack opening", matFrame: "Match mat", boardToken: "Story and Ladder maps", title: "Fighter nameplate" };

/**
 * One slot's items as a radio group: equip what is earned; locked items say what pays them. One Tab stop (the item
 * worn); arrow keys, Home and End move along the earned items and equip as they go, as radio buttons do.
 */
export function WardrobeRow({ slot, level, withPreview = false }: { slot: Slot; level: number; withPreview?: boolean }) {
  useEntitlements(); // an entitlement item (the Founder's) appears as the sign-in session arrives
  const now = worn(useEquipped(), level);
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const [preview, setPreview] = useState<Cosmetic | null>(null);
  const order = (item: Cosmetic) => item.id === now[slot] ? 0 : isUnlocked(item, level) ? 1 : 2;
  const options = COSMETICS[slot].filter((item) => listedFor(item, level));
  if (withPreview) options.sort((left, right) => order(left) - order(right));
  const earned = options.filter((item) => isUnlocked(item, level));
  const wear = (item: Cosmetic) => { if (equip(slot, item.id, level)) playFoley("stamp", 0.7); };
  const move = (event: KeyboardEvent) => {
    const at = earned.findIndex((item) => item.id === now[slot]);
    const to = event.key === "Home" ? 0 : event.key === "End" ? earned.length - 1 : event.key in ARROW_STEP ? at + ARROW_STEP[event.key] : null;
    if (to === null || !earned.length) return;
    event.preventDefault();
    const item = earned[(to + earned.length) % earned.length];
    wear(item);
    buttons.current.get(item.id)?.focus();
  };
  return <div className="wardrobe-row" data-slot={slot}>
    <h3 id={withPreview ? `wardrobe-${slot}` : undefined} tabIndex={withPreview ? -1 : undefined}>{SLOT_TITLE[slot]}</h3>
    <ul role="radiogroup" aria-label={SLOT_TITLE[slot]} onKeyDown={move} data-pager-ignore="">{options.map((item) => {
      const locked = !isUnlocked(item, level);
      const on = now[slot] === item.id;
      return <li key={item.id} role="none"><button type="button" role="radio" aria-checked={on} tabIndex={on ? 0 : -1} disabled={locked}
        ref={(node) => { if (node) buttons.current.set(item.id, node); else buttons.current.delete(item.id); }}
        aria-haspopup={withPreview ? "dialog" : undefined} className={`wardrobe-item${on ? " is-on" : ""}${locked ? " is-locked" : ""}`} onClick={() => withPreview ? setPreview(item) : wear(item)}>
        <CosmeticSwatch slot={slot} item={item} />
        <b>{item.name}</b>
        <small>{locked ? requirementLabel(item) : on ? "Equipped" : item.blurb ?? "Ready"}</small>
      </button></li>;
    })}</ul>
    {withPreview && <FileSheet open={Boolean(preview)} onClose={() => setPreview(null)} title={preview?.name} eyebrow={SLOT_SCREENS[slot]}
      foot={preview && preview.id !== now[slot] && <button type="button" className="button primary" onClick={() => { wear(preview); setPreview(null); }}>Equip</button>}>
      {preview && <CosmeticContext slot={slot} item={preview} />}
    </FileSheet>}
  </div>;
}

function CosmeticContext({ slot, item }: { slot: Slot; item: Cosmetic }) {
  return <figure className={`wardrobe-context wardrobe-context--${slot}`}>
    <div className="wardrobe-context-stage"><CosmeticSwatch slot={slot} item={item} /></div>
    <figcaption>{item.blurb ?? SLOT_SCREENS[slot]}</figcaption>
  </figure>;
}

export function Wardrobe({ level }: { level: number }) {
  const heading = useRef<HTMLHeadingElement>(null);
  const equipped = worn(useEquipped(), level);
  useLandFocus(heading); // a link here (Kata Problems' "Open the Wardrobe") removes its button, so focus lands on this heading
  return <section className="collection-block wardrobe" aria-labelledby="wardrobe-title">
    <header><span className="eyebrow">Earned on the level track, Kata Problems, the Job Board and The Fundamentals</span><h2 id="wardrobe-title" ref={heading} tabIndex={-1}>The Wardrobe</h2><p>Card backs show when you open packs; frames go around the mat; your board token hops along Story Mode's board and the Corporate Ladder; your title rides on the mat's HUD. Locked items say what pays them: a Clearance Level, Kata Problems solved, Job Board contracts or exams passed.</p></header>
    <nav className="wardrobe-equipped" aria-label="What you have equipped">
      {(Object.keys(COSMETICS) as Slot[]).map((slot) => {
        const item = COSMETICS[slot].find((option) => option.id === equipped[slot]);
        return item && <button key={slot} type="button" onClick={() => document.getElementById(`wardrobe-${slot}`)?.focus()}>
          <CosmeticSwatch slot={slot} item={item} /><span><small>{SLOT_TITLE[slot]}</small><strong>{item.name}</strong></span>
        </button>;
      })}
    </nav>
    {(Object.keys(COSMETICS) as Slot[]).map((slot) => <WardrobeRow key={slot} slot={slot} level={level} withPreview />)}
  </section>;
}

/**
 * The Diploma wall. `inSheet` (the Collection's Wardrobe tab) puts the wall behind one "Open the file" row that says how
 * many are framed, so the tab stays short; the wall itself opens in a sheet.
 */
export function DiplomaWall({ level, inSheet = false }: { level: number; inSheet?: boolean }) {
  const [open, setOpen] = useState(false);
  if (inSheet) {
    const framed = DIPLOMAS.filter((diploma) => level >= diploma.level).length;
    const next = DIPLOMAS.find((diploma) => level < diploma.level);
    return <>
      <OpenTheFile note={next ? `Next: ${next.belt} at Clearance Level ${next.level}` : "Every Diploma is framed"} onOpen={() => setOpen(true)}>The Diploma wall · {framed} of {DIPLOMAS.length} framed</OpenTheFile>
      <FileSheet open={open} onClose={() => setOpen(false)} eyebrow="Hung in your office" title="The Diploma wall" className="diplomas-sheet"><DiplomaList level={level} /></FileSheet>
    </>;
  }
  return <section className="collection-block diplomas" aria-labelledby="diplomas-title">
    <header><span className="eyebrow">Hung in your office</span><h2 id="diplomas-title">The Diploma wall</h2><p>A framed Diploma for each colour you reach on the level track. They are career honours, not match Belts.</p></header>
    <DiplomaList level={level} />
  </section>;
}

function DiplomaList({ level }: { level: number }) {
  const name = readUserPreferences().displayName;
  return <ul className="diploma-wall">{DIPLOMAS.map((diploma) => {
      const earned = level >= diploma.level;
      return <li key={diploma.belt} className={earned ? "is-earned" : "is-locked"} style={{ "--diploma": diploma.color } as React.CSSProperties}>
        <span className="diploma-frame"><span className="diploma-paper">
          <small>Department of Competitive Safety</small>
          <b>{diploma.belt} Diploma</b>
          <span className="diploma-ribbon" aria-hidden="true" />
          <em>{earned ? `awarded to ${name}` : `Clearance Level ${diploma.level}`}</em>
        </span></span>
      </li>;
    })}</ul>;
}
