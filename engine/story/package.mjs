// A Story Package (framework §2): plain JSON a writer delivers, already parsed, turned into an indexed, frozen form the
// chapter run reads. The raw shape is what scripts/lib/story-package-fs.mjs (Node) or the app's loader assembles from a
// package folder: { package, arcs[], chapters[{ chapter, script, board, events }], events: { acts, global }, perks,
// deskItems, dice, curses }. Framework-free; names no story ID.
import { scriptWithContinuations } from "./lines.mjs";

/**
 * The Living Dojo nodes a chapter files when won: a case (one board for a fighter's whole testimony) lists every node of
 * the fighter's campaign in `livingDojoNodes`; any other chapter files its one `livingDojoNode`, or none.
 */
export const livingDojoNodesOf = (chapter) => chapter?.livingDojoNodes ?? (chapter?.livingDojoNode ? [chapter.livingDojoNode] : []);

/** Landings that may deal an event instead of a small flat payout, so no space is dull (spaces.mjs). */
export const QUIET_LANDINGS = /* @__PURE__ */ Object.freeze(["storySeen", "storyLocked", "gateClosed", "witness", "door"]);

/** The engine's default numbers; a package may override any of them in package.json `rules`. */
export const DEFAULT_RULES = /* @__PURE__ */ Object.freeze({
  startingHp: 25, startingReceipts: 5, startingTray: ["d6", "d6"], nudgeCap: 3, rerolls: 1, pocketSlots: 1, spareUniforms: 1,
  offerRerolls: 1, deskItemCap: 5, winHealShareOfLost: 0.5,
  levels: [8, 20, 34, 50, 68, 88, 110],
  xp: { fight: 10, elite: 16, carbon: 8, boss: 0, lapBonus: 4, storyStop: 3, storySeen: 2, storyLocked: 1, witnessPass: 1, witness: 1, door: 1 },
  receipts: { fight: 4, elite: 6, carbon: 3, hazardToll: 1, treasure: 6 },
  heal: { start: 3, lapBonus: 3, dinner: 12 },
  training: { hpCost: 2, xp: 5 }, dummyXp: 6, hazard: { hp: 3, receipts: 3 },
  shop: { card: 5, deskItem: 8, heal: 4, healAmount: 8, remove: 4, copy: 6, cards: 2 },
  difficulties: ["student", "certified", "master"],
  // Quick-file (SM2-238): routine fights only, at these engine odds or better, for this share of the fight's XP (owner,
  // Dec 22: Story's Auto pays as by hand, so the whole of it).
  quickFile: { minOdds: 0.75, xpShare: 1 },
  scaling: { fight: 18, elite: 22, boss: 26, carbon: 16, perLevel: 1, perLap: 2 },
  rarityWeights: [
    { common: 60, uncommon: 28, rare: 10, legendary: 2 },
    { common: 45, uncommon: 35, rare: 15, legendary: 5 },
    { common: 35, uncommon: 38, rare: 20, legendary: 7 },
  ],
  pityAfter: 2,
  mix: { chapter: 0.5, act: 0.3, global: 0.2 },
  laps: { max: 3 },
  // What changes on the board at the start of every lap after the first (§3.5, SM2-225), on top of a chapter's own
  // `laps.mutations`. Each is announced only when it changed a space. A chapter opts out with `laps.defaultMutations: false`.
  lapMutations: [
    { label: "The shop has restocked", effects: [{ kind: "board.restock" }] },
    { label: "Fights you won are training mats now", effects: [{ kind: "board.transform", from: "bout", where: "won", tileKind: "training", all: true }] },
    { label: "A Carbon challenge waits where an event was", effects: [{ kind: "board.transform", from: "event", where: "visited", tileKind: "carbon" }] },
    { label: "A new notice is pinned up ahead", effects: [{ kind: "board.plant", tileKind: "event", ahead: [2, 8] }] },
    { label: "A door has been propped open", effects: [{ kind: "board.door", state: "open" }] },
  ],
  eventLandings: QUIET_LANDINGS,
  // What a lost chapter still pays (consolation.mjs): a share of its XP as a head start on the next try, a Spare
  // Uniform for that try when the boss was reached, a shard toward the next Gold Star (a few per chapter, until it is
  // cleared), and the chapter's Torn Page.
  consolation: { xpShare: 0.25, xpMax: 24, retryAfterBoss: 1, shardsPerStar: 3, shardsPerChapter: 2 },
});

// A package overrides single numbers (story-package-guide: `rules (number overrides)`), so a nested group such as
// `xp` keeps the defaults it does not name; arrays such as `levels` replace whole.
/** Rules with the package's overrides merged one level deep. */
export function mergeRules(overrides = {}) {
  const merged = { ...DEFAULT_RULES };
  for (const [key, value] of Object.entries(overrides)) {
    const base = DEFAULT_RULES[key];
    merged[key] = base && typeof base === "object" && !Array.isArray(base) && value && typeof value === "object" && !Array.isArray(value) ? { ...base, ...value } : value;
  }
  return merged;
}

