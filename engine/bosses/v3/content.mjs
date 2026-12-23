/**
 * The Bosses V3 content (content/bosses/v3/, docs/bosses-v3.md §5): the roster of nine Boss Blitz encounters, the four
 * Cases and the Regional Manager's agenda, validated once on load so a typo never reaches a table. Each function returns
 * plain encounters for a revision 3 setup (`bossEncounters`); every random choice takes the caller's seeded RNG.
 * Nothing here branches on a Boss's or a card's name or ID.
 */
import rosterFile from "../../../content/bosses/v3/roster.json" with { type: "json" };
import encounterFile from "../../../content/bosses/v3/encounters.json" with { type: "json" };
import agendaFile from "../../../content/bosses/v3/agenda.json" with { type: "json" };
import caseFile from "../../../content/bosses/v3/cases.json" with { type: "json" };
import { arsenalErrors, validateEncounterV3 } from "./encounter.mjs";
import { fairnessProblemsV3, fairnessTable } from "./fairness.mjs";

export const V3_REVISION = 3;
/** The ladder order of a Boss Blitz run. */
export const LADDER_STAGES = Object.freeze(["rival", "mini-boss", "final-boss"]);

for (const file of [rosterFile, encounterFile, agendaFile, caseFile]) if (file.revision !== V3_REVISION) throw new Error("content/bosses/v3 is not written for Boss rules revision 3");

export const V3_ENCOUNTERS = Object.freeze(encounterFile.encounters);
export const V3_ROSTER = Object.freeze(rosterFile.roster);
export const V3_CASES = Object.freeze(caseFile.cases);
export const V3_AGENDA = Object.freeze(agendaFile);

const ENCOUNTERS = new Map(V3_ENCOUNTERS.map((encounter) => [encounter.id, encounter]));
export const encounterByIdV3 = (id) => ENCOUNTERS.get(id) ?? null;

/** Every reason the V3 content does not hold together (empty when it does), read against the dealt game data
 * (loadSecondPrintingGameData): each encounter and every agenda item the Regional Manager can draw validates with the
 * registered statuses, deals its Arsenal and is fair; the roster and the Cases point at the right encounters. */
export function v3ContentProblems(data) {
  const encounters = [...V3_ENCOUNTERS, ...agendaItemEncounters()];
  const table = fairnessTable(data);
  const problems = encounters.flatMap((encounter) => [
    ...validateEncounterV3(encounter, { statusRules: data.secondPrinting.rules }),
    ...arsenalErrors(encounter, data.byId),
    ...fairnessProblemsV3(table, encounter),
  ]);
  problems.push(...rosterProblems(), ...caseProblems());
  if (!(Number.isInteger(V3_STAGE_HEAL) && V3_STAGE_HEAL >= 1 && V3_STAGE_HEAL <= 50)) problems.push("roster: betweenStages.heal must be a whole 1 to 50");
  if (agendaEncounter(0).phases.length !== V3_AGENDA.draw + 1) problems.push("agenda: the week's encounter has the wrong number of items");
  return problems;
}

/** One encounter per agenda pool item (the opener, then that item at the first threshold), and one per item drawn
 * right after an item that winds up, so every item and every hand-over any week can deal is checked, not only the items
 * one seed happens to draw. */
function agendaItemEncounters() {
  const week = agendaEncounter(0);
  const at = (item, slot) => ({ ...structuredClone(item), trigger: { hpFractionAtMost: V3_AGENDA.triggers[slot] } });
  const windsUp = (item) => item.turns.flat().some((step) => step.notice);
  const singles = V3_AGENDA.pool.map((item) => ({ ...week, id: `regional-manager-${item.id}`, phases: [week.phases[0], at(item, 0)] }));
  const handOvers = V3_AGENDA.pool.filter(windsUp).flatMap((first) => V3_AGENDA.pool.filter((item) => item !== first).map((item) => ({ ...week, id: `regional-manager-${first.id}-then-${item.id}`, phases: [week.phases[0], at(first, 0), at(item, 1)] })));
  return [...singles, ...handOvers];
}

