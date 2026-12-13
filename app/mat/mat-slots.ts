// The mat's two plug-in seams (docs/cleanup/lanes/lane-07.md): a strip of HUD slots under the score bar and a row of
// action slots beside the next-action buttons, on both the table and the phone mat. A feature adds itself with ONE
// line below and never edits the mat files. Each entry is imported lazily, so a feature that is off costs the mat
// nothing; an entry renders null when it has nothing to show (a house rule that is off, a phase it does not act in).
//
// APPEND-ONLY REGISTRY: each entry on its own line. Merge desks keep both sides of a conflict here.
import { lazy, type ComponentType, type LazyExoticComponent } from "react";
import type { EngineAction, EngineGame, EngineSession } from "./engine-session.ts";

/** What a slot is given: the live session, the seat the mat is drawn for, and the mat's way to take a legal action. */
export type MatSlotProps = {
  session: EngineSession;
  game: EngineGame;
  /** The seat the mat is drawn for. */
  seat: number;
  layout: "table" | "phone";
  /** Reduced motion is on: no bobbing, shake or theatrics. */
  still: boolean;
  /** Changes after every move, so a slot can re-read the game. */
  tick: number;
  /** Takes a legal action for the mat's seat, as the mat's own buttons do (the engine refuses an illegal one). */
  act: (action: EngineAction) => void;
};

export type MatSlotArea = "hud" | "actions";

export type MatSlot = { id: string; area: MatSlotArea; component: LazyExoticComponent<ComponentType<MatSlotProps>> };

/** Lazily imports a slot module whose default export is the slot component. */
export const slot = (id: string, area: MatSlotArea, load: () => Promise<{ default: ComponentType<MatSlotProps> }>): MatSlot => ({ id, area, component: lazy(load) });

export const MAT_SLOTS: MatSlot[] = [
  // slot("quota", "hud", () => import("../quota/quota-hud")),
  slot("escalate", "hud", () => import("./escalate-panel")),
];

export const slotsIn = (area: MatSlotArea, slots: readonly MatSlot[] = MAT_SLOTS) => slots.filter((entry) => entry.area === area);
