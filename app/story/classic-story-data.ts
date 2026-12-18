// The retired Classic boards' (Story Mode v1) data (content/story/story-mode.json, checked by
// scripts/story/story-mode-check.mjs), typed: read now for the Arc Ledger's Classic shelf (the acts) and by tests. Pure and
// framework-free. Every condition in the data is evaluated here, by conditionMet(), and nowhere else: no Story Mode
// code branches on a fighter, card, boss or campaign ID.
import storyJson from "../../content/story/story-mode.json" with { type: "json" };

type ActId = "I" | "II" | "III" | "IV" | "V" | "VI";
type StoryPath = "key" | "full";
type BoardLength = "standard" | "short";
export type Delivery = "night_book" | "minutes" | "transcript" | "stage_direction" | "spoken";

type Cond =
  | { nodeWon: string } | { nodeNotWon: string } | { campaignComplete: string } | { flag: string }
  | { firstPageOfAct: true } | { pageIs: string } | { runFighterJunior: boolean } | { all: Cond[] } | { any: Cond[] };
export type Box = { text: string; delivery?: Delivery; speakerId?: string; requires?: Cond; draft?: boolean };

type Placement =
  | { type: "prologue" }
  | { type: "afterPage"; campaign: string }
  | { type: "beforeNode"; node: string }
  | { type: "afterNode"; node: string }
  | { type: "duringNode"; node: string; when: "afterWin" }
  | { type: "actEnd"; act: ActId };

/** Run bookkeeping a choice or a win can cause: the Ladder's effects plus Story Mode's own. */
type StoryEffects = {
  hp?: number; maxHp?: number; focus?: number; spare?: number; card?: "market"; equipment?: "random"; shred?: "starter"; copy?: "added";
  gamble?: { chance: number; win: StoryEffects; lose: StoryEffects };
  move?: number; bout?: { carbonOf: string } | "friendly"; corkboard?: string; flag?: string; witnessGratitude?: string;
  deskItem?: string; loaner?: "market"; skip?: true;
};
export type Choice = { label: string; effects: StoryEffects };

type EncounterIntent = { id: string; name: string; telegraph: string; zone?: string; power?: number; target?: string };
type Encounter = { id: string; title?: string; phases: { id: string; name: string; at?: { hpAtMost?: number; hpFractionAtMost?: number }; intents: EncounterIntent[] }[] };
type ActElite = { bossProfileId: string; stage: "rival" | "mini-boss" | "final-boss"; page: string; placement: Placement; reason: string; encounter: Encounter; eventId: string };
export type Act = {
  id: ActId; title: string; question: string; board: string; opener: Box; doorOpen: boolean;
  bouts: { difficulty: string; opponentHp: number };
  /** The act's chapters: the computer's difficulty and the opponent's HP. */
  chapters: { difficulty: string; opponentHp: number };
  elites: ActElite[];
  keyObject: { corkId: string; campaign: string; at: Placement; confirmed?: boolean };
  ruling: number;
};
type StoryCampaign = {
  id: string; act: ActId; order: number; path: "key" | "side"; keyOrder?: number;
  title: string; pageStyle: string; tease: string; bridge: string; sideAngle?: string;
  chapters: { nodeId: string; opponentId: string }[];
  clues: { caseFileId: string; nodeId: string }[];
  conditionalBridge?: Box[];
};
type EncounterKind = "carbon-bout" | "friendly-spar" | "choice" | "heal" | "move" | "loaner" | "puzzle" | "scene";
type EncounterCard = {
  id: string; act: ActId; title: string; eventId: string; text: Box[]; kind: EncounterKind;
  carbonOf?: string; excludedOnPage?: string; availableAfter?: string; availableBefore?: string; requires?: Cond;
  choices?: Choice[]; effects?: StoryEffects; win?: StoryEffects; draft?: boolean;
};
/** An Office Incident written as data (incidents[]): dealt by "?" spaces like the act's choice and puzzle cards. */
type IncidentData = { id: string; act: ActId; eventId: string; title: string; text: string | Box[]; choices: Choice[]; availableAfter?: string; draft?: boolean };
type SpecialEvent = {
  id: string; act: "prologue" | ActId; title: string; eventIds: string[]; placement: Placement; boxes: Box[];
  choice?: Choice[]; elite?: true; witnessOffer?: Cond; awards?: { corkboard?: string[]; ruling?: number }; maxBoxes?: number;
};
type DeskItem = {
  id: string; name: string; flavor: string; eventId: string; availableAfter: string;
  effect: { maxHp?: number; focus?: number; equipment?: string; healAfterWin?: number; rerolls?: number; spare?: number };
  /** The Night Book flag set when the run is given this item ("borrowed-pen"). */
  flag?: string;
  draft?: boolean;
};
type CorkKind = "clue" | "torn-page" | "letterhead" | "key-object" | "precedent" | "ruling" | "exhibit" | "prop";

