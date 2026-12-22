// Writes content/story/schema/story-package.schema.json (JSON Schema, draft 2020-12) for the Story Package files, with
// every enum taken from the engine's own lists, so the schema a writer's tools read and the rules the engine applies
// never drift apart (tests/story/story-package.test.mjs compares them).
//   node scripts/story/story-schema.mjs [--check]
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { CONDITION_KEYS } from "../../engine/story/conditions.mjs";
import { CARD_DESTINATIONS, EFFECT_KINDS, IOU_DUE, MODIFIERS, TOKENS } from "../../engine/story/effects.mjs";
import { SPACE_KINDS, TRANSFORM_WHERE } from "../../engine/story/board.mjs";
import { DELIVERIES, EVENT_KINDS, RARITIES } from "../../engine/story/events.mjs";
import { REWARD_KINDS } from "../../engine/story/saga.mjs";
import { BEAT_KINDS, LIMITS, VISUAL_CUES } from "../../engine/story/package-check.mjs";
import { PERK_RARITIES } from "../../engine/story/growth.mjs";
import { QUIET_LANDINGS } from "../../engine/story/package.mjs";
import { OBJECTIVE_KINDS } from "../../engine/story/objectives.mjs";

export const SCHEMA_PATH = "content/story/schema/story-package.schema.json";
const ref = (name) => ({ $ref: `#/$defs/${name}` });
const list = (items) => ({ type: "array", items });
const id = { type: "string", minLength: 1 };
const cue = { type: "object", properties: { music: { type: ["string", "null"] }, sting: { type: ["string", "null"] }, sfx: { type: ["string", "null"] } }, additionalProperties: false };
const stageCue = { ...cue, properties: { ...cue.properties, visual: { enum: [...VISUAL_CUES] } } };
const eventWeight = { type: "number", minimum: 0 };
const share = { type: "number", minimum: 0, maximum: 1 };
const kindFloors = { type: "object", additionalProperties: false, properties: Object.fromEntries(["fight", "carbon", "elite", "boss"].map((kind) => [kind, { type: "object", additionalProperties: false, properties: { mean: share, min: share } }])) };
/** Story Auto's real-engine floors (npm run story:auto-floor): each kind's chapter average and per-bout minimum, with an act's stricter ones. */
const AUTO_FLOORS = { ...kindFloors, properties: { ...kindFloors.properties, byAct: { type: "object", additionalProperties: kindFloors } }, description: "Story Auto's real-engine win floors per bout kind: `mean` (the chapter's average) and `min` (every bout), with `byAct` laying an act's stricter floors over them. Checked by npm run story:auto-floor." };
const newRunMix = {
  description: "Pool weights snapshotted at chapter start. Earlier runs retain the base mix.",
  type: "object", required: ["chapter", "act", "global"],
  properties: { chapter: eventWeight, act: eventWeight, global: eventWeight }, additionalProperties: false,
};