function rosterProblems() {
  return V3_ROSTER.flatMap((entry) => {
    const encounter = ENCOUNTERS.get(entry.encounter);
    if (!encounter) return [`roster ${entry.profile}: no encounter ${entry.encounter}`];
    return encounter.profile !== entry.profile || encounter.stage !== entry.stage ? [`roster ${entry.profile}: encounter ${entry.encounter} is for ${encounter.profile} on ${encounter.stage}`] : [];
  });
}

function caseProblems() {
  return V3_CASES.flatMap((entry) => {
    const problems = [];
    if (entry.hpScale !== undefined && !(typeof entry.hpScale === "number" && entry.hpScale >= 0.5 && entry.hpScale <= 1.5)) problems.push(`case ${entry.id}: hpScale must be 0.5 to 1.5`);
    const stages = entry.encounters.map((id) => ENCOUNTERS.get(id)?.stage ?? `missing ${id}`);
    if (stages.join() !== LADDER_STAGES.join()) problems.push(`case ${entry.id}: encounters must be Rival, Mini-Boss, Final Boss (got ${stages.join(", ")})`);
    return problems;
  });
}

/** What every living fighter heals between Boss Blitz stages (roster.json betweenStages.heal). */
export const V3_STAGE_HEAL = rosterFile.betweenStages.heal;
/** The coach's call's Patch up terms (roster.json betweenStages.patchUp; engine/bosses/v3/break-call.mjs), less its comment. */
const { $comment: _patchComment, ...V3_STAGE_PATCH } = rosterFile.betweenStages.patchUp ?? {};
/** A Boss Blitz stage as dealt: its encounter with the between-stage heal and coach's call it grants when its Boss falls. */
const dealtStage = (encounter) => ({ ...encounter, stageHeal: V3_STAGE_HEAL, ...(rosterFile.betweenStages.patchUp ? { stagePatch: V3_STAGE_PATCH } : {}) });

/** A random Boss Blitz ladder: one rotation encounter per stage, drawn with the caller's seeded RNG. */
export function drawLadderV3(rng) {
  return LADDER_STAGES.map((stage) => dealtStage(encounterByIdV3(rng.pick(V3_ROSTER.filter((entry) => entry.stage === stage && entry.rotation)).encounter)));
}

/** A Case's three encounters, or null for an unknown case. A Case may scale its Bosses' HP (`hpScale`, 0.5-1.5): a
 * gauntlet played with the team the Case hands out, with no fresh team between stages. */
export function caseEncountersV3(caseId) {
  const entry = V3_CASES.find((candidate) => candidate.id === caseId);
  if (!entry) return null;
  const scale = entry.hpScale ?? 1;
  const scaled = (hp) => (hp === undefined ? undefined : Math.round(hp * scale));
  return entry.encounters.map(encounterByIdV3).map(dealtStage).map((encounter) => (scale === 1 ? encounter : { ...encounter, hp: scaled(encounter.hp), ...(encounter.coopHp === undefined ? {} : { coopHp: scaled(encounter.coopHp) }) }));
}

/** The Boss's revision 3 summary (the mat and the dossier show it), or null. */
export const rosterSummaryV3 = (profileId) => V3_ROSTER.find((entry) => entry.profile === profileId)?.summary ?? null;

/** Pure seeded shuffle (Fisher-Yates over a numeric seed), so a week's agenda needs no game. */
function seededOrder(items, seed) {
  const order = [...items];
  let state = (seed >>> 0) || 1;
  const next = () => { state ^= state << 13; state ^= state >>> 17; state ^= state << 5; return (state >>> 0) / 2 ** 32; };
  for (let at = order.length - 1; at > 0; at -= 1) { const swap = Math.floor(next() * (at + 1)); [order[at], order[swap]] = [order[swap], order[at]]; }
  return order;
}

/** The Regional Manager's encounter for a week's seed: the opener, then `draw` items in the seed's order, each starting
 * at its HP threshold. The same seed always gives the same agenda. */
export function agendaEncounter(seed) {
  const { profile, stage, hp, composure, arsenal, triggers, draw, opener, pool } = V3_AGENDA;
  const items = seededOrder(pool, seed).slice(0, draw).map((item, at) => ({ ...structuredClone(item), trigger: { hpFractionAtMost: triggers[at] } }));
  return { id: `regional-manager-${seed >>> 0}`, profile, stage, hp, composure, arsenal: [...arsenal], phases: [structuredClone(opener), ...items] };
}