type CorkItem = { id: string; kind: CorkKind; title: string; text: Box[]; availableAfter?: string; act?: ActId; exhibit?: number; slidesTogether?: string; pinnedAt?: Placement; draft?: boolean };
type RecordLine = { line: number; text: string; added: Placement; struckBy: number };
export type Ruling = { n: number; title: string; findings: string[]; struckLine: number; annex: { campaign: string; precedent: string }[] };
type DinnerExchange = { act: ActId | "coda"; when: Cond; lines: Box[] };
type SpaceLine = { act: ActId | "finale"; when: Cond; line: string; speakerId?: string; delivery?: Delivery; draft?: boolean };
type SpaceKind = "chapter" | "special" | "act-elite" | "key-object" | "fork" | "encounter" | "elite" | "torn-page"
  | "witness" | "dinner" | "lost-found" | "vending" | "supply" | "auditor" | "dummy" | "mystery"
  | "tease" | "opening" | "ending" | "post-credits" | "bridge";
type RunRules = {
  startingHp: number; spareUniforms: number; rerollsPerRun: number; maxRerollsPerRun: number; offers: number; vendingHpCost: number;
  winHealShareOfLost: number; eliteHpBonus: number; deskItemCap: number; auditorFee: number; dinnerHeal: number; dummyHeal: number; loanersPerPage: number;
};
type LaneRules = { weights: Partial<Record<SpaceKind, number>>; guarantee?: Partial<Record<SpaceKind, number>>; maxPerPage?: Partial<Record<SpaceKind, number>> };
type BoardRules = {
  standard: { stretches: number; risky: [number, number]; safe: [number, number] };
  short: { stretches: number; risky: [number, number]; safe: [number, number] };
  spinner: [number, number];
  lanes: { risky: LaneRules; safe: LaneRules };
  mystery: { incident: number; encounter: number; find: number };
  eliteCarbon: { hpBonusFrom: string; difficultySteps: number };
};
/** The Board's full written ruling on the Renewal (BIBLE EVT-28, verbatim): an unlockable document, never read out. */
type FullRuling = { title: string; eventId: string; source: string; exhibits: string[]; findings: string[]; admission: string[]; orders: string };
export type Finale = {
  /** The act whose end calls the hearing, and the ruling the hearing files (not the act's end). */
  act: ActId; ruling: number;
  /** The special event that must have played before the hearing opens (Five Exhibits). */
  opensAfter: string;
  /** Who speaks Clipwell's claims and contest (content/story/speakers.json). */
  speakerId: string;
  claims: { id: string; claim: string; exhibit: number; ruling: string; extraLine?: Box }[];
  wrongLine: { corkId: string; line: string }; dryLine: { line: string; draft?: boolean }; contest: { line: string; recordLine: number };
  boss: { bossProfileId: string; stage: "rival" | "mini-boss" | "final-boss"; eventId: string; encounter: Encounter };
  victory: Box[]; signature: string;
  /** The coda's four images: `src` is optional art (an owner/art question); without it the page draws a paper composition. */
  coda: { image: string; caption: string; line: string; src?: string; draft?: boolean }[];
  postCredits: Box[]; cameos: string[]; fullRuling: FullRuling;
};
type StoryModeData = {
  schemaVersion: 1; plan: number; sources: string[]; notes?: string;
  settings: { defaultPath: StoryPath; defaultLength: BoardLength };
  run: RunRules; board: BoardRules;
  prologue: { coldOpen: string; fundamentalsStop: true; lastLine: string };
  acts: Act[]; campaigns: StoryCampaign[]; encounters: EncounterCard[]; incidents: IncidentData[];
  specialEvents: SpecialEvent[]; deskItems: DeskItem[]; corkboard: CorkItem[]; record: RecordLine[]; rulings: Ruling[];
  thursdayDinner: DinnerExchange[]; auditor: SpaceLine[]; dummy: SpaceLine[];
  witnesses: { sources: string[]; perPage: number; assists: ("focus" | "loaner")[]; focus: number; loaner: "market"; line: string };
  /** The flags the narrator notes, each with its words; `tallyFlag` is the one the Night Book counts (the borrowed pens). */
  nightBook: { flags: { id: string; label: string }[]; tallyFlag: string; callbacks: { flag: string; line: string; draft?: boolean }[] };
  claimsCleared: { start: number };
  /** A Carbon's only words: its invoice, read aloud (or shown, for the presentations that never speak). */
  carbons: { neverFighters: string[]; presentation: Record<string, "silent-slip" | "slip-on-stem" | "pinned-tag">; invoiceLine: string };
  finale: Finale;
};