export function storySchema() {
  return {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    $id: "https://dojo-deckbuilder.local/schema/story-package.schema.json",
    title: "Story Package files (Story Mode v2)",
    description: "One schema for every file in content/story/packages/<id>/. Pick the file's shape with its $defs entry: package, arc, chapter, script, board, events, perks, deskItems, dice. npm run story:check checks everything here and more (references, graphs, fairness).",
    $defs: {
      condition: { type: "object", propertyNames: { enum: [...CONDITION_KEYS] } },
      effect: {
        type: "object", required: ["kind"],
        properties: {
          kind: { enum: [...EFFECT_KINDS] }, amount: { oneOf: [{ type: "number" }, { const: "full" }] }, cardId: id, pool: id, count: { type: "integer", minimum: 1 }, offer: { type: "integer", minimum: 1 },
          to: { oneOf: [{ enum: [...CARD_DESTINATIONS] }, { type: "object", properties: { nearest: { enum: [...SPACE_KINDS] } } }] }, id, token: { enum: [...TOKENS] }, stat: { enum: [...MODIFIERS] },
          die: id, steps: { type: "integer", minimum: 1 }, range: { type: "array", items: { type: "integer" }, minItems: 2, maxItems: 2 }, tileKind: { enum: [...SPACE_KINDS] }, from: { enum: [...SPACE_KINDS] }, where: { enum: [...TRANSFORM_WHERE] }, ahead: {}, within: { type: "integer" },
          state: { type: "string" }, nearest: { enum: [...SPACE_KINDS] }, all: { type: "boolean" }, seat: { enum: ["you", "opponent"] }, hp: { type: "number" }, focus: { type: "number" },
          bout: { enum: ["fight", "elite", "boss", "carbon"] }, opponentId: id, label: { type: "string" }, dueAt: { enum: [...IOU_DUE] }, effects: list(ref("effect")),
          flag: { type: "string", pattern: "^(run|arc|world)\\." }, event: id, delay: { type: "object" }, curse: id, if: ref("condition"), liability: { type: "boolean" }, tag: { type: "string" },
        },
      },
      reward: { type: "object", required: ["kind"], properties: { kind: { enum: [...REWARD_KINDS] }, id, amount: { type: "integer", minimum: 1 }, for: { type: "string" } } },
      option: {
        type: "object", required: ["label"],
        properties: { label: { type: "string" }, requires: ref("condition"), effects: list(ref("effect")), walkAway: { type: "boolean" }, gamble: list({ type: "object", required: ["weight"], properties: { weight: { type: "number", exclusiveMinimum: 0 }, label: { type: "string" }, effects: list(ref("effect")) } }), then: { type: "object", properties: { title: { type: "string" }, text: list(ref("textBox")), options: list(ref("option")) } } },
      },
      textBox: { type: "object", required: ["text"], properties: { delivery: { enum: [...DELIVERIES] }, text: { type: "string", maxLength: LIMITS.line } } },
      event: {
        type: "object", required: ["id", "title", "delivery", "text", "options"],
        properties: { id, title: { type: "string" }, rarity: { enum: [...RARITIES] }, kind: { enum: [...EVENT_KINDS] }, tags: list({ type: "string" }), art: { type: "string" }, delivery: { enum: [...DELIVERIES] }, text: list(ref("textBox")), requires: ref("condition"), replayOnly: { type: "boolean" }, chainOnly: { type: "boolean" }, canonEvent: { type: "string" }, options: list(ref("option")), next: list({ type: "object", required: ["event"], properties: { event: id, delay: { type: "object" }, if: ref("condition") } }), cue },
      },
      events: list(ref("event")),
      beat: {
        type: "object", required: ["id", "kind"],
        properties: { id, kind: { enum: [...BEAT_KINDS] }, delivery: { type: "string" }, speaker: id, pose: { type: "string" }, expression: { type: "string" }, side: { enum: ["left", "right"] }, text: { type: "string", maxLength: LIMITS.line }, prompt: { type: "string" }, options: list({ type: "object", required: ["label"], properties: { label: { type: "string" }, effects: list(ref("effect")), goto: id } }), when: ref("condition"), reveals: { type: "string" }, account: { type: "string" }, backdrop: { type: "string" }, onstage: { ...list(id), uniqueItems: true }, cue: stageCue },
      },
      script: { type: "object", required: ["scenes"], properties: { scenes: { type: "object", additionalProperties: { type: "object", properties: { backdrop: { type: "string" }, legacyIds: list({ type: "string" }), cue: stageCue, cast: list({ type: "object", properties: { id, side: { enum: ["left", "right"] } } }), beats: list(ref("beat")), variants: list({ type: "object", required: ["scene"], properties: { when: ref("condition"), scene: id } }) } } } } },
      tile: { type: "object", required: ["id", "kind", "x", "y"], properties: { id, kind: { enum: [...SPACE_KINDS] }, x: { type: "number", minimum: 0, maximum: 100 }, y: { type: "number", minimum: 0, maximum: 100 }, wing: { type: "string" }, scene: id, objective: { type: "boolean" }, sets: { type: "string" }, opensWhen: ref("condition"), exit: id, cost: { type: "integer" }, label: { type: "string" }, hazard: { type: "object" }, bout: { type: "object" }, effects: list(ref("effect")), passing: list(ref("effect")), exact: { type: "object", properties: { label: { type: "string" }, effects: list(ref("effect")) } } } },
      board: { type: "object", required: ["start", "bossGate", "tiles", "edges"], properties: { id, topology: { enum: ["hand", "figure-8", "hub-spokes", "twin-loops", "switchbacks"] }, art: { type: "string" }, start: id, bossGate: id, tiles: { ...list(ref("tile")), minItems: LIMITS.boardTiles[0], maxItems: LIMITS.boardTiles[1] }, wings: { type: "object" }, edges: list({ type: "array", items: id, minItems: 2, maxItems: 2 }) } },
      bout: { type: "object", properties: { opponentId: id, opponents: list(id), count: { type: "integer" }, difficulty: { type: "string" }, difficultySteps: { type: "integer" }, opponentHp: { type: "integer" }, scene: id, onWin: id, onLoss: id, barks: list({ type: "object" }) } },
      chapter: {
        type: "object", required: ["id", "title"],
        properties: { id, title: { type: "string" }, status: { enum: ["planned"] }, tease: { type: "string" }, livingDojoNode: { type: ["string", "null"] }, livingDojoNodes: list(id), canonId: { type: "string" }, location: { type: "string" }, titleCard: { type: ["string", "null"] }, board: { type: "object" }, objective: { type: "object", properties: { kind: { enum: [...OBJECTIVE_KINDS] }, count: { type: "integer", minimum: 1 }, label: { type: "string" }, pickup: id, dropoff: id, allowed: { type: "integer", minimum: 0 }, line: { type: "integer", minimum: 1 }, reward: list(ref("effect")) } }, laps: { type: "object", properties: { max: { type: "integer" }, gateOpens: ref("condition"), defaultMutations: { type: "boolean" }, mutations: list({ type: "object", properties: { onLap: { type: "integer" }, label: { type: "string" }, effects: list(ref("effect")) } }) } }, storyStops: list({ type: "object", required: ["scene"], properties: { scene: id, opensOnLap: { type: "integer", minimum: 1 }, atStart: { type: "boolean" } } }), bouts: { type: "object", properties: { fights: ref("bout"), elite: ref("bout"), boss: ref("bout"), carbons: list(id) } }, events: { type: "object", properties: { newRunMix } }, rewards: { type: "object", properties: { firstClear: list(ref("reward")) } }, consolation: { type: "object", properties: { tornPage: { type: "object", required: ["id", "text"], properties: { id, title: { type: "string" }, text: { type: "string", maxLength: LIMITS.line } } } } }, worldChanges: list({ type: "object" }), retells: list({ type: "string" }), setPiece: { type: "object", required: ["scene"], properties: { scene: id, label: { type: "string" } } } },
      },
      arc: { type: "object", required: ["id", "title", "protagonistId", "chapters"], properties: { id, title: { type: "string" }, protagonistId: id, protagonistTags: list({ type: "string" }), act: { type: "string" }, cover: { type: "string" }, tease: { type: "string" }, opensAfter: { oneOf: [{ type: "null" }, ref("condition")] }, introducedIn: { type: ["object", "null"] }, format: { enum: ["case"] }, status: { enum: ["live", "coming-soon"], description: "Whether players may play the arc (engine/story/availability.mjs); unsaid is coming soon." }, chapters: { ...list(id), minItems: 1, maxItems: LIMITS.arcChapters[1] }, next: list({ type: "object", required: ["arcId"], properties: { arcId: id, when: ref("condition"), tease: { type: "string" } } }), keepsake: { type: "object" }, rewards: { type: "object", properties: { onComplete: list(ref("reward")) } } } },
      package: { type: "object", required: ["id", "title", "version", "schemaVersion"], properties: { id, title: { type: "string" }, version: { type: "string" }, schemaVersion: { const: 1 }, saga: { type: "object", properties: { actStatus: { type: "object", additionalProperties: { enum: ["live", "coming-soon"] }, description: "Each act's status; an act not listed is coming soon (engine/story/availability.mjs)." }, actPages: { type: "object", additionalProperties: { type: "object", required: ["title", "lines"], properties: { title: { type: "string" }, lines: list({ type: "string", maxLength: LIMITS.line }) } } } } }, credits: { type: "string" }, aliases: { type: "object", additionalProperties: id }, renamed: { type: "object", additionalProperties: id }, curses: { type: "object" }, cardPools: { type: "object", additionalProperties: list(id) }, rules: { type: "object", properties: { eventLandings: list({ enum: [...QUIET_LANDINGS] }), consolation: { type: "object" }, autoFloors: AUTO_FLOORS } } } },
      perks: list({ type: "object", required: ["id", "name", "effects"], properties: { id, name: { type: "string" }, text: { type: "string" }, rarity: { enum: [...PERK_RARITIES] }, tags: list({ type: "string" }), board: { type: "boolean" }, unlock: { type: "object", description: "A stronger version: { perks: [id] } upgrades a perk, { perks: [a, b] } is a synergy, { tag, picks } a Mastery.", properties: { perks: list(id), tag: { type: "string" }, picks: { type: "integer", minimum: 1 } }, additionalProperties: false }, effects: list(ref("effect")) } }),
      deskItems: list({ type: "object", required: ["id", "name", "effects"], properties: { id, name: { type: "string" }, flavor: { type: "string" }, tags: list({ type: "string" }), liability: { type: "boolean" }, effects: list(ref("effect")) } }),
      dice: list({ type: "object", required: ["id", "name"], properties: { id, name: { type: "string" }, text: { type: "string" }, type: { enum: ["die", "wheel"] }, faces: list({ type: "integer", minimum: 1 }), companion: { type: "boolean" }, noPocket: { type: "boolean" }, choose: { type: "array", items: { type: "integer", minimum: 1 }, minItems: 2, maxItems: 2 }, becomes: id, segments: list({ type: "object", required: ["label", "move"], properties: { label: { type: "string" }, weight: { type: "number" }, move: { type: "object" } } }) } }),
    },
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const text = `${JSON.stringify(storySchema(), null, 2)}\n`;
  if (process.argv.includes("--check")) { if (readFileSync(SCHEMA_PATH, "utf8") !== text) { console.log("stale: run node scripts/story/story-schema.mjs"); process.exitCode = 1; } }
  else { writeFileSync(SCHEMA_PATH, text); console.log(`wrote ${SCHEMA_PATH}`); }
}
