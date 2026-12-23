// Builds the demo Story Package `act-one-invoices` from the existing story data, so the v1 script is the source and
// nothing is retyped (framework §2.1): the campaign scripts are cut into chapters of scenes (lines over 140 characters
// split at sentence breaks), each chapter gets its board, and the act's v1 incidents and encounters become the act's
// event pool. Files a writer or designer edits by hand (the chapters' events.json, the global pool, perks, Desk Items,
// dice, and every file of an authored case arc) are never overwritten.
//   node scripts/story/story-import.mjs            writes the generated files
//   node scripts/story/story-import.mjs --check    exits 1 when a generated file is out of date
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { DEMO as HAND_PLAN } from "./story-demo-plan.mjs";
import { classicArcs, hearingArc } from "./story-classic-plan.mjs";
import { boardWithCopy, chapterWithCopy, scriptWithCopy } from "./story-copy.mjs";
import { boardLayout, readBoardDesigns } from "./story-board-layout.mjs";
import storyCopy from "./story-v03-copy.json" with { type: "json" };
import story05Copy from "./story-v05-copy.json" with { type: "json" };
import directorCopy from "./story-director-copy.json" with { type: "json" };
import classicLocations from "./story-classic-locations.json" with { type: "json" };
import { splitLine } from "../../engine/story/lines.mjs";
export { splitLine };

const ROOT = process.cwd();
const OUT = join(ROOT, "content/story/packages", HAND_PLAN.package.id);
const STORY = JSON.parse(readFileSync(join(ROOT, "content/story/story-mode.json"), "utf8"));

const campaign = (id) => JSON.parse(readFileSync(join(ROOT, "content/story/campaigns", `${id}.json`), "utf8"));

// The hand-made arcs (Parry's and Bento's), then every other fighter's arc built from the Classic boards' data
// (scripts/story/story-classic-plan.mjs): every act, in the Classic boards' order.
const livingDojo = (id) => JSON.parse(readFileSync(join(ROOT, "app/data/living-dojo/fighters", `${id}.json`), "utf8"));
const CLASSIC = classicArcs(STORY, {
  planned: new Map(HAND_PLAN.arcs.map((arc) => [arc.file.protagonistId, arc.id])),
  titleOf: (fighterId, node) => livingDojo(fighterId).campaign?.nodes?.find((entry) => entry.id === node)?.title ?? null,
  locationOf: (arcId) => {
    const location = classicLocations[arcId];
    if (!location) throw new Error(`Missing board location for ${arcId}`);
    return location;
  },
  titleCardFor: (number, node) => (existsSync(join(ROOT, "app/assets/story/campaigns", number, `${node}.webp`)) ? `campaigns/${number}/${node}` : null),
});
const HEARING = hearingArc(STORY, {
  planned: new Map(HAND_PLAN.arcs.map((arc) => [arc.file.protagonistId, arc.id])),
  backdrop: classicLocations["arc-hearing"],
  splitLine,
});
const ARCS = [...HAND_PLAN.arcs, ...CLASSIC, ...(HEARING ? [HEARING] : [])];
const DEMO = {
  ...HAND_PLAN,
  package: { ...HAND_PLAN.package, saga: { ...HAND_PLAN.package.saga, acts: STORY.acts.map((act) => act.id), arcs: ARCS.map((arc) => arc.id), actStatus: Object.fromEntries(STORY.acts.map((act) => [act.id, HAND_PLAN.package.saga.actStatus?.[act.id] ?? "coming-soon"])) } },
  acts: STORY.acts.map((act) => act.id),
  arcs: ARCS,
};

// ---------- Script: v1 boxes into beats ----------

/** Splits text into pieces of at most `limit` characters, at sentence breaks first, then at word breaks. */
const BEAT_KIND = { narration: "caption", dialogue: "line", action: "action" };

