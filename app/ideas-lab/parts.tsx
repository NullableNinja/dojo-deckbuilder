// Small shared pieces for the Ideas Lab prototypes (dev only): a mini card, an HP bar and a versus strip.
import type { ReactNode } from "react";
import { CardFace, type FaceCard } from "../card-face";
import { CARD_BY_ID, type LabCard } from "./engine-bouts.ts";

export function MiniCard({ card, children, full = false }: { card: LabCard | string; children?: ReactNode; full?: boolean }) {
  const entry = typeof card === "string" ? CARD_BY_ID.get(card) : card;
  if (!entry) return null;
  const power = entry.rail?.find((part) => part.role === "power" || part.role === "block" || part.role === "guard");
  return <span className={`il-mini${full ? " il-mini--full" : ""}`} data-rarity={entry.rarity}>
    <span className="il-mini-type">{entry.designType}{entry.zone ? ` · ${entry.zone}` : ""}{entry.rarity ? ` · ${entry.rarity}` : ""}</span>
    <b>{entry.name}</b>
    <span>{entry.fpCost != null ? `${entry.fpCost} Focus` : ""}{power ? ` · ${power.label} ${power.value}` : ""}</span>
    {entry.rulesText && <span className="il-mini-rules">{entry.rulesText}</span>}
    {children}
  </span>;
}

export function HpBar({ hp, max, label }: { hp: number; max: number; label: string }) {
  const share = Math.max(0, Math.min(1, hp / Math.max(1, max)));
  return <span role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={hp} aria-valuetext={`${hp} of ${max} HP`}>
    <span className={`il-meter ${share <= .3 ? "il-meter--ember" : "il-meter--blue"}`} style={{ display: "block" }}><span style={{ width: `${share * 100}%` }} /></span>
    <span className="il-small">{hp} / {max} HP</span>
  </span>;
}

export function Versus({ left, right }: { left: { name: string; hp: number; maxHp: number }; right: { name: string; hp: number; maxHp: number } }) {
  return <div className="il-versus">
    <div className="il-fighter"><b>{left.name.split(",")[0]}</b><HpBar hp={left.hp} max={left.maxHp} label={`${left.name} HP`} /></div>
    <span className="il-vs" aria-hidden="true">vs</span>
    <div className="il-fighter"><b>{right.name.split(",")[0]}</b><HpBar hp={right.hp} max={right.maxHp} label={`${right.name} HP`} /></div>
  </div>;
}

/** The real Paper-Fu card face (the one the Collection and the Market show), for prototypes that are about the card. */
export function RealFace({ catalogId, width = 132 }: { catalogId: string; width?: number }) {
  const entry = CARD_BY_ID.get(catalogId);
  if (!entry) return null;
  return <span style={{ display: "block", width }}><CardFace card={entry as unknown as FaceCard} size="sm" /></span>;
}
