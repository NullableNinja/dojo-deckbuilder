// Fixtures for the Story Mode v2 engine tests: the demo package as the engine reads it, and a small hand-made package
// whose board puts every space kind in a known place, so each rule can be tested on its own.
import { indexPackage } from "../../engine/story/package.mjs";
import { loadCatalog, loadPackage } from "../../scripts/lib/story-package-fs.mjs";

export const CATALOG = loadCatalog(".");
export const demoRaw = () => loadPackage("act-one-invoices", ".");
export const demoEnv = () => ({ pkg: indexPackage(demoRaw()), catalog: CATALOG });
/**
 * The package with its staging taken off (engine/story/availability.mjs): every act and arc live, for tests of what later
 * acts do once they ship (hand-offs between acts, the hearing). What players can play today is tested on demoEnv.
 */
export function unstagedRaw() {
  const raw = demoRaw();
  const { actStatus, ...saga } = raw.package.saga; // eslint-disable-line no-unused-vars
  return { ...raw, package: { ...raw.package, saga } };
}
export const unstagedEnv = () => ({ pkg: indexPackage(unstagedRaw()), catalog: CATALOG });

/**
 * The demo package's Classic arc for tests of multi-chapter play: four chapters, coming soon. Cases replace Classic arcs
 * act by act and Act VI goes last, so an Act VI arc stays Classic longest. When this one becomes a case, change it here
 * only; tests/story/story-classic-fixture.test.mjs fails first and says so.
 */
const CLASSIC_NUMBER = "030";
export const CLASSIC = Object.freeze({
  arcId: `arc-${CLASSIC_NUMBER}`,
  number: CLASSIC_NUMBER,
  fighterId: `DDB-CHR-CORE-${CLASSIC_NUMBER}`,
  chapters: Object.freeze([1, 2, 3, 4].map((at) => `ch-${CLASSIC_NUMBER}-${at}`)),
});

const RING = ["start", "boss-gate", "event", "story", "bout", "shop", "rest", "treasure", "hazard", "witness", "training", "crossroads", "elite", "key", "event", "shortcut", "witness", "event", "story", "rest", "event", "treasure", "bout", "event"];
const WING = ["door", "witness", "event", "treasure"];

/** A 28-space test board: a ring of every kind, and a door-guarded wing from the crossroads (t11) back to t16. */
export function testRaw() {
  const tiles = RING.map((kind, index) => ({ id: `t${String(index).padStart(2, "0")}`, kind, x: (index * 4) % 100, y: 50 }));
  tiles[3].scene = "c1.open";
  tiles[18].scene = "c1.pre";
  tiles[9].objective = true;
  tiles[16].objective = true;
  tiles[13].sets = "run.key";
  tiles[15].exit = "w3";
  tiles[15].cost = 3;
  const wing = WING.map((kind, index) => ({ id: `w${index + 1}`, kind, x: 50, y: 20 + index * 10, wing: "archive" }));
  wing[0].opensWhen = { flag: "run.key" };
  const edges = tiles.map((tile, index) => [tile.id, tiles[(index + 1) % tiles.length].id]);
  edges.push(["t11", "w1"], ["w1", "w2"], ["w2", "w3"], ["w3", "w4"], ["w4", "t16"]);
  const line = (text) => ({ id: "b1", kind: "caption", delivery: "night_book", text });
  const choiceEvent = (id, extra = {}) => ({ id, title: id, rarity: "common", delivery: "memo", text: [{ delivery: "memo", text: "A test." }], options: [{ label: "Take 2 XP", effects: [{ kind: "xp", amount: 2 }] }, { label: "Walk away", walkAway: true }], ...extra });
  return {
    package: { id: "test-package", title: "Test", version: "1.0.0", schemaVersion: 1, curses: { inky: { label: "Inky", bout: { seat: "you", focus: -1 } } }, rules: {} },
    arcs: [{ id: "arc-test", title: "Test arc", protagonistId: "DDB-CHR-CORE-001", protagonistTags: ["domestic"], act: "I", chapters: ["c1", "c2", "c3", "c4"], rewards: { onComplete: [{ kind: "forgeMaterial", id: "gold-star", amount: 6, for: "protagonist" }] } }],
    chapters: [
      {
        chapter: {
          id: "c1", title: "Test chapter", livingDojoNode: "001-chapter-1",
          objective: { kind: "collect", count: 2, label: "Two witnesses", reward: [{ kind: "xp", amount: 5 }] },
          laps: { max: 3, gateOpens: { allOf: [{ storyStopsSeen: "all" }, { lapsDone: 2 }] } },
          storyStops: [{ scene: "c1.open", opensOnLap: 1 }, { scene: "c1.pre", opensOnLap: 2 }],
          bouts: { fights: { count: 2, opponents: ["DDB-CHR-CORE-012"], difficulty: "student" }, elite: { opponentId: "DDB-CHR-CORE-006", difficultySteps: 1 }, boss: { opponentId: "DDB-CHR-CORE-014", scene: "c1.vs", onWin: "c1.won" } },
          events: { act: "I" }, rewards: { firstClear: [{ kind: "forgeMaterial", id: "gold-star", amount: 2, for: "protagonist" }] },
        },
        script: { scenes: {
          "c1.open": { beats: [line("Open."), { id: "c", kind: "choice", prompt: "Which?", options: [{ label: "A", effects: [{ kind: "flag.set", flag: "arc.a" }] }, { label: "B", effects: [{ kind: "xp", amount: 1 }], goto: "c1.b" }] }] },
          "c1.b": { beats: [line("B.")] }, "c1.pre": { beats: [line("Pre.")] }, "c1.vs": { beats: [line("VS.")] }, "c1.won": { beats: [line("Won.")] },
        } },
        board: { id: "test-board", topology: "hand", start: "t00", bossGate: "t01", tiles: [...tiles, ...wing], edges },
        events: [choiceEvent("c1-e1"), choiceEvent("c1-e2", { next: [{ event: "c1-e3", delay: { laps: 0 } }] }), choiceEvent("c1-e3", { chainOnly: true })],
      },
      ...["c2", "c3", "c4"].map((id) => ({ chapter: { id, title: id, status: "planned" } })),
    ],
    events: { acts: {}, global: [choiceEvent("g1"), choiceEvent("g2"), choiceEvent("g3")] },
    perks: [
      { id: "p-hp", name: "HP", effects: [{ kind: "maxHp", amount: 2 }], stacks: true },
      { id: "p-focus", name: "Focus", effects: [{ kind: "modifier", stat: "boutFocus", amount: 1 }] },
      { id: "p-deck", name: "Deck", effects: [{ kind: "card.remove" }], stacks: true },
      { id: "p-dice", name: "Dice", board: true, effects: [{ kind: "dice.add", die: "slow" }] },
      { id: "p-nudge", name: "Nudge", board: true, effects: [{ kind: "token.add", token: "nudge" }], stacks: true },
    ],
    deskItems: [{ id: "d-1", name: "One", effects: [{ kind: "maxHp", amount: 1 }] }, { id: "d-2", name: "Two", effects: [{ kind: "modifier", stat: "boutFocus", amount: 1 }] }],
    dice: [{ id: "slow", name: "Slow", faces: [1, 1, 2, 2, 3, 3] }, { id: "wheel", name: "Wheel", type: "wheel", segments: [{ label: "Event", weight: 1, move: { to: { nearest: "event" } } }] }],
  };
}

export const testEnv = (raw = testRaw()) => ({ pkg: indexPackage(raw), catalog: CATALOG });
