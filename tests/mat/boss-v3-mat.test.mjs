// Bosses V3 on the mat (app/mat/boss-v3-header.ts): the header and memo read from a real session's stored plan, short
// enough for a phone, with an answer on every answerable line; Composure, Flustered, wind-ups and parts; and a stamped
// session that saves and replays exactly.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { EngineSession } from "../../app/mat/engine-session.ts";
import { clashData } from "../../app/mat/clash-engine.ts";
import { bossV3Header, memoAnnouncement, memoAnnouncementKey, showsBossV3 } from "../../app/mat/boss-v3-header.ts";
import { matSetup } from "../../app/mat/mat-session.ts";
import { V3_ENCOUNTERS, caseEncountersV3 } from "../../engine/bosses/v3/content.mjs";

EngineSession.cardPoolSource = () => null;
EngineSession.careerSource = () => false;
const team = clashData().cards.filter((card) => card.cardType === "Character").map((card) => card.catalogId).slice(0, 3);
const byId = (id) => V3_ENCOUNTERS.find((encounter) => encounter.id === id);
const setup = (seed, encounters, extra = {}) => ({ mode: "dojo-drama", seed, fighters: [team[0]], rosters: [team], humanSeats: [0], rulesVersion: "test", difficulty: "certified", bossRevision: 3, bossEncounters: encounters, ...extra });
/** One decision by the engine's defaults. */
function step(game) {
  game.advanceAutomaticEvents();
  if (game.pendingChoice) return game.resolveChoice(game.defaultChoice());
  return game.applyAction(game.defaultAction(game.getLegalActions()));
}

test("the header shows the Boss, its HP, Composure and phase, and the memo is the stored plan with an answer per line", () => {
  const session = new EngineSession(setup(3, [byId("custodian-rival")]));
  const header = bossV3Header(session.game);
  const view = session.game.bossV3View();
  assert.equal(header.name, "The Stamp Custodian");
  assert.deepEqual([header.hp, header.maxHp], [view.hp, view.maxHp]);
  assert.deepEqual(header.composure, view.composure);
  assert.equal(header.memo.length, view.plan.steps.length);
  for (const line of header.memo) {
    assert.ok(line.rule.length <= 40, `a phone-length rule: ${line.rule}`);
    if (line.kind === "strike" || line.kind === "guard") assert.ok(line.answer && line.answer.length <= 26, `an answer: ${line.answer}`);
  }
  const guard = header.memo.find((line) => line.kind === "guard");
  assert.match(guard.answer, /^Attack (High|Mid|Low) to break it$/);
  assert.match(memoAnnouncement(header), /^The Stamp Custodian, next turn: .+\.$/);
  assert.doesNotMatch(memoAnnouncement(header), /Composure/, "a Composure crack is not a new plan");
});

test("answered lines are marked, a Flustered Boss reads 'Flustered: no turn', and a wind-up shows its interrupt meter", () => {
  const session = new EngineSession(setup(5, [byId("snack-fu-rival")]));
  const game = session.game;
  game.v3.composure.left = 1;
  game.answer("test");
  const flustered = bossV3Header(game);
  assert.equal(flustered.composure.flustered, true);
  assert.deepEqual(flustered.memo.map((line) => line.rule), ["Flustered: no turn"]);
  // Play on until Snack-Fu winds up its Jumbo Can (its second phase), then read the meter.
  game.boss.hp = Math.floor(game.boss.maxHp / 2);
  for (let at = 0; at < 3000 && game.winner === null && !game.v3.windup; at += 1) step(game);
  if (game.v3.windup) {
    const header = bossV3Header(game);
    assert.equal(header.windup.interrupt, game.v3.windup.entry.interrupt);
    assert.equal(header.windup.dealt, game.v3.windup.dealt);
  }
});

test("parts and deadlines stand on the memo with their answers", () => {
  const plated = bossV3Header(new EngineSession(setup(2, [byId("warranty-void-final-boss")])).game);
  const part = plated.standing.find((line) => line.kind === "part");
  assert.equal(part.answer, "Aim at it to break it");
  assert.equal(plated.parts[0].name, "Warranty Plating");
  const clock = bossV3Header(new EngineSession(setup(2, [byId("clipwell-mini-boss")])).game).standing.find((line) => line.kind === "deadline");
  assert.match(clock.answer, /^Deal \d+ to delay$/);
});

