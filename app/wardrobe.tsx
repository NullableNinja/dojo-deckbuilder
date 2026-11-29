// The Wardrobe and the Diploma wall on the Collection page: equip the card backs, mat frames and titles your
// Clearance Level has paid for, and see the nine Diplomas framed as you reach them.
import { COSMETICS, DIPLOMAS, equip, useEquipped, worn, type Slot } from "./cosmetics";
import { readUserPreferences } from "./user-preferences";
import { playFoley } from "./paper-foley";

const SLOT_TITLE: Record<Slot, string> = { cardBack: "Card backs", matFrame: "Mat frames", title: "Titles" };

export function Wardrobe({ level }: { level: number }) {
  const choice = useEquipped();
  const now = worn(choice, level);
  return <section className="collection-block wardrobe" aria-labelledby="wardrobe-title">
    <header><span className="eyebrow">Earned on the level track</span><h2 id="wardrobe-title">The Wardrobe</h2><p>Card backs show when you open packs; frames go around the mat; your title rides on the mat's HUD. Locked items say which level pays them.</p></header>
    {(Object.keys(COSMETICS) as Slot[]).map((slot) => <div key={slot} className="wardrobe-row">
      <h3>{SLOT_TITLE[slot]}</h3>
      <ul role="radiogroup" aria-label={SLOT_TITLE[slot]}>{COSMETICS[slot].map((item) => {
        const locked = item.level > level;
        const on = now[slot] === item.id;
        return <li key={item.id}><button type="button" role="radio" aria-checked={on} disabled={locked} className={`wardrobe-item${on ? " is-on" : ""}${locked ? " is-locked" : ""}`} onClick={() => { if (equip(slot, item.id, level)) playFoley("stamp", 0.7); }}>
          {slot === "cardBack" && <span className={`cosmetic-back cosmetic-back--${item.id.split(":")[1]}`} aria-hidden="true"><b>Paper-Fu</b><small>Department issue</small></span>}
          {slot === "matFrame" && <span className={`wardrobe-frame wardrobe-frame--${item.id.split(":")[1]}`} aria-hidden="true"><i /></span>}
          {slot === "title" && <span className="wardrobe-title" aria-hidden="true">{item.name}</span>}
          <b>{item.name}</b>
          <small>{locked ? `Level ${item.level}` : on ? "Equipped" : item.blurb ?? "Ready"}</small>
        </button></li>;
      })}</ul>
    </div>)}
  </section>;
}

export function DiplomaWall({ level }: { level: number }) {
  const name = readUserPreferences().displayName;
  return <section className="collection-block diplomas" aria-labelledby="diplomas-title">
    <header><span className="eyebrow">Hung in your office</span><h2 id="diplomas-title">The Diploma wall</h2><p>A framed Diploma for each colour you reach on the level track. They are career honours, not match Belts.</p></header>
    <ul className="diploma-wall">{DIPLOMAS.map((diploma) => {
      const earned = level >= diploma.level;
      return <li key={diploma.belt} className={earned ? "is-earned" : "is-locked"} style={{ "--diploma": diploma.color } as React.CSSProperties}>
        <span className="diploma-frame"><span className="diploma-paper">
          <small>Department of Competitive Safety</small>
          <b>{diploma.belt} Diploma</b>
          <span className="diploma-ribbon" aria-hidden="true" />
          <em>{earned ? `awarded to ${name}` : `Clearance Level ${diploma.level}`}</em>
        </span></span>
      </li>;
    })}</ul>
  </section>;
}
