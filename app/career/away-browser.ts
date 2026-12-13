// Time away in the browser: app/career/away.ts's outside calls bound to this device's save store, career, roster, Auto style
// and printing. Loaded with the "While you were out" lane, after the page has painted.
import cardsJson from "../data/cards.json";
import type { AwayDeps } from "./away.ts";
import { careerStore } from "./career";
import { ownedFighters } from "../play/fighter-roster";
import { readPersonnel } from "./personnel";
import { readAutoStyle } from "../mat/auto-battle-controls";
import { matchEdition } from "../result/match-edition";
import { saveStorage } from "../platform/save-store.ts";
import { modeIsOpen } from "../play/mode-gate";
import { AWAY_RULES } from "./away.ts";
import { dayFloor, dayStart, visitStartFloor } from "../today/local-day.ts";

/** The away clock: never before the start of the latest day filed, so a clock set back earns no time away. */
export const awayClock = () => { const floor = dayFloor(); return floor ? Math.max(Date.now(), dayStart(floor)) : Date.now(); };

const FIGHTERS = (cardsJson as unknown as { cards: { catalogId: string; cardType: string }[] }).cards.filter((card) => card.cardType === "Character").map((card) => card.catalogId);

/** The fighter whose match was filed last (Personnel Files), if any. */
function lastFighter() {
  const entries = Object.entries(readPersonnel().fighters).filter(([, record]) => record.lastPlayed);
  return entries.sort((left, right) => right[1].lastPlayed.localeCompare(left[1].lastPlayed))[0]?.[0] ?? null;
}

export const browserAwayDeps = (): AwayDeps => ({
  storage: saveStorage,
  now: awayClock,
  // The latest day filed as this visit found it: never today's floor, which this visit's own reads advance (so a night
  // away from before midnight is never cut at midnight). Longer absences are capped by the away rules' own window.
  floor: () => { const day = visitStartFloor(); return day ? dayStart(day) : null; },
  career: {
    profileId: () => careerStore.get().state?.profileId ?? null,
    creditPaidTimeOff: (hours) => careerStore.creditPaidTimeOff(hours),
    paidTimeOff: () => careerStore.paidTimeOff(),
    recordSparringSheet: (sheet) => careerStore.recordSparringSheet(sheet),
    timesheet: () => careerStore.timesheet(),
  },
  roster: () => FIGHTERS,
  owned: ownedFighters,
  lastFighter,
  style: () => readAutoStyle(careerStore.get().state?.profileId ?? "").id,
  // Sparring deals the Corporate Ladder's printing: the other mode played without the player, and today's cheapest to
  // simulate, so a full sheet is ready in seconds on a phone (docs/offline-play.md).
  edition: () => matchEdition("field-test"),
  // Mode unlocks (content/modes.json): sparring runs only once its mode is open (the Corporate Ladder, open from the start).
  sparringOpen: () => !AWAY_RULES.mode || modeIsOpen(AWAY_RULES.mode),
});

/** Whether time away counts here: a working career that earns (not Open Dojo, not read-only, storage not blocked). */
export function awayActive() {
  const snapshot = careerStore.get();
  return snapshot.status === "career" && Boolean(snapshot.state) && !snapshot.state!.openDojo;
}
