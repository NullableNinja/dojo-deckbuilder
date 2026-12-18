// The Corporate Ladder's corridor (content/ladder-dice.json): the stop between a half floor and the floor above it.
// Two dice are rolled from the run's seed and the player keeps one; its face pays an outcome from data (a heal, Petty
// Cash, or a corridor event). A corridor event is one of the gamble stops: pay its cost, roll one die and win its
// payout on its target or higher, or walk away for free. Everything pays inside the run only; nothing here is Merit.
//
// Every die comes from the run's own seeded stream (rngAt with this file's salts), so a run replays exactly and Auto
// (engine/ladder/orders.mjs) rolls the same dice a person would. Nothing here names a gamble, outcome or stop: the
// stop is any kind whose resolver is "keep-one" (content/field-test.json stopKinds), outcomes are read by their faces and
// gambles by their fields.
import dice from "../../content/ladder-dice.json" with { type: "json" };
import { advance, applyPlain, currentStop, effectWords, FLOORS, pettyCash, resolverOf, rngAt, sentence, stopsFor } from "./walk.mjs";
import { nextStopIndex } from "../run/ladder-path.mjs";
import { validateEffects } from "../run/effects.mjs";

export const CORRIDOR = dice.corridor;
export const GAMBLE_RULES = dice.gamble;
export const GAMBLES = dice.gamblePrompts;
/** The salts the corridor draws with: its two dice, the corridor event dealt, the gamble's die, the closing line. */
const SALT = Object.freeze({ dice: 40, deal: 41, gamble: 42, line: 43 });

const fill = (text, values) => text.replace(/\{(\w+)\}/g, (match, key) => (values[key] === undefined ? match : String(values[key])));

/** Every problem with the dice data (empty when it can be used): the corridor's faces and each gamble's terms. */
export function validateLadderDice(data = dice) {
  const problems = [];
  const corridor = data.corridor ?? {};
  const faces = Array.from({ length: corridor.faces ?? 0 }, (_, index) => index + 1);
  for (const face of faces) {
    const owners = (corridor.outcomes ?? []).filter((outcome) => outcome.faces.includes(face));
    if (owners.length !== 1) problems.push(`corridor face ${face} must pay exactly one outcome (it pays ${owners.length}).`);
  }
  for (const outcome of corridor.outcomes ?? []) {
    problems.push(...validateEffects(outcome.effects, `corridor.${outcome.id}.effects`));
    if (outcome.draws !== undefined && outcome.draws !== "gamble") problems.push(`corridor.${outcome.id} draws "${outcome.draws}", not "gamble".`);
    if (!outcome.draws && !(outcome.effects ?? []).length) problems.push(`corridor.${outcome.id} pays nothing.`);
  }
  const rules = data.gamble ?? {};
  const [low, high] = rules.targetRange ?? [];
  for (const gamble of data.gamblePrompts ?? []) {
    const at = `gamble "${gamble.id}"`;
    if (!(Number.isInteger(gamble.target) && gamble.target >= low && gamble.target <= high)) problems.push(`${at}: target must be ${low} to ${high}.`);
    const costs = Object.entries(gamble.cost ?? {});
    if (costs.length !== 1 || !["hp", "cash"].includes(costs[0][0])) problems.push(`${at}: cost must be HP or Petty Cash, one of them.`);
    else if (!(Number.isInteger(costs[0][1]) && costs[0][1] >= 1 && costs[0][1] <= rules.maxCost)) problems.push(`${at}: cost must be 1 to ${rules.maxCost}.`);
    if (gamble.cost?.hp !== undefined && !(gamble.cost.hp >= gamble.costHpMin && gamble.cost.hp <= gamble.costHpMax)) problems.push(`${at}: its HP cost is outside costHpMin to costHpMax.`);
    if (!(gamble.payout ?? []).length) problems.push(`${at}: needs a payout.`);
    for (const effect of gamble.payout ?? []) if (!rules.payoutKinds.includes(effect.kind) || (effect.amount !== undefined && effect.amount <= 0)) problems.push(`${at}: pays "${effect.kind}", which is not a run payout (${rules.payoutKinds.join(", ")}).`);
    problems.push(...validateEffects(gamble.payout, `${at}.payout`));
  }
  return problems;
}
const PROBLEMS = validateLadderDice();
if (PROBLEMS.length) throw new Error(`content/ladder-dice.json: ${PROBLEMS.join(" ")}`);

