// A fighter's loadout, made transparent: every attached Equipment card, the Combos they know and where each number
// comes from. Opened from the fighter panel's Loadout button, so Equipment never piles up over the stats. Presentation only.
import { useEffect, useRef, type RefObject } from "react";
import { artistUrl } from "../cards/card-art";
import cardPlaceholderUrl from "../assets/art/card-placeholder-v2.webp";
import type { EngineCard } from "../mat/clash-engine.ts";
import type { EngineGame, EngineSeat } from "../mat/engine-session.ts";
import { comboChip, comboLimit, comboWindowText, knownCombos, loadoutLedger, statusLabels, type LedgerLine } from "../mat/mat-view.ts";
import { trackLoadout } from "../forge/workshop-table.ts";
import { MomentumMeter } from "../mat/mat-parts";
import "./loadout-panel.css";
import arenaEffects from "../../content/experimental/status-effects.json";
import { useShellHold } from "../shell/shell-busy-hooks";
import { useBackCloses } from "../shell/use-back-closes";
import { LAYER, TopLayer } from "../shell/top-layer";

const signed = (value: number) => (value > 0 ? `+${value}` : `${value}`);

function Ledger({ title, line, hint }: { title: string; line: LedgerLine; hint?: string }) {
  return <section className="loadout-ledger" aria-label={`${title}: ${line.total}`}>
    <header><b>{title}</b><span>{line.total}</span></header>
    <ol>{line.parts.map((part, index) => <li key={`${part.label}-${index}`} className={part.value < 0 ? "is-minus" : part.value > 0 && index > 0 ? "is-plus" : ""}><span>{part.label}{part.detail && <small> · {part.detail}</small>}</span><b>{index === 0 ? part.value : signed(part.value)}</b></li>)}</ol>
    {hint && <small className="loadout-ledger__hint">{hint}</small>}
  </section>;
}

/**
 * The Combos a fighter knows, with when each may be used and what it costs. Combos are learned in the Belt draft and by
 * Breakthrough and used from the action dock, so this is where they are looked up (the loadout, and the mat's chip).
 */
function KnownCombos({ game, seat, onInspect, heading = true }: { game: EngineGame; seat: EngineSeat; onInspect: (card: EngineCard) => void; heading?: boolean }) {
  const combos = knownCombos(game, seat);
  if (!game.comboRules) return null;
  const momentum = (card: EngineCard) => card.stats?.Momentum;
  return <section className="loadout__shelf loadout__combos" aria-label="Combos known">
    {heading && <h3>Combos <small>{combos.length} of {comboLimit(game)} known</small></h3>}
    <MomentumMeter game={game} seat={seat} />
    {combos.length ? <ul>{combos.map((card) => <li key={card.instanceId}><button type="button" onClick={() => onInspect(card)} aria-label={`Inspect ${card.name}: ${comboWindowText(card)}${momentum(card) ? `, ${momentum(card)} Momentum` : ""}`}>
      <span className="loadout__art"><img src={artistUrl(card) ?? cardPlaceholderUrl} alt="" loading="lazy" /></span>
      <span className="loadout__card"><span className="loadout__kind">{comboWindowText(card)}{momentum(card) ? ` · ${momentum(card)} Momentum` : ""}</span><b>{card.name}</b><small>{card.rulesText}</small></span>
    </button></li>)}</ul> : <p className="loadout__empty">No Combos yet. Each Belt promotion offers a draft, and a Breakthrough can teach one mid-match.</p>}
  </section>;
}