test("a V3 session (a Case, at Master) saves and resumes exactly", () => {
  const session = new EngineSession(setup(8, caseEncountersV3("the-cabinet"), { bossTier: "master" }));
  // Through the session, so each decision is recorded in the save.
  for (let at = 0; at < 40 && !session.over; at += 1) {
    if (!session.personToAct()) { session.stepBots({ maxSteps: 1 }); continue; }
    if (session.game.pendingChoice) session.choose(session.game.defaultChoice().optionId);
    else session.act(session.game.defaultAction(session.legalFor(0)));
  }
  const saved = session.save();
  const resumed = EngineSession.restore(saved);
  assert.equal(resumed.game.constructor.name, "SecondPrintingBossV3Game");
  assert.equal(resumed.game.bossTier, "master");
  assert.deepEqual(bossV3Header(resumed.game), bossV3Header(session.game));
});

test("any other match shows no V3 header", () => {
  const v2 = new EngineSession({ ...setup(3, undefined), bossRevision: 2, bossEncounters: undefined, bossProfiles: ["DDB-BPR-CORE-002", "DDB-BPR-CORE-005", "DDB-BPR-CORE-010"] });
  assert.equal(bossV3Header(v2.game), null);
  assert.equal(showsBossV3(v2.game), false);
  const blitz = new EngineSession({ ...setup(3, undefined), bossRevision: undefined, bossEncounters: undefined, bossProfiles: ["DDB-BPR-CORE-002", "DDB-BPR-CORE-005", "DDB-BPR-CORE-010"] });
  assert.equal(showsBossV3(blitz.game), false, "a revision-1 Boss Blitz");
  const story = new EngineSession({ ...setup(3, undefined), bossRevision: undefined, bossEncounters: undefined, bossProfiles: ["DDB-BPR-CORE-002"], event: { kind: "story-mode", id: "act-i:encounter-2" } });
  assert.equal(showsBossV3(story.game), false, "a Story Mode boss");
});

test("the screen reader hears each plan once: one sentence per Boss Turn, stage and Fluster, never re-worded mid-turn", () => {
  for (const encounter of ["custodian-rival", "warranty-void-final-boss"]) {
    const session = new EngineSession(setup(8, [byId(encounter)]));
    const spoken = new Map();
    const perPlan = new Map();
    for (let decision = 0; decision < 400 && !session.game.winner; decision += 1) {
      const header = bossV3Header(session.game);
      if (header) {
        const key = memoAnnouncementKey(header);
        const text = memoAnnouncement(header);
        if (spoken.has(key)) assert.equal(text, spoken.get(key), `${encounter}: one key, one sentence (${key})`);
        else {
          const plan = key.split(":").slice(0, 5).join(":");
          perPlan.set(plan, (perPlan.get(plan) ?? 0) + 1);
        }
        spoken.set(key, text);
        assert.doesNotMatch(text, /Composure/);
      }
      step(session.game);
    }
    assert.ok(perPlan.size >= 3, `${encounter}: several Boss Turns were announced`);
    for (const [plan, count] of perPlan) assert.ok(count <= 2, `${encounter}: ${plan} spoke ${count} times (a step played never re-words it)`);
  }
});

test("a launch carries a V3 encounter and its tier onto the mat (matSetup) and through the queue's JSON", () => {
  const launch = { mode: "dojo-drama", fighterId: team[0], opponentId: team[0], team, seed: 11, event: { kind: "boss-preview", id: "v3-test" }, bossRevision: 3, bossEncounters: [byId("custodian-rival")], bossTier: "master" };
  for (const start of [launch, JSON.parse(JSON.stringify(launch))]) {
    const session = new EngineSession(matSetup(start, { rulesVersion: "test", table: {}, difficulty: "certified" }));
    assert.equal(session.game.constructor.name, "SecondPrintingBossV3Game");
    assert.equal(session.game.bossTier, "master");
    assert.equal(bossV3Header(session.game).encounter, "custodian-rival");
    assert.equal(showsBossV3(session.game), true);
  }
});

