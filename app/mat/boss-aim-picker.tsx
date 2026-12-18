// The aim picker on a Boss header (revisions 2 and 3): the player's Attacks go at the core or at an intact armor part.
// A radio group: arrow keys move and choose, Home/End jump, and every option is a 44px touch target.
import { useEffect, useRef, type KeyboardEvent } from "react";

export type AimPart = { id: string; name: string; hp: number };

/** Aim your Attacks: the core or an intact part. A radio group (arrow keys move and choose; Home/End). */
export function AimPicker({ parts, aim, onAim }: { parts: AimPart[]; aim: string | null; onAim: (part: string | null) => void }) {
  const group = useRef<HTMLDivElement>(null);
  const options = [{ id: null, label: "Core" }, ...parts.map((part) => ({ id: part.id, label: `${part.name} · ${part.hp} HP` }))];
  const current = options.some((option) => option.id === aim) ? aim : null;
  useEffect(() => { if (aim !== current) onAim(current); }, [aim, current, onAim]);
  if (options.length < 2) return null;
  const move = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = options.findIndex((option) => option.id === current);
    const step = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0;
    if (!step && event.key !== "Home" && event.key !== "End") return;
    event.preventDefault();
    const next = event.key === "Home" ? 0 : event.key === "End" ? options.length - 1 : (index + step + options.length) % options.length;
    onAim(options[next].id);
    group.current?.querySelectorAll<HTMLButtonElement>("button")[next]?.focus();
  };
  return <div className="boss-v2-aim" role="radiogroup" aria-label="Aim your Attacks at" ref={group} onKeyDown={move}>
    <span aria-hidden="true">Aim</span>
    {options.map((option) => <button type="button" role="radio" key={option.id ?? "core"} aria-checked={option.id === current} tabIndex={option.id === current ? 0 : -1} onClick={() => onAim(option.id)}>{option.label}</button>)}
  </div>;
}