/** Whether the run stands on a corridor (a stop resolved by keep-one). */
const onCorridor = (run) => run.status === "active" && resolverOf(currentStop(run)?.kind) === "keep-one";
const rollDie = (rng, faces) => 1 + Math.floor(rng.next() * faces);
/** The corridor's dice at the current stop: the same run and stop always roll the same faces. */
export function corridorDice(run) {
  const rng = rngAt(run, currentStop(run), SALT.dice);
  return Array.from({ length: CORRIDOR.dice }, () => rollDie(rng, CORRIDOR.faces));
}
/** The outcome a kept face pays. */
export const outcomeOf = (face) => CORRIDOR.outcomes.find((outcome) => outcome.faces.includes(face));

/** The corridor event this stop deals: a gamble not yet met this run (any, once all have been). */
function dealtGamble(run) {
  const met = new Set(run.gambles ?? []);
  const fresh = GAMBLES.filter((gamble) => !met.has(gamble.id));
  const pool = fresh.length ? fresh : GAMBLES;
  return pool[Math.floor(rngAt(run, currentStop(run), SALT.deal).next() * pool.length)];
}
const gambleById = (id) => GAMBLES.find((gamble) => gamble.id === id);
const winChance = (target) => Math.max(0, GAMBLE_RULES.die - target + 1) / GAMBLE_RULES.die;
const costEffects = (gamble) => Object.entries(gamble.cost).map(([kind, amount]) => ({ kind, amount: -amount }));
/** Whether the run can pay a gamble's cost: Petty Cash on hand, or HP to spare (paying never leaves you on 0). */
const canPay = (run, gamble) => (gamble.cost.cash === undefined || pettyCash(run) >= gamble.cost.cash) && (gamble.cost.hp === undefined || run.hp > gamble.cost.hp);
/** Rolling a gamble as one run effect list: its cost up front, then a gamble on the die (engine/run/effects.mjs). */
const rollEffects = (gamble) => [...costEffects(gamble), { kind: "gamble", chance: winChance(gamble.target), win: gamble.payout, lose: [] }];

/** A gamble in words, from its copy: the cost first, then the odds and the payout. */
function gambleWords(gamble) {
  const payout = effectWords(gamble.payout);
  const odds = `${Math.round(winChance(gamble.target) * 100)}%`;
  const cost = gamble.cost.cash !== undefined ? fill(GAMBLE_RULES.costFirstCash, { costCash: gamble.cost.cash }) : fill(gamble.costFirst, { costHp: gamble.cost.hp });
  return { cost, odds: fill(gamble.oddsAndPayout, { target: gamble.target, payout, odds }), payout };
}

/**
 * The corridor at this stop, or null elsewhere. Phase "keep": the two dice and one choice per die (what keeping it
 * pays). Phase "gamble": the corridor event dealt, with two choices, roll (disabled when its cost cannot be paid) or walk
 * away. Every choice carries the run effects it would file, so Auto values it like an incident's.
 */
