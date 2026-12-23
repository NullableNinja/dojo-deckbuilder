// The Field Manual (docs/design/pages/pages-plan.md, M4-M6): one reference for every word the game uses, filed in six
// tabs. Presentation over data, nothing typed twice:
//   Terms        the glossary (app/data/rules.json), filed by topic (content/field-manual.json termTopics), plus entries
//   House rules  the house rules (app/data/rules.json)
//   Rulings      the official rulings (app/data/rules.json), by topic
//   Rewards      entries whose numbers come from content/packs.json ({{fact}} tokens, FACTS below)
//   On the mat   entries plus the Auto styles (content/auto-styles.json)
//   Modes        the four jobs (Story, the Ladder, Today, Learn), then the playable modes (content/modes.json), grouped,
//                each with its pay line
// The Manual's own entries (content/field-manual.json) are approved wording (the lead's batch check, Dec 18). Framework-
// free: the page, the search and the term slips all read from here.
import rulesJson from "../data/rules.json" with { type: "json" };
import manualJson from "../../content/field-manual.json" with { type: "json" };
import packsJson from "../../content/packs.json" with { type: "json" };
import { fullPayEarnRules } from "../../engine/economy/full-pay.mjs";
import autoStylesJson from "../../content/auto-styles.json" with { type: "json" };
import modesJson from "../../content/modes.json" with { type: "json" };
import definitionJson from "../data/game-definition.json" with { type: "json" };
import { slugOf } from "../platform/slug.ts";

export type ManualTab = "terms" | "house" | "rulings" | "rewards" | "mat" | "modes";
export const MANUAL_TABS = manualJson.tabs as { id: ManualTab; label: string }[];
export const isManualTab = (value: string | undefined): value is ManualTab => MANUAL_TABS.some((tab) => tab.id === value);

type ManualSource = "glossary" | "house" | "ruling" | "entry" | "style" | "mode";
export type ManualEntry = {
  id: string;
  term: string;
  tab: ManualTab;
  topic: string;
  /** At most one line: what a term slip shows. */
  gist: string;
  /** The whole entry, shown in its sheet. */
  meaning: string;
  alias: string[];
  /** Other entries worth reading next (entry ids). */
  related: string[];
  /** Places (app/shell/site-navigation.ts ids) where the word shows up. */
  seen: string[];
  source: ManualSource;
  /** Extra lines some sources carry: a ruling's filing date and id, a house rule's notes, a mode's pay line. */
  note?: string;
  /** A mode's mode id (content/modes.json), for its "Play" link. */
  mode?: string;
  /** Named parts of a long entry (a folded term, NM-10): each a paragraph a link can open at (#manual/<tab>/<id>/<part>). */
  parts?: ManualPart[];
  /** Set on the view `manualEntry("merit/timesheet")` returns: the part it names, whose name and gist it carries. */
  part?: string;
};

/** A part of an entry: its own name and one-line gist, and the paragraph it starts (`starts`, that paragraph's opening words). */
export type ManualPart = { id: string; term: string; gist: string; starts: string };

export { slugOf };

/** The first sentence of a definition, for a slip; a long one is cut at a word and given an ellipsis. */
function firstSentence(text: string, limit = 140) {
  const sentence = text.match(/^.*?[.!?](?=\s|$)/)?.[0] ?? text;
  if (sentence.length <= limit) return sentence;
  return `${sentence.slice(0, limit).replace(/\s+\S*$/, "")}…`;
}

// ---- Facts: every number the Manual prints, read from content/packs.json ------------------------------------------