/** v1 boxes as beats: narration a caption, dialogue a line, action a stage direction; long text continues in more beats. */
function beatsFrom(boxes, prefix) {
  let count = 0;
  return boxes.flatMap((box) => splitLine(box.text).map((text) => {
    count += 1;
    const beat = { id: `${prefix}${count}`, kind: BEAT_KIND[box.kind] ?? "caption", text };
    if (box.kind === "narration") beat.delivery = box.delivery ?? "night_book";
    if (box.kind === "dialogue") beat.speaker = box.speakerId;
    return beat;
  }));
}

function scene(backdrop, cast, boxes, legacyIds = [], extra = {}) {
  return { backdrop, legacyIds, cast: cast.map((id, index) => ({ id, side: index ? "left" : "right" })), beats: beatsFrom(boxes, "b"), ...extra };
}

/** A chapter's scenes, cut from its source boxes: open, mid and pre-boss stops, the VS card, and the boss's win and loss. */
function chapterScript(spec, source) {
  const { id, backdrop, cast } = spec;
  const lead = source.lead ?? [];
  const pre = source.preMatch;
  const cut = (from, to) => pre.slice(from, to);
  const third = Math.max(1, Math.floor((pre.length - 1) / 3));
  const scenes = {
    [`${id}.open`]: scene(backdrop, cast, [...lead, ...cut(0, third)], source.legacy?.open ?? []),
    [`${id}.mid`]: scene(backdrop, cast, cut(third, third * 2), []),
    [`${id}.pre-boss`]: scene(backdrop, cast, cut(third * 2, pre.length - 1), []),
    [`${id}.vs`]: scene(backdrop, cast, cut(pre.length - 1, pre.length), source.legacy?.vs ?? []),
    [`${id}.won`]: scene(backdrop, cast, source.victory, source.legacy?.won ?? []),
    [`${id}.lost`]: scene(backdrop, cast, source.defeat, source.legacy?.lost ?? []),
  };
  for (const [sceneId, extra] of Object.entries(spec.choices ?? {})) scenes[sceneId].beats.push(extra);
  // Scenes the plan writes itself (a hand-off's perspective switch), not cut from a v1 script.
  for (const [sceneId, written] of Object.entries(spec.scenes ?? {})) scenes[sceneId] = scene(written.backdrop ?? backdrop, written.cast ?? cast, written.boxes, [], written.extra ?? {});
  return { scenes };
}

/** The boxes a chapter is cut from: a v1 campaign chapter, or (for an arc's 4th chapter) its ending and post-credits. */
function sourceFor(spec) {
  const script = campaign(spec.campaign);
  if (spec.node) {
    const chapter = script.chapters[spec.node];
    const legacy = { open: [`${spec.node}:preMatch`], won: [`${spec.node}:victory`], lost: [`${spec.node}:defeat`] };
    return { lead: spec.withOpening ? script.opening : [], preMatch: chapter.preMatch, victory: chapter.victory, defeat: chapter.defeat, legacy };
  }
  const ending = script.ending;
  return { lead: [], preMatch: ending, victory: script.postCredits, defeat: spec.defeat, legacy: {} };
}

// ---------- Boards ----------
// A board plan is a ring of tokens (the main loop: the Front Desk, the gate and the story stops are on it, so they are on
// every way round) plus wings that leave the ring and rejoin it. The shape (`topology`, §3.1) decides how the ring is
// drawn and where the wings bow: positions are presentation only (percentages over a portrait board), the rules read the
// spaces and edges. On a 390 x 844 phone the board is about 330 x 500 px: one percent across is 3.3 px, one percent down
// is 5 px, and spaces are 44 px buttons, so every layout keeps them at least that far apart (tests/saga-board.test.mjs).
const PHONE_PX = { x: 3.3, y: 5 };
const BOWS = [0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9];
const SAMPLES = 200;
const round1 = (value) => Math.round(value * 10) / 10;
const phoneGap = (a, b) => Math.hypot((a.x - b.x) * PHONE_PX.x, (a.y - b.y) * PHONE_PX.y);
const point = ([x, y]) => ({ x, y });