export function corridorFor(run) {
  if (!onCorridor(run)) return null;
  if (run.corridor?.stop === run.stop) {
    const gamble = gambleById(run.corridor.gamble);
    const words = gambleWords(gamble);
    return {
      phase: "gamble", kept: run.corridor.kept,
      gamble: { id: gamble.id, title: gamble.title, body: gamble.body, target: gamble.target, price: { ...gamble.cost }, chance: winChance(gamble.target), ...words },
      choices: [
        { label: gamble.rollLabel, text: `${words.cost} ${words.odds}`, effects: rollEffects(gamble), ...(canPay(run, gamble) ? {} : { disabled: true }) },
        { label: gamble.declineLabel, text: "Nothing gained, nothing paid.", effects: [] },
      ],
    };
  }
  const gamble = dealtGamble(run);
  return {
    phase: "keep",
    dice: corridorDice(run),
    choices: corridorDice(run).map((face) => {
      const outcome = outcomeOf(face);
      // A corridor event is valued as its roll when it can be paid for, else as walking away.
      const effects = outcome.draws ? (canPay(run, gamble) ? rollEffects(gamble) : []) : outcome.effects;
      return { label: `Keep ${face}`, face, outcome: outcome.id, title: outcome.label, text: outcome.text, effects };
    }),
  };
}

/** The floor the corridor leads to, in words ("Floor 3, The Mailroom"), or "the top" at the end of the walk. */
function nextStopWords(run) {
  const stops = stopsFor(run);
  const next = stops[nextStopIndex(stops, run.stop, run.lanes ?? {})];
  return next ? `Floor ${next.floor + 1}, ${FLOORS[next.floor]?.name ?? ""}`.replace(/, $/, "") : "the top";
}
/** The corridor's closing line for a kept face, from the copy (stable for the run and stop). */
const corridorLine = (run, face) => fill(rngAt(run, currentStop(run), SALT.line).pick(dice.corridorOutcomeLines) ?? "", { die: face, stop: nextStopWords(run) });

/** The gamble's die at this stop: one seeded throw, the same on every replay. */
export const gambleDie = (run) => rollDie(rngAt(run, currentStop(run), SALT.gamble), GAMBLE_RULES.die);

/**
 * Make the corridor's choice. Keep phase: `index` is the die kept; a heal or Petty Cash files and the run moves on, a
 * corridor event deals its gamble and the run stays (run.corridor). Gamble phase: 0 rolls (cost paid, payout on target
 * or higher), 1 walks away. Unchanged when the choice is not open.
 */
export function chooseCorridor(run, index) {
  const corridor = corridorFor(run);
  const choice = corridor?.choices[index];
  if (!corridor || !choice || choice.disabled) return run;
  if (corridor.phase === "keep") {
    const outcome = outcomeOf(choice.face);
    if (outcome.draws) {
      const gamble = dealtGamble(run);
      return { ...run, corridor: { stop: run.stop, kept: choice.face, gamble: gamble.id }, gambles: [...(run.gambles ?? []), gamble.id] };
    }
    return advance(applyPlain(run, outcome.effects), { die: choice.face, title: `Corridor: kept ${choice.face}`, text: `${sentence(effectWords(outcome.effects))} ${corridorLine(run, choice.face)}` });
  }
  const { gamble } = corridor;
  if (index !== 0) return advance(run, { title: `${gamble.title}: walked away`, text: corridorLine(run, corridor.kept) });
  const rolled = gambleDie(run);
  const won = rolled >= gamble.target;
  const paid = applyPlain(run, costEffects(gambleById(gamble.id)));
  const after = won ? applyPlain(paid, gambleById(gamble.id).payout) : paid;
  return advance(after, { die: rolled, title: `${gamble.title}: rolled ${rolled}`, text: `${won ? `Won: ${gamble.payout}.` : `Needed ${gamble.target}. ${sentence(gamble.price.cash !== undefined ? `${gamble.price.cash} Petty Cash spent` : `${gamble.price.hp} HP spent`)}`} ${corridorLine(run, corridor.kept)}` });
}

/** The orders log's line for a corridor choice (engine/ladder/orders.mjs stepWords). */
export function corridorStepWords(run, index) {
  const corridor = corridorFor(run);
  const choice = corridor?.choices[index];
  if (!corridor || !choice) return "Walked the corridor.";
  return corridor.phase === "keep" ? `Corridor: kept ${choice.face} (${choice.title}).` : `${corridor.gamble.title}: ${choice.label}.`;
}