type Grants = Record<string, number | undefined>;
const earn = packsJson.earnRules as unknown as {
  currencies: { id: string; exchangeRate?: number }[];
  matchResults: Record<"win" | "loss", Grants>;
  eligibility: { minimumCompletedRounds: number };
  bonuses: { id: string; grants: Grants }[];
  modes: { mode: string; effortMeritMultiplier?: number }[];
  paidTimeOff: { perHour: number; bank: number; bonus: number };
  eventMeritMultipliers: Record<string, number>;
  fullPay: { dayMerit: number; dayTickets: number };
  handsOn: { meritShare: number; ticketShare: number };
  timesheet: { dailyMerit: number; carryDays: number; sources: Record<string, { dayMerit?: number; dayShare?: number; free?: boolean }> };
  clearance: { weights: Record<string, number> };
  jobBoard: { fees: Record<string, Grants> };
  weeklyBoss: { milestones: Grants[] };
};
const track = packsJson.levelTrack as unknown as { levels: { level: number; rewards: { kind: string; mode?: string }[] }[]; diplomas: { name: string; fromLevel: number }[] };
const percent = (share: number) => `${Math.round(share * 100)}%`;
const times = (multiplier: number) => String(Math.round(multiplier * 100) / 100);
const fees = Object.values(earn.jobBoard.fees).map((fee) => fee.merit ?? 0);
const firstWin = earn.bonuses.find((bonus) => bonus.id === "first-win-of-day")?.grants ?? {};
/** What Auto counts toward the level on full pay (earnRules.fullPay.rules, engine/economy/full-pay.mjs). */
const fullPayWeights = (fullPayEarnRules(earn) as typeof earn).clearance.weights;
/** What time away counts on full pay: sparring reports and Quarterly Review coaching, the bouts played while you are away. */
const awayWeight = Math.min(fullPayWeights.offline, fullPayWeights["quarterly-review"]);
/** A Timesheet source's daily room, in Merit. */
const roomOf = (source: string) => earn.timesheet.sources[source]?.dayMerit ?? Math.floor(earn.timesheet.dailyMerit * (earn.timesheet.sources[source]?.dayShare ?? 1));

/** Every {{fact}} a Manual entry may name, as the words it prints. */
// Tempo's size (app/data/game-definition.json turn.tempo, engine/tempo.mjs): the base bonus, its cap, and the Speed lead that reaches the cap.
const turn = definitionJson.turn as unknown as { tempoAttackPower: number; tempo?: { perSpeedLead?: number; max?: number } };
const tempoMax = turn.tempo?.max ?? turn.tempoAttackPower;
const tempoMaxLead = turn.tempo?.perSpeedLead ? Math.ceil(tempoMax / turn.tempo.perSpeedLead) : 0;

export const FACTS: Readonly<Record<string, string>> = {
  winMerit: String(earn.matchResults.win.merit ?? 0),
  minimumRounds: String(earn.eligibility.minimumCompletedRounds),
  winTickets: String(earn.matchResults.win["booster-ticket"] ?? 0),
  lossMerit: String(earn.matchResults.loss.merit ?? 0),
  lossStubs: String(earn.matchResults.loss["ticket-stub"] ?? 0),
  firstWinMerit: String(firstWin.merit ?? 0),
  firstWinStubs: String(firstWin["ticket-stub"] ?? 0),
  stubsPerTicket: String(earn.currencies.find((currency) => currency.id === "ticket-stub")?.exchangeRate ?? 0),
  levelCount: String(Math.max(...track.levels.map((level) => level.level))),
  forgeOpens: String(track.levels.find((level) => level.rewards.some((reward) => reward.kind === "unlock-mode" && reward.mode === "forge"))?.level ?? ""),
  diplomaLadder: track.diplomas.map((diploma, index) => `${diploma.name.replace(/ Diploma$/, "")} from ${index ? "" : "level "}${diploma.fromLevel}`).join(", "),
  handShare: percent(earn.clearance.weights.hand),
  watchedShare: percent(fullPayWeights.watched),
  awayShare: percent(awayWeight),
  skippedShare: percent(fullPayWeights.unwatched),
  skippedReelShare: percent(fullPayWeights["ladder-auto"]),
  fullPayMerit: earn.fullPay.dayMerit.toLocaleString("en-US"),
  fullPayTickets: String(earn.fullPay.dayTickets),
  handsOnShare: percent(earn.handsOn.meritShare),
  timesheetLadder: roomOf("ladder-auto").toLocaleString("en-US"),
  timesheetSkipped: roomOf("unwatched").toLocaleString("en-US"),
  timesheetOffline: roomOf("offline").toLocaleString("en-US"),
  timesheetCoaching: roomOf("quarterly-review").toLocaleString("en-US"),
  ptoPerHour: String(earn.paidTimeOff.perHour),
  ptoBank: earn.paidTimeOff.bank.toLocaleString("en-US"),
  ptoBonus: percent(earn.paidTimeOff.bonus),
  ladderMultiplier: times(earn.eventMeritMultipliers["field-test"] ?? 1),
  blitzEffort: times(earn.modes.find((mode) => mode.mode === "dojo-drama")?.effortMeritMultiplier ?? 1),
  tagTeamEffort: times(earn.modes.find((mode) => mode.mode === "tag-team")?.effortMeritMultiplier ?? 1),
  jobFeeRange: `${Math.min(...fees)}–${Math.max(...fees)}`,
  tempoBase: `+${turn.tempoAttackPower}`,
  tempoMax: `+${tempoMax}`,
  tempoMaxLead: String(tempoMaxLead),
};