/** `count` points evenly spaced by phone length along a closed path through `corners`, the first on its first corner. */
function alongLoop(corners, count) {
  const points = corners.map(point);
  const legs = points.map((from, index) => ({ from, to: points[(index + 1) % points.length] }));
  const lengths = legs.map((leg) => phoneGap(leg.from, leg.to));
  const total = lengths.reduce((sum, length) => sum + length, 0);
  return Array.from({ length: count }, (_, index) => {
    let distance = (total * index) / count;
    for (const [at, leg] of legs.entries()) {
      if (distance <= lengths[at]) { const t = distance / lengths[at]; return { x: round1(leg.from.x + (leg.to.x - leg.from.x) * t), y: round1(leg.from.y + (leg.to.y - leg.from.y) * t) }; }
      distance -= lengths[at];
    }
    return points[0];
  });
}

/** A smooth closed curve, sampled finely, as corners for alongLoop. */
const curve = (at, samples = 240) => Array.from({ length: samples }, (_, index) => at((index / samples) * 2 * Math.PI));

/**
 * Ring layouts by shape, each from the Front Desk (the first token, bottom middle) round. A rounded rectangle for a ring
 * with wings; a hexagon for a hub with spokes; a figure-8 whose lower lobe climbs to the hub at the middle, goes round
 * the upper lobe and comes back down past the hub; a tall box that a wing crosses at the middle, making two loops; and a
 * ladder of switchbacks climbing the board with a return lane down its left edge.
 */
const RING_LAYOUTS = {
  "ring-wings": (count) => alongLoop([[50, 91], [12, 91], [12, 9], [88, 9], [88, 91]], count),
  "hub-spokes": (count) => alongLoop([[50, 91], [14, 91], [8, 50], [14, 9], [86, 9], [92, 50], [86, 91]], count),
  "figure-8": (count) => alongLoop([[50, 93], [24, 92], [7, 82], [8, 65], [26, 54], [50, 46], [36, 38], [18, 32], [8, 21], [18, 9], [38, 5], [62, 5], [82, 9], [92, 21], [82, 32], [64, 38], [74, 54], [92, 65], [93, 82], [76, 92]], count),
  "two-loops": (count) => alongLoop([[50, 93], [16, 93], [8, 85], [8, 15], [16, 6], [84, 6], [92, 15], [92, 85], [84, 93]], count),
  switchback: (count) => alongLoop([[50, 92], [90, 92], [90, 64], [30, 64], [30, 37], [90, 37], [90, 10], [10, 10], [10, 92]], count),
};

/** `count` points evenly spaced by phone length along an open path, excluding its two ends. */
function alongPath(corners, count) {
  const legs = corners.slice(1).map((to, index) => ({ from: point(corners[index]), to: point(to) }));
  const lengths = legs.map((leg) => phoneGap(leg.from, leg.to));
  const total = lengths.reduce((sum, length) => sum + length, 0);
  return Array.from({ length: count }, (_, index) => {
    let distance = (total * (index + 1)) / (count + 1);
    for (const [at, leg] of legs.entries()) {
      if (distance <= lengths[at]) { const t = distance / lengths[at]; return { x: round1(leg.from.x + (leg.to.x - leg.from.x) * t), y: round1(leg.from.y + (leg.to.y - leg.from.y) * t) }; }
      distance -= lengths[at];
    }
    return point(corners.at(-1));
  });
}

