// Personal settings: how digital cards look, in two choices (docs/card-faces-plan.md, section 4). The card FACE is a
// whole reading system for every card (opened by Clearance Level); the default PRINT is a paper treatment each card
// opens with its stamps. Every option shows the same card live: the face at hand size and at full size.
import { CardFace } from "./card-face";
import { CARD_FACES, CARD_PRINTS, SAMPLE_CARD, faceIdOf, faceRequirement, faceUnlocked, saveCardFace, saveDefaultPrint, useDefaultPrint, useFaceChoice, type CardPrint } from "./card-style";
import { economy } from "../career/career";
import { cosmeticBlurb } from "../collection/cosmetic-blurbs";
import type { ToastInput } from "../ui/paper-toast-context";
import "./card-style-settings.css";

const printName = (unlocks: string) => unlocks === "foil" ? "its foil" : CARD_PRINTS.find((print) => print.id === unlocks)?.name;

function FacePicker({ onToast }: { onToast: (toast: ToastInput) => void }) {
  const { chosen, worn, access } = useFaceChoice();
  return <div className="card-style-grid is-faces" role="radiogroup" aria-labelledby="card-face-title">
    {CARD_FACES.map((option) => {
      const face = faceIdOf(option);
      const open = faceUnlocked(face, access);
      const on = worn === face;
      return <button type="button" role="radio" aria-checked={on} key={option.id} disabled={!open} className={`card-style-option${on ? " is-on" : ""}${open ? "" : " is-locked"}`}
        onClick={() => { if (!on && saveCardFace(face)) onToast({ kind: "stamp", eyebrow: "Card face", title: `${option.name} filed`, message: "Every card is redrawn in this face.", duration: 2600 }); }}>
        <span className="card-style-previews" aria-hidden="true">
          <span className="card-style-hand"><CardFace card={SAMPLE_CARD} face={face} /></span>
          <span className="card-style-full"><CardFace card={SAMPLE_CARD} face={face} price /></span>
        </span>
        <span className="card-style-copy">
          <b>{option.name}{on && <em>Current</em>}{!open && <em className="is-lock">{faceRequirement(face)}</em>}</b>
          <small>{cosmeticBlurb(option.id)}</small>
          {chosen === face && !on && <small>Chosen on another save; it opens again at {faceRequirement(face)}.</small>}
        </span>
      </button>;
    })}
  </div>;
}

function PrintPicker({ onToast }: { onToast: (toast: ToastInput) => void }) {
  const current = useDefaultPrint();
  const { worn } = useFaceChoice();
  const choose = (print: CardPrint, name: string) => { if (current !== print) { saveDefaultPrint(print); onToast({ kind: "stamp", eyebrow: "Card print", title: `${name} filed`, message: "Cards that have opened this print are reprinted in it.", duration: 2600 }); } };
  return <div className="card-style-grid" role="radiogroup" aria-labelledby="card-print-title">
    {CARD_PRINTS.map((print) => <button type="button" role="radio" aria-checked={current === print.id} key={print.id} className={`card-style-option${current === print.id ? " is-on" : ""}`} onClick={() => choose(print.id, print.name)}>
      <span className="card-style-full" aria-hidden="true"><CardFace card={SAMPLE_CARD} face={worn} print={print.id} /></span>
      <span className="card-style-copy"><b>{print.name}{current === print.id && <em>Current</em>}</b><small>{print.blurb}</small></span>
    </button>)}
  </div>;
}

export function CardStyleSettings({ onToast }: { onToast: (toast: ToastInput) => void }) {
  return <section className="settings-section paper-stack" aria-labelledby="card-style-title">
    <div className="settings-section-heading"><div><span className="eyebrow">Cards / Style</span><h2 id="card-style-title">Choose your card style</h2><p>The rules on a card never change, only its look.</p></div></div>
    <h3 className="card-style-heading" id="card-face-title">Card face</h3>
    <p className="card-style-note">How every card is drawn, in your hand and on the table. Standard Issue reads a card from its corner; Clearance Levels open the others.</p>
    <FacePicker onToast={onToast} />
    <h3 className="card-style-heading" id="card-print-title">Default print</h3>
    <p className="card-style-note">The paper a full-size card is printed on. Each card opens its prints by being played in career matches: {economy.stampLadder.filter((rung) => rung.unlocks !== "proof").map((rung, index, list) => <span key={rung.id}><b>{rung.name}</b> ({rung.plays} plays{rung.wins ? `, ${rung.wins} in wins` : ""}) opens {printName(rung.unlocks)}{index < list.length - 1 ? ", " : ". "}</span>)}You can also pick a print card by card in the Card Library.</p>
    <PrintPicker onToast={onToast} />
  </section>;
}