/** An entry's meaning as its paragraphs: a blank line in content/field-manual.json starts a new one. */
export const paragraphsOf = (meaning: string) => meaning.split(/\n\n+/);

/** Fills the {{fact}} tokens; an unknown fact is left visible, so a test (and a reader) catches it. */
export const fillFacts = (text: string) => text.replace(/\{\{(\w+)\}\}/g, (token, name: string) => FACTS[name] ?? token);

/** "What a match pays": the Rewards tab's first table, every number from content/packs.json. */
export function matchPayRows(): { when: string; pays: string }[] {
  const ticket = (count: string) => `${count} Booster ${count === "1" ? "Ticket" : "Tickets"}`;
  const stub = (count: string) => `${count} Ticket ${count === "1" ? "Stub" : "Stubs"}`;
  return [
    { when: "A win", pays: `${FACTS.winMerit} Merit + ${ticket(FACTS.winTickets)}` },
    { when: "A loss", pays: `${FACTS.lossMerit} Merit + ${stub(FACTS.lossStubs)}` },
    { when: "First win of the day", pays: `+${FACTS.firstWinMerit} Merit + ${stub(FACTS.firstWinStubs)}` },
    { when: "Played by hand", pays: `+${FACTS.handsOnShare} Merit as a Hands-on bonus, and Ticket Stubs` },
    { when: "On Auto, watched", pays: "The bout's full pay, at any speed" },
    { when: "On Auto, skipped", pays: "The Merit, without tickets" },
  ];
}

/** "What counts toward your level" (content/packs.json earnRules.clearance) and the Timesheet's daily rooms. */
export function levelCountRows(): { when: string; counts: string }[] {
  return [
    { when: "Played by hand", counts: FACTS.handShare },
    { when: "Auto you watch, at any speed", counts: FACTS.watchedShare },
    { when: "Auto you skip", counts: `${FACTS.skippedShare}, a skipped Ladder reel or auto-continue ${FACTS.skippedReelShare}; the rest is Spare Merit` },
    { when: "Sparring and coaching while you are away", counts: `${FACTS.awayShare}, inside its Timesheet room` },
    { when: "Auto's full pay", counts: `${FACTS.fullPayMerit} Merit and ${FACTS.fullPayTickets} tickets a day on the Corporate Ladder, in Quick Duel and in Boss Blitz; then Auto's everyday rate` },
    { when: "The Timesheet", counts: `A room a day: ${FACTS.timesheetLadder} Merit for the Ladder's Auto, ${FACTS.timesheetSkipped} for Auto turns you skip, ${FACTS.timesheetOffline} for sparring reports, ${FACTS.timesheetCoaching} for Quarterly Review coaching; a Ladder reel you watch is free` },
  ];
}

// ---- The entries ----------------------------------------------------------------------------------------------------

