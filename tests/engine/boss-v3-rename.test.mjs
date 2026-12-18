// No Boss rules revision 3 rule reads a card's ID or name: every revision 3 card (the signature Boss Attacks and the
// Regional Manager) under a new ID and name plays the same seeded fights, its log mapped back. Covers every roster
// encounter and an agenda week, which between them play all of those cards.
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { loadGameData } from "../../engine/rules-loader.mjs";
import { createSecondPrintingData } from "../../engine/game.mjs";
import { createSecondPrintingModeGame } from "../../engine/game-factory.mjs";
import { V3_AGENDA, V3_ENCOUNTERS, agendaEncounter } from "../../engine/bosses/v3/content.mjs";
import { baselinePolicy } from "../../engine/bots/policies.mjs";
import { renamedPack } from "../fixtures/renamed-pack.mjs";

const read = (file) => JSON.parse(readFileSync(new URL(`../../content/editions/second-printing/${file}`, import.meta.url), "utf8"));
const pack = { cards: read("cards.json").cards, programs: read("effects.json").programs, statuses: read("statuses.json"), learnedCombos: read("learned-combos.json") };
const base = await loadGameData();

test("renamed copies of every revision 3 Boss card play the same seeded V3 fights (every roster encounter, an agenda week)", () => {
  const revision3 = pack.cards.filter((card) => card.bossRevision === 3).map((card) => card.catalogId);
  assert.ok(revision3.length >= 25, "the signature Boss Attacks and the Regional Manager");
  const { pack: renamedSource, idOf, mapBack } = renamedPack(pack, revision3);
  const original = createSecondPrintingData(base, pack);
  const renamed = createSecondPrintingData(base, renamedSource);
  const renameEncounter = (encounter) => JSON.parse(JSON.stringify(encounter).replace(/"(DDB-[A-Z]+-[A-Z]+-\d{3})"/g, (whole, id) => JSON.stringify(idOf(id))));
  const played = new Set();
  // Each fight on seeds 1, 2, 3 until every signature card in its Arsenal has been played (a wind-up can be cut short).
  for (const encounters of [...V3_ENCOUNTERS.map((encounter) => [encounter]), [agendaEncounter(3)]]) {
    const own = encounters.flatMap((encounter) => encounter.arsenal).filter((id) => id.includes("-BBZ-"));
    for (const seed of [1, 2, 3]) {
      const play = (data, setup) => createSecondPrintingModeGame(data, { seed, mode: "dojo-drama", bossRevision: 3, bossEncounters: setup }).run({ policy: baselinePolicy, maxSteps: 100000 });
      const was = play(original, encounters);
      const now = play(renamed, encounters.map(renameEncounter));
      for (const event of was.events) if (event.type === "boss-step" && event.card) played.add(event.card);
      assert.equal(mapBack(JSON.stringify(now.events)), JSON.stringify(was.events), `${encounters[0].id} seed ${seed}`);
      if (own.every((id) => played.has(id))) break;
    }
  }
  // A card only a later phase plays (the Boss may go down before it): play that phase from its own start.
  const usesCard = (phase, id) => JSON.stringify(phase.turns).includes(`"${id}"`);
  const wholeAgenda = { ...agendaEncounter(1), id: "regional-manager-pool", phases: [V3_AGENDA.opener, ...V3_AGENDA.pool] };
  for (const encounter of [...V3_ENCOUNTERS, wholeAgenda]) for (const phase of encounter.phases.slice(1)) {
    if (!encounter.arsenal.some((id) => id.includes("-BBZ-") && !played.has(id) && usesCard(phase, id))) continue;
    const { trigger: _trigger, ...opening } = structuredClone(phase);
    const alone = [{ ...encounter, id: `${encounter.id}-${phase.id}`, phases: [opening] }];
    const play = (data, setup) => createSecondPrintingModeGame(data, { seed: 1, mode: "dojo-drama", bossRevision: 3, bossEncounters: setup }).run({ policy: baselinePolicy, maxSteps: 100000 });
    const was = play(original, alone);
    const now = play(renamed, alone.map(renameEncounter));
    for (const event of was.events) if (event.type === "boss-step" && event.card) played.add(event.card);
    assert.equal(mapBack(JSON.stringify(now.events)), JSON.stringify(was.events), alone[0].id);
  }
  const attacks = revision3.filter((id) => id.startsWith("DDB-BAT-"));
  assert.deepEqual(attacks.filter((id) => !played.has(id)), [], "every signature Boss Attack was played");
});