/** A board's tiles by id and each tile's exits, in edge order. */
function indexBoard(board) {
  const tiles = new Map((board?.tiles ?? []).map((tile) => [tile.id, tile]));
  const exits = new Map([...tiles.keys()].map((id) => [id, []]));
  for (const [from, to] of board?.edges ?? []) exits.get(from)?.push(to);
  return { ...board, tiles, exits };
}

const byId = (list) => new Map((list ?? []).map((entry) => [entry.id, entry]));

/** Every event in a package with the pool it belongs to ("chapter:<id>", "act:<n>" or "global"). */
export function packageEvents(raw) {
  const pooled = [];
  // These pool names must match the ones the draw builds (events.mjs poolsFor, event-sets.mjs setPool).
  for (const entry of raw.chapters ?? []) for (const event of entry.events ?? []) pooled.push({ pool: `chapter:${entry.chapter.id}`, event });
  for (const [act, events] of Object.entries(raw.events?.acts ?? {})) for (const event of events) pooled.push({ pool: `act:${act}`, event });
  for (const event of raw.events?.global ?? []) pooled.push({ pool: "global", event });
  for (const [id, set] of Object.entries(raw.events?.sets ?? {})) for (const event of set.events ?? []) pooled.push({ pool: `set:${set.id ?? id}`, event });
  return pooled;
}

/** The indexed, frozen package a chapter run reads. Throws on a duplicate arc, chapter or event id. */
export function indexPackage(raw) {
  const meta = raw.package ?? {};
  const arcs = byId(raw.arcs);
  const chapters = new Map();
  for (const entry of raw.chapters ?? []) {
    const { chapter } = entry;
    if (chapters.has(chapter.id)) throw new Error(`Duplicate chapter ${chapter.id}`);
    // `playable`: the chapter has a board, loaded here or (`boardLater`, an app loading chapters on demand) not yet.
    chapters.set(chapter.id, { ...chapter, script: scriptWithContinuations(entry.script ?? { scenes: {} }), board: entry.board ? indexBoard(entry.board) : null, playable: Boolean(entry.board || entry.boardLater), ownEvents: (entry.events ?? []).map((event) => event.id) });
  }
  const events = new Map();
  const pools = new Map();
  for (const { pool, event } of packageEvents(raw)) {
    // Events are saved as seen and chained (`event.next`) by id alone, so an id is unique across every pool.
    if (events.has(event.id)) throw new Error(`Duplicate event ${event.id}`);
    events.set(event.id, { ...event, pool });
    pools.set(pool, [...(pools.get(pool) ?? []), event.id]);
  }
  const arcOfChapter = new Map();
  for (const arc of arcs.values()) for (const chapterId of arc.chapters ?? []) arcOfChapter.set(chapterId, arc.id);
  // Event sets (engine/story/event-sets.mjs): their switch, window, weight and mode; a set's perks join the perk list,
  // marked with the set so they are offered only while it is on.
  const sets = Object.entries(raw.events?.sets ?? {}).map(([file, set]) => ({ ...set, id: set.id ?? file }));
  const eventSets = new Map(sets.map((set) => [set.id, { id: set.id, label: set.label ?? set.id, tease: set.tease ?? null, enabled: set.enabled ?? true, window: set.window ?? null, weight: set.weight ?? 0.3, mode: set.mode ?? "add" }]));
  const setPerks = sets.flatMap((set) => (set.perks ?? []).map((perk) => ({ ...perk, set: set.id })));
  return deepFreeze({
    id: meta.id, title: meta.title, version: meta.version, schemaVersion: meta.schemaVersion, meta,
    rules: mergeRules(meta.rules), curses: meta.curses ?? {}, cardPools: meta.cardPools ?? {},
    arcs, chapters, events, pools, arcOfChapter,
    eventSets, perks: byId([...(raw.perks ?? []), ...setPerks]), deskItems: byId(raw.deskItems), dice: byId(raw.dice),
  });
}

// Every run and replay reads this one package; freezing it makes a stray write throw instead of leaking between runs.
function deepFreeze(value) {
  if (value instanceof Map) { for (const entry of value.values()) deepFreeze(entry); return Object.freeze(value); }
  if (value && typeof value === "object" && !Object.isFrozen(value)) { Object.freeze(value); for (const entry of Object.values(value)) deepFreeze(entry); }
  return value;
}

/** The fighter or speaker id a script's `speaker` names: a package alias resolves to its id, anything else is an id. */
export const resolveSpeaker = (pkg, speaker) => pkg.meta.aliases?.[speaker] ?? speaker;

/** A chapter's scene, following `variants` to the first whose condition holds (`met` is the condition test). */
export function resolveScene(chapter, sceneId, met) {
  let scene = chapter.script.scenes?.[sceneId];
  let id = sceneId;
  // A variant may name a scene with variants of its own; the cap ends a variant loop, which story:check refuses
  // (§2.4: no cycle without a choice in it), instead of hanging a run.
  for (let depth = 0; scene?.variants && depth < 8; depth += 1) {
    const variant = scene.variants.find((entry) => met(entry.when));
    if (!variant) return null;
    id = variant.scene;
    scene = chapter.script.scenes?.[id];
  }
  return scene ? { id, scene } : null;
}