test("on a landscape phone phase, Composure, the wind-up and parts are one tap away; the selected aim is readable in every revision", async () => {

  const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
  const css = read("app/mat/boss-v3.css");
  const landscape = css.slice(css.indexOf("@media (orientation: landscape) and (max-height: 520px)"));
  assert.match(landscape, /\.boss-v3-landscape-extras \{ display: grid;/, "the head hides under the scoreboard, so its facts move into '+N more'");
  assert.match(landscape, /\.boss-v3-more\.is-landscape-only \{ display: block; \}/, "which is there even with no other lines");
  const strip = read("app/mat/boss-v3-strip.tsx");
  assert.match(strip, /<div className="boss-v3-landscape-extras">\n\s*<p className="boss-v3-eyebrow">Phase [^\n]+\n\s*<Pips composure=\{header\.composure\} \/>\n\s*\{header\.windup && <WindupMeter windup=\{header\.windup\} \/>\}/);
  assert.match(css, /^\.boss-v2-aim button\[aria-checked="true"\] \{ color: var\(--pf-on-blue-fill\); \}$/m, "unlayered and unscoped, so revision 2 phones read it too");
  const telegraph = read("app/mat/boss-telegraph.tsx");
  assert.match(telegraph, /if \(isBossV3Fight\(game\)\) return <><BossV3Announcer game=\{game\} \/>/, "the live region stays mounted between stages");
  assert.match(strip, /const \[said, setSaid\] = useState\(""\);/, "and starts empty, so the first plan is heard");
});

test("accessibility: the Composure pips are one image (no list items inside), the +N toggle is 44px wide, and the memo reads without a space before its commas", () => {
  const strip = readFileSync(new URL("../../app/mat/boss-v3-strip.tsx", import.meta.url), "utf8");
  const pips = /function Pips[\s\S]*?\n}\n/.exec(strip)?.[0] ?? "";
  assert.match(pips, /<span className="boss-v3-pips" role="img"/);
  assert.doesNotMatch(pips, /<li|<ol|<ul/, "a list inside role=img breaks list semantics (axe listitem, serious)");
  assert.match(readFileSync(new URL("../../app/mat/boss-v3.css", import.meta.url), "utf8"), /\.boss-v3-more summary \{ display: flex; align-items: center; min-width: 44px; min-height: 44px;/);
  for (const encounter of V3_ENCOUNTERS.slice(0, 8)) {
    const session = new EngineSession(setup(5, [encounter]));
    const header = bossV3Header(session.game);
    if (!header) continue;
    assert.doesNotMatch(memoAnnouncement(header), / ,/, `no space before a comma: ${memoAnnouncement(header)}`);
  }
});

test("accessibility: the Boss HP number sits on a paper chip, so it reads at AA over any fill in both themes", () => {
  const css = readFileSync(new URL("../../app/mat/boss-v3.css", import.meta.url), "utf8");
  assert.match(css, /\.boss-v3-hp b \{[^}]*color: var\(--pf-ink\); background: var\(--pf-surface-raised\);/);
});

test("a hand Attack against a Boss with a part never opens the equip sheet, and the hit goes where the header aims (stack review P1)", async () => {
  const { aimedAction, equipSheetVariants, setBossAim } = await import("../../app/mat/boss-telegraph-state.ts");
  const { primaryAction } = await import("../../app/mat/hand-action.ts");
  const session = new EngineSession(setup(11, [byId("warranty-void-final-boss")]));
  const game = session.game;
  let card = null;
  for (let decision = 0; decision < 400 && !card; decision += 1) {
    game.advanceAutomaticEvents();
    const legal = game.pendingChoice || game.activePlayer !== 0 ? [] : game.getLegalActions(0);
    const attack = legal.find((action) => action.type === "play-attack" && legal.some((other) => other.cardId === action.cardId && other.part));
    card = attack ? { instanceId: attack.cardId } : null;
    if (!card) step(game);
  }
  assert.ok(card, "a hand Attack with a part variant comes up");
  const legal = game.getLegalActions(0);
  const partsFirst = [...legal].sort((left, right) => Number(Boolean(right.part)) - Number(Boolean(left.part)));
  assert.ok(partsFirst.find((action) => action.cardId === card.instanceId).part, "the reordered list offers the part variant first");
  for (const order of [legal, partsFirst]) {
    const action = primaryAction(order, card);
    assert.equal(action.type, "play-attack");
    assert.equal(action.part, undefined, "the pressed card plays its plain Attack, whatever the engine's order");
    assert.deepEqual(equipSheetVariants(order, action), [action], "one choice: no equip sheet");
  }
  setBossAim(game, "warranty-plating");
  const sent = aimedAction(game, primaryAction(partsFirst, card));
  assert.equal(sent.part, "warranty-plating");
  assert.ok(session.act(sent));
  assert.equal(game.v3.aim?.part, "warranty-plating", "the hit is aimed at the part");
  // A real equip choice (a Weapon swap) still asks, part variants or not.
  const swap = { type: "play-card", cardId: "w", replaceCardIds: ["old"] };
  assert.deepEqual(equipSheetVariants([{ type: "play-card", cardId: "w" }, swap, { ...swap, part: "plating" }], { type: "play-card", cardId: "w" }).length, 2);
});

test("a called-off wind-up reads \"Called off\" even when it was unanswerable, and the announcement leads with what will happen (re-review R4)", () => {
  const strike = (extra) => ({ verb: "strike", cardId: "c", cardName: "Card", zone: "High", power: 6, targetId: 0, answerable: true, ...extra });
  const view = {
    encounter: "e", profile: "p", stage: "final-boss", hp: 50, maxHp: 100, defeated: false, composure: { max: 3, left: 3, flustered: false, recovering: false },
    phase: { index: 1, count: 2, id: "two", name: "Two" }, parts: [], clocks: [], guard: null, windup: null,
    plan: { turn: 0, cursor: 0, steps: [strike({ windup: true, cancelled: true, answerable: false, targetId: null }), strike({ zone: "Low" })] },
  };
  const game = { bossV3View: () => view, boss: { character: { name: "The Boss" } }, players: [{ id: 0, character: { name: "Ace" } }, { id: 1, isBoss: true }] };
  const header = bossV3Header(game);
  assert.equal(header.memo[0].state, "off");
  assert.equal(header.memo[0].answer, "Called off");
  assert.match(memoAnnouncement(header), /^The Boss, next turn: Low strike/);
});

test("between Boss Blitz stages the mat shows the team's heal as a beat and a fight-log line (owner decision Dec 21)", async () => {
  const { stageHealBeat } = await import("../../app/mat/stage-heal-beat.ts");
  const { fightLog } = await import("../../app/mat/fight-log.ts");
  const { V3_STAGE_HEAL } = await import("../../engine/bosses/v3/content.mjs");
  const session = new EngineSession(setup(1, caseEncountersV3("refund-denial")));
  const game = session.game;
  assert.equal(stageHealBeat(game), null, "no beat before the first Boss falls");
  game.boss.hp = 1; game.v3.lastHp = 1;
  for (let decision = 0; decision < 2000 && !stageHealBeat(game) && game.winner === null; decision += 1) step(game);
  assert.equal(stageHealBeat(game)?.line, `Between stages: your team heals up to ${V3_STAGE_HEAL}`);
  assert.ok(fightLog(game, 0).includes(`Between stages: your team heals up to ${V3_STAGE_HEAL}.`), "the fight log says it too");
  const css = readFileSync(new URL("../../app/mat/boss-v3.css", import.meta.url), "utf8");
  const rule = css.match(/\.boss-v3-heal-card \{[^}]*\}/)[0];
  // Reduced motion: globals.css only shortens animations, and this one ends faded out, so the card turns its animation
  // off and shows in place; nothing but the animation may hide it.
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{ \.boss-v3-heal-card \{ animation: none; \} \}/);
  assert.match(css, /:root\[data-motion="reduced"\] \.boss-v3-heal-card \{ animation: none; \}/);
  assert.doesNotMatch(rule, /opacity: 0|visibility: hidden|display: none/);
  assert.match(rule, /position: fixed; z-index: 85;/, "over the phone mat (60) and the hit cues (80), under the Auto sheet (90)");
  assert.doesNotMatch(rule, /guard|#[0-9a-f]{3,6}/i, "tokens only, and no guard green");
});
