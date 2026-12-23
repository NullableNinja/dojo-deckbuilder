// The Design Lab's model (app/labs/design-lab.tsx, the internal #lab page): its picks, shortlists, notes and settings
// with their defaults, read from the player's preferences, and the tables its effect previews play from.
import { readUserPreferences, type EffectIntensity, type PreferenceDensity, type ToastDuration } from "../platform/user-preferences";
import type { ToastInput } from "../ui/paper-toast-context";

export type LabDensity = PreferenceDensity;
export type LabSelections = Record<string, number>;
export type LabShortlists = Record<string, number[]>;
export type LabNotes = Record<string, string>;
export type LabSettings = {
  density: LabDensity;
  reducedMotion: boolean;
  toastDuration: ToastDuration;
  effectIntensity: EffectIntensity;
};
export type ImpactKind = "hit" | "block" | "combo" | "boss";
export type MatchMode = "duel" | "boss" | "team" | "full";
export type ConfettiEffect = "cannon" | "rain" | "bottom" | "snowglobe" | "burst" | "ribbons";
export type ShakeKind = "hit" | "block" | "combo" | "boss" | "celebrate" | "confirm" | "warning" | "error" | "tap" | "quake" | "hit-snap" | "hit-recoil" | "hit-cross" | "block-catch" | "block-brace" | "block-parry" | "combo-roll" | "combo-stutter" | "combo-launch" | "boss-drop" | "boss-pulse" | "boss-rumble";
export type RefereeEvent = { id: number; label: string; title: string; detail: string; tone: "action" | "guard" | "brass" | "blue" };

export const DEFAULT_SELECTIONS: LabSelections = {
  toast: 4,
  modal: 2,
  buttons: 2,
  fields: 2,
  menus: 1,
  states: 1,
  effects: 1,
  match: 1,
  referee: 1,
  cards: 1,
  recap: 2,
};
export const DEFAULT_SHORTLISTS: LabShortlists = {
  toast: [],
  modal: [],
  buttons: [2, 5],
  fields: [],
  menus: [],
  states: [],
  effects: [1],
  match: [],
  referee: [],
  cards: [],
  recap: [],
};
export const DEFAULT_SETTINGS: LabSettings = {
  density: "roomy",
  reducedMotion: false,
  toastDuration: "4200",
  effectIntensity: "standard",
};

export const THEATER_CARDS = [
  { name: "Pocket Sand", type: "Attack", cost: 1, copy: "A little grit. A lot of confidence." },
  { name: "Parry", type: "Defense", cost: 0, copy: "The paperwork says no." },
  { name: "Three Breaths", type: "Kata", cost: 1, copy: "Center the chaos. Then point it." },
  { name: "Return Receipt", type: "Combo", cost: 2, copy: "Damage delivered with documentation." },
  { name: "Emergency Burrito", type: "Consumable", cost: 1, copy: "Nutrition is a combat stance." },
];
export const IMPACT_WORDS: Record<ImpactKind, string> = { hit: "POW!", block: "THWACK!", combo: "KRAKOW!", boss: "BOOM!" };
export const CONFETTI_EFFECTS: Array<{ id: ConfettiEffect; label: string; detail: string }> = [
  { id: "cannon", label: "Corner cannon", detail: "One explosive filing" },
  { id: "rain", label: "Victory rain", detail: "Confetti from the ceiling" },
  { id: "bottom", label: "Floor launch", detail: "The mat fires upward" },
  { id: "snowglobe", label: "Snowglobe", detail: "Holiday drift, no season required" },
  { id: "burst", label: "Table burst", detail: "Everything leaves the center" },
  { id: "ribbons", label: "Ribbon sweep", detail: "A paper streamer crossfire" },
];
export const SHAKE_LABELS: Array<{ id: ShakeKind; label: string; detail: string }> = [
  { id: "hit", label: "Hit", detail: "Sharp lateral snap" },
  { id: "block", label: "Block", detail: "Firm upward catch" },
  { id: "combo", label: "Combo", detail: "Rolling double beat" },
  { id: "boss", label: "Boss", detail: "Heavy floor drop" },
  { id: "celebrate", label: "Celebrate", detail: "Buoyant paper bounce" },
  { id: "confirm", label: "Confirm", detail: "Tiny approval nod" },
  { id: "warning", label: "Warning", detail: "Uneasy side wobble" },
  { id: "error", label: "Error", detail: "Hard refusal" },
  { id: "tap", label: "Tap", detail: "Micro interaction tick" },
  { id: "quake", label: "Quake", detail: "Maximum table drama" },
];
export const IMPACT_SHAKE_VARIANTS: Record<ImpactKind, Array<{ id: ShakeKind; label: string; detail: string }>> = {
  hit: [
    { id: "hit-snap", label: "Snap", detail: "Short lateral crack" },
    { id: "hit-recoil", label: "Recoil", detail: "Back-and-forward jolt" },
    { id: "hit-cross", label: "Cross", detail: "Diagonal impact whip" },
  ],
  block: [
    { id: "block-catch", label: "Catch", detail: "Firm upward stop" },
    { id: "block-brace", label: "Brace", detail: "Low defensive brace" },
    { id: "block-parry", label: "Parry", detail: "Clean redirect flick" },
  ],
  combo: [
    { id: "combo-roll", label: "Roll", detail: "Two-beat lateral run" },
    { id: "combo-stutter", label: "Stutter", detail: "Three-hit paper rattle" },
    { id: "combo-launch", label: "Launch", detail: "Upward finishing pop" },
  ],
  boss: [
    { id: "boss-drop", label: "Drop", detail: "Heavy floor arrival" },
    { id: "boss-pulse", label: "Pulse", detail: "Slow threat wave" },
    { id: "boss-rumble", label: "Rumble", detail: "Long table warning" },
  ],
};

export const readLabState = () => {
  const saved = readUserPreferences();
  return {
    selections: { ...DEFAULT_SELECTIONS, ...saved.lab.selections } as LabSelections,
    shortlists: { ...DEFAULT_SHORTLISTS, ...saved.lab.shortlists } as LabShortlists,
    notes: saved.lab.notes as LabNotes,
    settings: { density: saved.density, reducedMotion: saved.reducedMotion, toastDuration: saved.toastDuration, effectIntensity: saved.effectIntensity } as LabSettings,
  };
};

/** What an impact in the match theater says: its word, its receipt in the referee log, the toast's kind and the tone. */
export function impactCopy(kind: ImpactKind, activeZone: string) {
  const copy: Record<ImpactKind, { word: string; title: string; detail: string; toast: ToastInput["kind"]; tone: RefereeEvent["tone"] }> = {
    hit: { word: "POW!", title: "Direct hit recorded", detail: `A hit landed in the ${activeZone.toLowerCase()} zone. The mat has concerns.`, toast: "critical", tone: "action" },
    block: { word: "THWACK!", title: "Block confirmed", detail: "The defense caught the hit and returned the paperwork unopened.", toast: "success", tone: "guard" },
    combo: { word: "KRAKOW!", title: "Combo witnessed", detail: "Two cards became one problem for the opposing side.", toast: "stamp", tone: "brass" },
    boss: { word: "BOOM!", title: "Boss phase changed", detail: "The boss has escalated the filing. Everyone look busy.", toast: "critical", tone: "action" },
  };
  return copy[kind];
}