/** `count` points evenly spaced (by length on the phone) along a quadratic curve, excluding its ends. */
function alongCurve(from, control, to, count) {
  const at = (t) => ({ x: (1 - t) ** 2 * from.x + 2 * (1 - t) * t * control.x + t ** 2 * to.x, y: (1 - t) ** 2 * from.y + 2 * (1 - t) * t * control.y + t ** 2 * to.y });
  const samples = Array.from({ length: SAMPLES + 1 }, (_, index) => at(index / SAMPLES));
  const lengths = [0];
  for (let index = 1; index <= SAMPLES; index += 1) lengths.push(lengths[index - 1] + phoneGap(samples[index], samples[index - 1]));
  const total = lengths[SAMPLES];
  return Array.from({ length: count }, (_, index) => {
    const goal = (total * (index + 1)) / (count + 1);
    const sample = samples[lengths.findIndex((length) => length >= goal)];
    return { x: round1(sample.x), y: round1(sample.y) };
  });
}

/**
 * Where a wing's spaces go: a curve from the ring space it leaves to the one it rejoins, bowed toward `toward` (the
 * board's middle unless the plan says otherwise); of a few depths of bow, the one that leaves the most room between
 * its spaces and every space already placed.
 */
function wingPoints(from, to, count, placed, toward = [50, 50]) {
  const middle = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
  const room = (points) => Math.min(...points.flatMap((spot, index) => [...placed, from, to, ...points.slice(0, index)].map((other) => phoneGap(spot, other))));
  const options = BOWS.map((bow) => alongCurve(from, { x: middle.x + (toward[0] - middle.x) * bow * 2, y: middle.y + (toward[1] - middle.y) * bow * 2 }, to, count));
  return options.reduce((best, points) => (room(points) > room(best) ? points : best));
}

/**
 * A token in a board plan: `kind`, `kind*` (an objective space), `kind^` (it also deals an event when the peg passes it),
 * `story:open`, `key:<flag>`, `door:<flag>`, `shortcut><tile>`, `bout@<Catalog ID>` (a fight pinned to that opponent),
 * and `start!` (an exact landing on the Front Desk moves the objective on).
 */
function tileFrom(token, id, spec, extra = {}) {
  const objective = token.includes("*");
  const dealsOnPass = token.includes("^");
  const exactGoal = token.includes("!");
  const bare = token.replace(/[*^!]/g, "");
  const [kind, arg] = bare.split(/[:>@]/);
  const tile = { id, kind, ...extra };
  if (objective) tile.objective = true;
  if (exactGoal) tile.exact = { effects: [{ kind: "objective.progress" }] };
  if (dealsOnPass) { tile.label = spec.noticeboard ?? "Noticeboard"; tile.passing = [{ kind: "event.draw" }]; }
  if (kind === "story") tile.scene = `${spec.id}.${arg}`;
  if (kind === "key") tile.sets = arg;
  if (kind === "shortcut") { tile.exit = arg; tile.cost = 3; tile.label = "Pneumatic tube"; }
  if (kind === "door") tile.opensWhen = { flag: arg };
  if (kind === "hazard") tile.label = spec.hazardLabel ?? "Wet floor";
  if (kind === "bout" && arg) { tile.bout = { opponentId: arg }; tile.label = spec.pinnedLabel ?? "Grudge match"; }
  return tile;
}

function boardFor(spec) {
  const { ring, wings, topology } = spec.board;
  const ringAt = RING_LAYOUTS[topology](ring.length);
  const tiles = ring.map((token, index) => tileFrom(token, `t${String(index).padStart(2, "0")}`, spec, ringAt[index]));
  const edges = ring.map((_, index) => [tiles[index].id, tiles[(index + 1) % ring.length].id]);
  const wingsOut = {};
  wings.forEach((wing, wingIndex) => {
    const from = tiles[wing.at];
    const to = tiles[wing.rejoin];
    const letter = String.fromCharCode(97 + wingIndex);
    // A wing with `via` runs along the path the plan draws (a lobe, a rung); otherwise it bows into the board.
    const spots = wing.via ? alongPath([[from.x, from.y], ...wing.via, [to.x, to.y]], wing.tiles.length) : wingPoints(from, to, wing.tiles.length, tiles, wing.toward);
    const wingTiles = spots.map(({ x, y }, index) => tileFrom(wing.tiles[index], `${letter}${index + 1}`, spec, { x, y, wing: wing.theme }));
    tiles.push(...wingTiles);
    edges.push([from.id, wingTiles[0].id], ...wingTiles.slice(1).map((tile, index) => [wingTiles[index].id, tile.id]), [wingTiles.at(-1).id, to.id]);
    wingsOut[wing.theme] = { theme: wing.theme, label: wing.label };
  });
  return { id: `${spec.id}-board`, topology, art: `boards/${spec.id}`, start: tiles[0].id, bossGate: tiles[1].id, tiles, wings: wingsOut, edges };
}