type EntryJson = { id: string; term: string; tab: ManualTab; topic: string; gist: string; meaning: string; alias?: string[]; related?: string[]; seen?: string[]; parts?: ManualPart[] };
const rules = rulesJson as unknown as {
  glossary: { term: string; meaning: string }[];
  houseRules: { id?: string; name: string; category?: string; summary?: string; rule: string; notes?: string }[];
  officialRulings: { id: string; filed: string; tag: string; title: string; ruling: string }[];
};
const termTopics = manualJson.termTopics as Record<string, string>;
const modeById = new Map((modesJson.modes as { id: string; name: string; pitch: string }[]).map((mode) => [mode.id, mode]));
const modePay = manualJson.modes.pay as Record<string, string>;

/** Other glossary words named inside a definition: the Terms tab's "see also". */
const namedTerms = (meaning: string, self: string) => rules.glossary
  .filter((other) => other.term !== self && new RegExp(`\\b${other.term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(meaning))
  .map((other) => slugOf(other.term)).slice(0, 6);

function buildEntries(): ManualEntry[] {
  const base = { alias: [], related: [], seen: [] };
  const glossary: ManualEntry[] = rules.glossary.map((entry) => ({ ...base, id: slugOf(entry.term), term: entry.term, tab: "terms", topic: termTopics[slugOf(entry.term)] ?? "Fighting", gist: firstSentence(entry.meaning), meaning: entry.meaning, related: namedTerms(entry.meaning, entry.term), source: "glossary" }));
  const house: ManualEntry[] = rules.houseRules.map((entry) => ({ ...base, id: slugOf(entry.id ?? entry.name), term: entry.name, tab: "house", topic: entry.category ?? "House rule", gist: entry.summary ?? firstSentence(entry.rule), meaning: entry.rule, note: entry.notes, source: "house" }));
  const rulings: ManualEntry[] = rules.officialRulings.map((entry) => ({ ...base, id: slugOf(entry.id), term: entry.title, tab: "rulings", topic: entry.tag, gist: firstSentence(entry.ruling), meaning: entry.ruling, note: `${entry.id} · ${entry.filed}`, alias: [entry.id], source: "ruling" }));
  const entries: ManualEntry[] = (manualJson.entries as EntryJson[]).map((entry) => ({ ...base, ...entry, gist: fillFacts(entry.gist), meaning: fillFacts(entry.meaning), alias: entry.alias ?? [], related: entry.related ?? [], seen: entry.seen ?? [], source: "entry" }));
  // A renamed style keeps its id (so its entry's address) and is still found by its earlier names (`formerly`).
  const styles: ManualEntry[] = (autoStylesJson.styles as { id: string; name: string; line: string; formerly?: string[] }[]).map((style) => ({ ...base, id: `auto-style-${style.id}`, term: style.name, tab: "mat", topic: "Auto styles", gist: style.line, meaning: style.formerly?.length ? `${style.line} Formerly the ${style.formerly.join(" and ")} style.` : style.line, alias: [`${style.name} style`, `${style.name} auto style`, ...(style.formerly ?? []).map((name) => `${name} auto style`)], related: ["auto-battle"], source: "style" }));
  const modes: ManualEntry[] = manualJson.modes.groups.flatMap((group) => group.modes.map((id) => {
    const mode = modeById.get(id);
    if (!mode) throw new Error(`content/field-manual.json names a mode content/modes.json does not have: ${id}`);
    return { ...base, id: `mode-${id}`, term: mode.name, tab: "modes" as const, topic: group.label, gist: fillFacts(modePay[id] ?? ""), meaning: mode.pitch, note: fillFacts(modePay[id] ?? ""), mode: id, source: "mode" as const };
  }));
  return [...glossary, ...entries.filter((entry) => entry.tab === "terms"), ...house, ...rulings, ...entries.filter((entry) => entry.tab !== "terms"), ...styles, ...modes];
}

export const MANUAL_ENTRIES: readonly ManualEntry[] = buildEntries();
const BY_ID = new Map(MANUAL_ENTRIES.map((entry) => [entry.id, entry]));
const BY_NAME = new Map(MANUAL_ENTRIES.map((entry) => [slugOf(entry.term), entry]));
const lookup = (id: string) => BY_ID.get(slugOf(id)) ?? BY_NAME.get(slugOf(id)) ?? null;
/**
 * An entry by its id, or by its name as an old link wrote it (#glossary/Focus Cost, #rulings/house/Steal the Belt). An
 * id with a part ("merit/timesheet") is a view of that part: the entry under the part's own name and gist, `part` set.
 */
export function manualEntry(id: string | undefined): ManualEntry | null {
  if (!id) return null;
  const [base, partId] = id.split("/");
  const entry = lookup(base);
  if (!entry || !partId) return entry;
  const part = entry.parts?.find((each) => each.id === slugOf(partId));
  return part ? { ...entry, term: part.term, gist: part.gist, part: part.id } : null;
}
export const tabEntries = (tab: ManualTab) => MANUAL_ENTRIES.filter((entry) => entry.tab === tab);

/** One of the four jobs the modes do (docs/cleanup/story-ladder-overlap.md §4): its label, its line, its modes' entries. */
type ModeJob = { id: string; label: string; line: string; entries: ManualEntry[] };
export const MODE_JOBS: readonly ModeJob[] = (manualJson.modes.jobs as { id: string; label: string; line: string; modes: string[] }[]).map((job) => ({
  id: job.id, label: job.label, line: job.line,
  entries: job.modes.map((id) => {
    const entry = BY_ID.get(`mode-${id}`);
    if (!entry) throw new Error(`content/field-manual.json job "${job.id}" names a mode the Modes tab does not list: ${id}`);
    return entry;
  }),
}));

/** A tab's entries in its topics, in the filed order (Terms by its five topics, Rulings by topic, A-Z inside each). */
export function tabTopics(tab: ManualTab): { topic: string; entries: ManualEntry[] }[] {
  const entries = tabEntries(tab);
  const filed = tab === "modes" ? manualJson.modes.groups.map((group) => group.label) : ((manualJson.topics as Record<string, string[]>)[tab] ?? []);
  const order = [...filed, ...[...new Set(entries.map((entry) => entry.topic))].filter((topic) => !filed.includes(topic)).sort()];
  const sorted = (list: ManualEntry[]) => (tab === "modes" ? list : [...list].sort((a, b) => a.term.localeCompare(b.term)));
  return order.map((topic) => ({ topic, entries: sorted(entries.filter((entry) => entry.topic === topic)) })).filter((group) => group.entries.length);
}

// ---- Search ---------------------------------------------------------------------------------------------------------

const normal = (text: string) => text.toLocaleLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9%]+/g, " ").trim();
const matches = (haystack: string, needle: string) => ` ${normal(haystack)} `.includes(` ${needle}`);

/**
 * The Manual's own search, over every tab: a name or alias that starts with the words ranks first, then a gist, then
 * the full meaning. "XP" finds Merit (an alias) and the rules word XP; "tickets" finds Booster Ticket.
 */
export function searchManual(query: string): ManualEntry[] {
  const needle = normal(query);
  if (!needle) return [];
  const rank = (entry: ManualEntry) => {
    const names = [entry.term, ...entry.alias];
    if (names.some((name) => normal(name) === needle)) return 0;
    if (names.some((name) => matches(name, needle))) return 1;
    if (matches(entry.gist, needle)) return 2;
    if (matches(`${entry.meaning} ${entry.note ?? ""} ${entry.topic}`, needle)) return 3;
    return -1;
  };
  return MANUAL_ENTRIES.map((entry) => ({ entry, score: rank(entry) }))
    .filter((hit) => hit.score >= 0)
    .sort((a, b) => a.score - b.score || a.entry.term.localeCompare(b.entry.term))
    .map((hit) => hit.entry);
}
