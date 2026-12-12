// One roster strip (docs/design/pages/pages-plan.md, M11): a fighter list that never grows taller with progress. On a
// phone it is one sideways row of tiles that scrolls (and swipes) on its own, marked so a swipe on it never turns the
// folder or pager around it; ← and → move between its tiles, Home and End jump to the ends. Wide screens may let it
// wrap into a grid (`wrapWide`). The tiles are the page's own buttons: the strip only lays them out.
import type { KeyboardEvent, ReactNode } from "react";
import { stripStep } from "./roster-strip-step";
import "./roster-strip.css";

type Props<T> = {
  /** The strip's accessible name ("All 41 files"). */
  label: string;
  items: T[];
  itemKey: (item: T) => string;
  renderItem: (item: T, index: number) => ReactNode;
  /** Wide screens (over 860 px) wrap the tiles into a grid instead of one sideways row. */
  wrapWide?: boolean;
  className?: string;
};

export function RosterStrip<T>({ label, items, itemKey, renderItem, wrapWide = false, className = "" }: Props<T>) {
  const onKeyDown = (event: KeyboardEvent<HTMLOListElement>) => {
    const tiles = [...event.currentTarget.querySelectorAll<HTMLElement>(":scope > li > :is(button, a)")];
    const at = tiles.findIndex((tile) => tile === document.activeElement || tile.contains(document.activeElement));
    if (at < 0) return;
    const next = stripStep(event.key, at, tiles.length);
    if (next < 0) return;
    event.preventDefault();
    tiles[next].focus();
    tiles[next].scrollIntoView({ block: "nearest", inline: "nearest" });
  };
  return <ol className={`roster-strip${wrapWide ? " is-wrap-wide" : ""}${className ? ` ${className}` : ""}`} aria-label={label} data-pager-ignore="" onKeyDown={onKeyDown}>
    {items.map((item, index) => <li key={itemKey(item)}>{renderItem(item, index)}</li>)}
  </ol>;
}
