// Search-only places (P2-09): the words of the progression loop (Clearance Level, tickets, the timesheet, sound, dark
// mode) and the published screen that shows or explains each. Data only, concatenated into search's places
// (app/shell/search.ts) the way The Arc Ledger is. Every route is a published screen: no draft Manual entry is opened.
import type { SiteRoute } from "./routing";
import { normalizeSearchQuery } from "./search-text.ts";

/** A place search finds by what people call it: its title, a line about it, the words that lead to it, and where it opens. */
export type SearchPlace = { title: string; detail: string; keywords: string[]; route: SiteRoute };

const REWARDS: SiteRoute = { page: "manual", tab: "rewards" };
const PACKS: SiteRoute = { page: "collection", tab: "packs" };

export const SEARCH_SHORTCUTS: SearchPlace[] = [
  { title: "Dojo Record", detail: "Your Clearance Level, record and diplomas", keywords: ["clearance level", "clearance", "level up", "my level", "record", "diplomas"], route: { page: "collection", tab: "record" } },
  { title: "Pack Counter", detail: "Open packs with Booster Tickets; the Supply Cabinet takes Petty Cash", keywords: ["booster ticket", "tickets", "ticket stub", "stubs", "open packs", "supply cabinet", "petty cash"], route: PACKS },
  { title: "What a match pays", detail: "Field Manual · Rewards: Merit, tickets and stubs for each result", keywords: ["merit", "pay", "payroll", "first win of the day", "tickets", "stubs"], route: REWARDS },
  { title: "What counts toward your level", detail: "Field Manual · Rewards: the timesheet, Spare Merit and Auto pay", keywords: ["timesheet", "spare merit", "auto pay", "level credit"], route: REWARDS },
  { title: "Lighting", detail: "Settings · Look: light or dark", keywords: ["dark mode", "light mode", "night mode", "theme"], route: { page: "settings", tab: "look" } },
  { title: "Sound and commentary", detail: "Settings · Play: volume, mute and the commentary", keywords: ["sound", "volume", "mute", "commentary"], route: { page: "settings", tab: "play", setting: "audio" } },
  { title: "Motion", detail: "Settings · Play: reduce motion and animations", keywords: ["reduce motion", "animations"], route: { page: "settings", tab: "play", setting: "motion" } },
  { title: "Hand layout", detail: "Settings · Play: how the cards in your hand sit", keywords: ["hand", "fan", "cards in hand"], route: { page: "settings", tab: "play", setting: "hand-layout" } },
  { title: "Breakthrough offers", detail: "Settings · Play: how a Breakthrough Combo is offered", keywords: ["breakthrough", "combo offers"], route: { page: "settings", tab: "play" } },
];

/** Whether a place answers a normalised search term: its title or any of its words contain it. */
export const placeMatches = (place: SearchPlace, term: string) => normalizeSearchQuery(`${place.title} ${place.keywords.join(" ")}`).includes(term);

/** The shortcuts a typed word finds. */
export const shortcutsFor = (query: string) => SEARCH_SHORTCUTS.filter((place) => placeMatches(place, normalizeSearchQuery(query)));