// A JSON import types its strings as plain `string`, not the unions above; scripts/story/story-mode-check.mjs checks
// the real shape, so the cast is safe.
export const STORY = storyJson as unknown as StoryModeData;
export const ACTS = STORY.acts;
export const ACT_IDS = ACTS.map((act) => act.id);
export const CAMPAIGNS = STORY.campaigns;

export const deskItem = (id: string) => STORY.deskItems.find((item) => item.id === id) ?? null;



/** The campaigns on a path, in order: the 24 key testimonies, or all 41 in full order. */
export const pathCampaigns = (path: StoryPath): StoryCampaign[] => CAMPAIGNS.filter((campaign) => path === "full" || campaign.path === "key");

/** The campaigns on a path, in order, grouped by act. */
export function campaignOrder(path: StoryPath): { act: ActId; campaigns: string[] }[] {
  return ACTS.map((act) => ({ act: act.id, campaigns: pathCampaigns(path).filter((campaign) => campaign.act === act.id).map((campaign) => campaign.id) }));
}

/** What a condition can ask about. Built by the run module from the save, the run and the rest of the game. */
type CondFacts = {
  won: (nodeId: string) => boolean;
  complete: (campaignId: string) => boolean;
  flags: readonly string[];
  page?: string | null;
  firstPageOfAct?: boolean;
  runFighterJunior?: boolean;
};

/** Whether a data condition holds. A missing condition holds; an unknown one does not. */
export function conditionMet(cond: Cond | undefined, facts: CondFacts): boolean {
  if (!cond) return true;
  const entries = Object.entries(cond) as [string, unknown][];
  return entries.every(([key, value]) => {
    switch (key) {
      case "nodeWon": return facts.won(value as string);
      case "nodeNotWon": return !facts.won(value as string);
      case "campaignComplete": return facts.complete(value as string);
      case "flag": return facts.flags.includes(value as string);
      case "firstPageOfAct": return Boolean(facts.firstPageOfAct) === value;
      case "pageIs": return facts.page === value;
      case "runFighterJunior": return Boolean(facts.runFighterJunior) === value;
      case "all": return (value as Cond[]).every((inner) => conditionMet(inner, facts));
      case "any": return (value as Cond[]).some((inner) => conditionMet(inner, facts));
      // Fails closed: story-mode-check.mjs refuses unknown keys, so one here is unchecked data and gates nothing in.
      default: return false;
    }
  });
}