// ---------- Chapters, arcs, the act pool ----------

function chapterFile(spec, arc) {
  if (spec.status === "planned") return { id: spec.id, title: spec.title, status: "planned", tease: spec.tease, livingDojoNode: spec.node ?? null };
  const stops = [{ scene: `${spec.id}.open`, opensOnLap: 1 }, { scene: `${spec.id}.mid`, opensOnLap: 1 }, { scene: `${spec.id}.pre-boss`, opensOnLap: 2 }];
  // Existing run logs from Classic chapters replay with their original weights. New runs can sample a writer's local pool.
  const hasLocalEvents = spec.generated && existsSync(join(OUT, "chapters", spec.id, "events.json"));
  const events = spec.generated
    ? { act: arc.act, mix: { chapter: 0, act: 0.5, global: 0.5 }, ...(hasLocalEvents ? { file: "events.json", newRunMix: { chapter: 0.25, act: 0.35, global: 0.4 } } : {}) }
    : { file: "events.json", act: arc.act, mix: { chapter: 0.5, act: 0.2, global: 0.3 } };
  return {
    id: spec.id, title: spec.title, ...(spec.generated ? { source: "classic" } : {}), livingDojoNode: spec.node ?? null, canonId: spec.canonId ?? spec.id, location: spec.backdrop,
    titleCard: spec.titleCard ?? null, board: { topology: spec.board.topology, file: "board.json" },
    objective: { kind: spec.objective.kind ?? "collect", count: spec.objective.count, label: spec.objective.label, reward: spec.objective.reward },
    laps: { max: 3, gateOpens: { allOf: [{ storyStopsSeen: "all" }, { lapsDone: 2 }] }, mutations: spec.mutations ?? [] },
    storyStops: stops,
    bouts: {
      fights: { count: 2, opponents: spec.fights, difficulty: arc.difficulty },
      elite: { opponentId: spec.elite, ...(spec.eliteBoss ?? {}), ...(spec.eliteDifficulty ? { difficulty: spec.eliteDifficulty } : { difficultySteps: 1 }) },
      boss: { opponentId: spec.boss, ...(spec.bossBoss ?? {}), ...(spec.bossDifficulty ? { difficulty: spec.bossDifficulty } : {}), scene: `${spec.id}.vs`, onWin: `${spec.id}.won`, onLoss: `${spec.id}.lost` },
      carbons: spec.fights,
    },
    events,
    rewards: { firstClear: [{ kind: "forgeMaterial", id: "gold-star", amount: spec.retells?.length ? 3 : 2, for: "protagonist" }] },
    consolation: spec.tornPage ? { tornPage: spec.tornPage } : {},
    worldChanges: spec.worldChanges ?? [], retells: spec.retells ?? [],
  };
}

const V1_EFFECT = {
  hp: (amount) => [{ kind: "hp", amount }], maxHp: (amount) => [{ kind: "maxHp", amount }], focus: (amount) => [{ kind: "focus", amount }],
  move: (steps) => [{ kind: "move", steps }], bout: () => [{ kind: "bout.now", bout: "carbon" }],
  witnessGratitude: () => [{ kind: "xp", amount: 2 }, { kind: "flag.set", flag: "arc.witness-gratitude" }], deskItem: (id) => [{ kind: "deskItem.add", id }],
};
const v1Effects = (effects = {}) => Object.entries(effects).flatMap(([key, value]) => V1_EFFECT[key]?.(value) ?? []);
const V1_DELIVERY = { night_book: "night_book", minutes: "minutes", transcript: "memo", stage_direction: "narrator_caption", spoken: "cast" };
/**
 * v1 filed every encounter under the Night Book; v2 gives each encounter the voice of what it is (an invoice is read off
 * the receipt itself, a meal or a bell is heard), so the Night Receptionist keeps her voice for her own entries.
 */
