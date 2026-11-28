// A fighter's loadout, made transparent: every attached Equipment card and where each number comes from.
// Opened from the fighter panel's Loadout button, so Equipment never piles up over the stats. Presentation only.
import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { artistUrl } from "./card-art";
import cardPlaceholderUrl from "./assets/art/card-placeholder-v2.webp";
import type { EngineCard } from "./clash-engine.ts";
import type { EngineGame, EngineSeat } from "./engine-session.ts";
import { loadoutLedger, type LedgerLine } from "./mat-view.ts";
import "./loadout-panel.css";

const signed = (value: number) => (value > 0 ? `+${value}` : `${value}`);

function Ledger({ title, line, hint }: { title: string; line: LedgerLine; hint?: string }) {
  return <section className="loadout-ledger" aria-label={`${title}: ${line.total}`}>
    <header><b>{title}</b><span>{line.total}</span></header>
    <ol>{line.parts.map((part, index) => <li key={`${part.label}-${index}`} className={part.value < 0 ? "is-minus" : part.value > 0 && index > 0 ? "is-plus" : ""}><span>{part.label}{part.detail && <small> · {part.detail}</small>}</span><b>{index === 0 ? part.value : signed(part.value)}</b></li>)}</ol>
    {hint && <small className="loadout-ledger__hint">{hint}</small>}
  </section>;
}

export function LoadoutPanel({ game, seat, title, onInspect, onClose }: { game: EngineGame; seat: EngineSeat; title: string; onInspect: (card: EngineCard) => void; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const sheetRef = useRef<HTMLElement>(null);
  const ledger = loadoutLedger(game, seat, { equipmentEffects: true });
  const fighter = seat.character as EngineCard;
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") { event.preventDefault(); onClose(); return; }
      if (event.key !== "Tab" || !sheetRef.current) return;
      const focusable = [...sheetRef.current.querySelectorAll<HTMLElement>("button")];
      const first = focusable[0]; const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); opener?.focus?.(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return createPortal(<div className="loadout" role="presentation" onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section ref={sheetRef} className="loadout__sheet" role="dialog" aria-modal="true" aria-labelledby="loadout-title">
      <header className="loadout__head">
        <div><span className="loadout__eyebrow">{title} · loadout and stats</span><h2 id="loadout-title">{fighter.name}</h2></div>
        <button type="button" ref={closeRef} className="loadout__close" onClick={onClose} aria-label="Close the loadout">×</button>
      </header>
      <div className="loadout__stats">
        <Ledger title="Attack (ATK)" line={ledger.atk} hint="Added to the Attack card's own Power on each Attack." />
        <Ledger title="Speed (SPD)" line={ledger.speed} hint="Higher Speed acts first and can spend Tempo." />
        <section className="loadout-ledger loadout-ledger--def" aria-label="Defense by zone">
          <header><b>Defense (DEF) by zone</b></header>
          <div className="loadout-def">{(["High", "Mid", "Low"] as const).map((zone) => <div key={zone}><span>{zone}</span><b>{ledger.def[zone].total}</b><small>{ledger.def[zone].parts.filter((part, index) => index > 0 && part.value).map((part) => `${part.label} ${signed(part.value)}`).join(" · ") || "Base"}</small></div>)}</div>
          <small className="loadout-ledger__hint">Fighter {ledger.def.High.parts[0]?.value ?? 0} base. Armor only counts in the zones it covers; Defense cards add their Guard on top.</small>
        </section>
      </div>
      <section className="loadout__gear" aria-label="Attached Equipment">
        <h3>Equipment <small>{seat.equipment.length ? `${seat.equipment.length} attached` : "none attached"}</small></h3>
        {seat.equipment.length ? <ul>{seat.equipment.map((card) => {
          const exhausted = seat.exhaustedEquipment.includes(card.instanceId ?? "");
          const bonus = card.subtype === "Weapon" ? `Attack Bonus +${card.stats?.["Attack Bonus"] ?? 0}` : card.stats?.Guard ? `Guard ${card.stats.Guard}` : "";
          const slot = card.stats?.Hands ? `${card.stats.Hands} Hand${card.stats.Hands === "1" ? "" : "s"}` : card.stats?.Slot ?? "";
          return <li key={card.instanceId}><button type="button" onClick={() => onInspect(card)} aria-label={`Inspect ${card.name}`}>
            <span className="loadout__art"><img src={artistUrl(card) ?? cardPlaceholderUrl} alt="" loading="lazy" /></span>
            <span className="loadout__card"><span className="loadout__kind">{card.subtype}{slot ? ` · ${slot}` : ""}{card.zone && card.zone !== "—" ? ` · ${card.zone}` : ""}</span><b>{card.name}</b>{bonus && <em>{bonus}</em>}<small>{card.rulesText}</small></span>
            <span className={`loadout__state ${exhausted ? "is-exhausted" : "is-ready"}`}>{exhausted ? "Exhausted" : "Ready"}</span>
          </button></li>;
        })}</ul> : <p className="loadout__empty">Nothing equipped. Weapons, Armor and Gear you equip appear here with what they add.</p>}
      </section>
      <section className="loadout__effects" aria-label="Active effects">
        <h3>Active effects</h3>
        {ledger.effects.length ? <ul>{ledger.effects.map((effect) => <li key={effect}>{effect}</li>)}</ul> : <p className="loadout__empty">No active effects.</p>}
      </section>
    </section>
  </div>, document.body);
}