/** A modal sheet's keyboard contract: focus the close button, trap Tab inside, Escape closes, focus returns to the opener. */
function useSheetFocus(sheetRef: RefObject<HTMLElement | null>, closeRef: RefObject<HTMLButtonElement | null>, onClose: () => void) {
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      // The top sheet takes its own Escape: a desk or dialog underneath stays open.
      if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); onClose(); return; }
      if (event.key !== "Tab" || !sheetRef.current) return;
      const focusable = [...sheetRef.current.querySelectorAll<HTMLElement>("button")];
      const first = focusable[0]; const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    window.addEventListener("keydown", onKey, true);
    return () => { window.removeEventListener("keydown", onKey, true); opener?.focus?.(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
}

/** Known Combos, opened from the mat's Combos chip: each Combo's window and Momentum cost; a tap opens its card. */
export function KnownCombosSheet({ game, seat, title, onInspect, onClose }: { game: EngineGame; seat: EngineSeat; title: string; onInspect: (card: EngineCard) => void; onClose: () => void }) {
  useShellHold("modal");
  useBackCloses("mat-combos", true, onClose);
  const closeRef = useRef<HTMLButtonElement>(null);
  const sheetRef = useRef<HTMLElement>(null);
  useSheetFocus(sheetRef, closeRef, onClose);
  const chip = comboChip(game, seat);
  return <TopLayer rank={LAYER.payroll}><div className="loadout" role="presentation" onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section ref={sheetRef} className="loadout__sheet loadout__sheet--combos" role="dialog" aria-modal="true" aria-labelledby="known-combos-title">
      <header className="loadout__head">
        <div><span className="loadout__eyebrow">{title}{chip ? ` · ${chip.text}` : ""}</span><h2 id="known-combos-title">Known Combos</h2></div>
        <button type="button" ref={closeRef} className="loadout__close" onClick={onClose} aria-label="Close Known Combos">×</button>
      </header>
      <KnownCombos game={game} seat={seat} onInspect={onInspect} heading={false} />
    </section>
  </div></TopLayer>;
}

export function LoadoutPanel({ game, seat, title, onInspect, onClose }: { game: EngineGame; seat: EngineSeat; title: string; onInspect: (card: EngineCard) => void; onClose: () => void }) {
  useShellHold("modal");
  useBackCloses("mat-loadout", true, onClose);
  const closeRef = useRef<HTMLButtonElement>(null);
  const sheetRef = useRef<HTMLElement>(null);
  const ledger = loadoutLedger(game, seat, { equipmentEffects: true });
  const effects = statusLabels(seat, game, Infinity);
  const arenaRules = (seat.arena?.effects ?? []).flatMap((entry) => {
    const effect = arenaEffects.effects.find((rule) => rule.id === entry.id);
    return effect ? [effect] : [];
  });
  const fighter = seat.character as EngineCard;
  // What the player's Gold Stars bought for this fighter, as the table recorded it (app/forge/workshop-table.ts).
  const track = trackLoadout((game as { tableOptions?: Parameters<typeof trackLoadout>[0] }).tableOptions, seat.id, fighter.catalogId, seat.maxHp);
  useSheetFocus(sheetRef, closeRef, onClose);
  return <TopLayer rank={LAYER.payroll}><div className="loadout" role="presentation" onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section ref={sheetRef} className="loadout__sheet" role="dialog" aria-modal="true" aria-labelledby="loadout-title">
      <header className="loadout__head">
        <div><span className="loadout__eyebrow">{title} · loadout and stats</span><h2 id="loadout-title">{fighter.name}</h2></div>
        <button type="button" ref={closeRef} className="loadout__close" onClick={onClose} aria-label="Close the loadout">×</button>
      </header>
      <button type="button" className="button ghost loadout-fighter-card" onClick={() => onInspect(fighter)}>View fighter card</button>
      <div className="loadout__stats">
        <Ledger title="Attack (ATK)" line={ledger.atk} hint="Added to the Attack card's own Power on each Attack." />
        <Ledger title="Speed (SPD)" line={ledger.speed} hint="Read at Honor: the faster fighter goes first and holds Tempo for the round. A tie alternates the first seat." />
        {track?.hp && <Ledger title="Max HP" line={track.hp} hint="Personnel Track levels, bought with Gold Stars. They count only in your own matches against the computer." />}
        <section className="loadout-ledger loadout-ledger--def" aria-label="Defense by zone">
          <header><b>Defense (DEF) by zone</b></header>
          <div className="loadout-def">{(["High", "Mid", "Low"] as const).map((zone) => <div key={zone}><span>{zone}</span><b>{ledger.def[zone].total}</b><small>{ledger.def[zone].parts.filter((part, index) => index > 0 && part.value).map((part) => `${part.label} ${signed(part.value)}`).join(" · ") || "Base"}</small></div>)}</div>
          <small className="loadout-ledger__hint">Fighter {ledger.def.High.parts[0]?.value ?? 0} base. Armor only counts in the zones it covers; Defense cards add their Guard on top.</small>
        </section>
      </div>
      <section className="loadout__shelf" aria-label="Attached Equipment">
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
      <KnownCombos game={game} seat={seat} onInspect={onInspect} />
      <section className="loadout__effects" aria-label="Active effects">
        <h3>Active effects</h3>
        {effects.length || track ? <ul>{track?.perks.map((perk) => <li key={perk.label}>Personnel Track · {perk.label}: {perk.line}</li>)}{effects.map((effect) => <li key={effect}>{effect}</li>)}</ul> : <p className="loadout__empty">No active effects.</p>}
        {arenaRules.length > 0 && <dl className="loadout-effect-rules">{arenaRules.map((effect) => <div key={effect.id}><dt>{effect.name}</dt><dd>{effect.summary}</dd></div>)}</dl>}
      </section>
    </section>
  </div></TopLayer>;
}