const ENCOUNTER_VOICE = { "carbon-bout": "receipt", heal: "overheard", move: "overheard" };
/**
 * A stage direction in v1 was the board describing what happens; v2 gives it the voice of the thing too (an incident's
 * paperwork is a memo, a scene is overheard, a loaned card comes with its receipt), so no pool reads as one caption.
 */
const DIRECTION_VOICE = { ...ENCOUNTER_VOICE, scene: "overheard", loaner: "receipt" };
/** An incident's paperwork, in turn by its place in the act: a memo, a sticky note, the minutes. */
const PAPERWORK = ["memo", "sticky_note", "minutes"];
const voiceOf = (entry, box, index = 0) => (box.delivery === "night_book" && ENCOUNTER_VOICE[entry.kind])
  || (box.delivery === "stage_direction" && (DIRECTION_VOICE[entry.kind] ?? PAPERWORK[index % PAPERWORK.length])) || V1_DELIVERY[box.delivery] || "night_book";
const walkAway = { label: "Walk away", walkAway: true };

/** v1's incidents and encounters of an act as its event pool (gates become `chapterWon` where the package has the node). */
function actPool(act, chapters) {
  const chapterOfNode = new Map(chapters.filter((spec) => spec.node).map((spec) => [spec.node, spec.id]));
  const ENCOUNTER_OPTIONS = {
    "carbon-bout": () => [{ label: "Contest the invoice", effects: [{ kind: "bout.now", bout: "carbon" }] }],
    heal: (entry) => [{ label: "Take the meal", effects: v1Effects(entry.effects) }],
    move: (entry) => [{ label: "Go now", effects: v1Effects(entry.effects) }],
    scene: () => [{ label: "Take a note", effects: [{ kind: "xp", amount: 2 }, { kind: "board.reveal", ahead: 6 }] }],
    // A Classic loaner (a card lent for the act) is a pick of three from the Market, kept for the run.
    loaner: () => [{ label: "Take a card", effects: [{ kind: "card.add", pool: "market", offer: 3 }] }],
  };
  const items = [...STORY.incidents, ...STORY.encounters].filter((entry) => entry.act === act);
  return items.map((entry, index) => {
    const options = entry.choices ? entry.choices.map((choice) => ({ label: choice.label, effects: v1Effects(choice.effects) })) : ENCOUNTER_OPTIONS[entry.kind](entry);
    const event = {
      id: `act-${act.toLowerCase()}-${entry.id}`, title: entry.title, rarity: entry.choices ? "uncommon" : "common", kind: entry.choices ? "choice" : entry.kind === "carbon-bout" ? "bout" : "choice",
      tags: ["act", "invoices"], canonEvent: entry.eventId, delivery: voiceOf(entry, entry.text[0], index),
      text: entry.text.flatMap((box) => splitLine(box.text).map((text) => ({ delivery: voiceOf(entry, box, index), text }))), options: [...options, walkAway],
    };
    const gate = chapterOfNode.get(entry.availableAfter);
    if (gate) event.requires = { chapterWon: gate };
    return event;
  });
}

// ---------- Writing ----------

/** The events a writer added by hand to a generated pool (marked `"source": "writer"`): kept, after the generated ones. */
function writerEvents(path) {
  const target = join(OUT, path);
  return existsSync(target) ? JSON.parse(readFileSync(target, "utf8")).filter((event) => event.source === "writer") : [];
}

function files() {
  const out = new Map();
  const designs = readBoardDesigns(ROOT);
  const unplacedCopy = new Set([...Object.keys(story05Copy), ...Object.keys(directorCopy)]);
  const put = (path, value) => out.set(path, `${JSON.stringify(value, null, 2)}\n`);
  const curses = Object.fromEntries(Object.entries(DEMO.package.curses).map(([id, curse]) => [
    id, { ...curse, ...storyCopy.curses?.[id] },
  ]));
  put("package.json", { ...DEMO.package, curses });
  const arcIndex = [];
  for (const arc of DEMO.arcs) {
    // A case (docs/story/rebuild-2026-12.md) is written by hand: its arc and chapter files are the writer's, never generated.
    // Its board design stays for the board renderer (scripts/story/render-story-boards.py).
    if (arc.authored) {
      const file = JSON.parse(readFileSync(join(OUT, "arcs", `${arc.id}.json`), "utf8"));
      arcIndex.push(file);
      for (const chapterId of file.chapters) designs.delete(chapterId);
      continue;
    }
    arcIndex.push({ ...arc.file, ...storyCopy.arcs?.[arc.id] });
    put(`arcs/${arc.id}.json`, { ...arc.file, ...storyCopy.arcs?.[arc.id] });
    for (const chapter of arc.chapters) {
      const copy = storyCopy.chapters?.[chapter.id];
      const spec = chapterWithCopy(chapter, copy);
      put(`chapters/${spec.id}/chapter.json`, chapterFile(spec, arc));
      if (spec.status === "planned") continue;
      // A chapter the plan writes in full (the hearing) brings its own scenes; the others are cut from a Classic script.
      const script = spec.script ? { scenes: spec.script } : chapterScript(spec, sourceFor(spec));
      const previous = scriptWithCopy(scriptWithCopy(script, copy?.scenes), story05Copy[spec.id]);
      put(`chapters/${spec.id}/script.json`, scriptWithCopy(previous, directorCopy[spec.id]));
      unplacedCopy.delete(spec.id);
      const design = designs.get(spec.id);
      if (!design) throw new Error(`Missing board design for ${spec.id}`);
      designs.delete(spec.id);
      // A hand-authored board (`topology: "hand"`) is the designer's file: never generated, never overwritten.
      if (spec.board.topology !== "hand") {
        put(`chapters/${spec.id}/board.json`, boardLayout(boardWithCopy(boardFor(spec), copy), spec.id, design));
      }
    }
  }
  if (unplacedCopy.size) throw new Error(`Story copy names unknown playable chapters: ${[...unplacedCopy].join(", ")}`);
  if (designs.size) throw new Error(`Unused board designs: ${[...designs.keys()].join(", ")}`);
  // The few fields Home's first paint reads to gate Story (app/story/story-live.ts), so the arc files stay in Story's chunks.
  put("arc-index.json", arcIndex.map(({ id, protagonistId, act, status }) => ({ id, protagonistId, act, status })).sort((a, b) => a.id.localeCompare(b.id)));
  for (const act of DEMO.acts) put(`events/act-${act}.json`, [...actPool(act, DEMO.arcs.flatMap((arc) => arc.chapters ?? [])), ...writerEvents(`events/act-${act}.json`)]);
  return out;
}

/** Writes (or, with `check`, compares) every generated file; returns how many were out of date. */
export function writeDemoPackage({ check = false } = {}) {
  let stale = 0;
  for (const [path, text] of files()) {
    const target = join(OUT, path);
    const current = existsSync(target) ? readFileSync(target, "utf8") : null;
    if (current === text) continue;
    stale += 1;
    if (check) { console.log(`stale ${path}`); continue; }
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, text);
    console.log(`wrote ${path}`);
  }
  if (!stale) console.log(`${DEMO.package.id}: generated files are up to date.`);
  return stale;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const check = process.argv.includes("--check");
  if (writeDemoPackage({ check }) && check) process.exitCode = 1;
}
