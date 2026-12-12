// A personal Boss encounter for tests (docs/boss-encounter-contract.md). It names only Boss Arsenal cards that exist in
// the given game data; it is test data, not a Boss that ships.

/** The encounter fixture built from `data`'s Boss Arsenal (catalog order). */
export function bossEncounterFixture(data) {
  const arsenal = (subtype, zone) => data.cards.filter((card) => card.subtype === subtype && (!zone || card.zone === zone)).map((card) => card.catalogId);
  const attacks = arsenal("Boss Attack");
  return {
    id: "test-encounter",
    title: "Test encounter",
    arsenal: { universal: attacks.slice(0, 6), campaign: arsenal("Boss Defense").slice(0, 3).concat(arsenal("Boss Technique").slice(0, 3)), personal: attacks.slice(6, 14), legendary: attacks.slice(14, 16) },
    phases: [
      { id: "opening", name: "Unscheduled Maintenance", intents: [{ id: "sweep", name: "Low sweep", telegraph: "Eyes on your ankles.", zone: "Low", counter: { selfDamage: 2 } }, { id: "jab", name: "Measured jab", telegraph: "Squares up, patient.", zone: "Mid" }] },
      { id: "serious", name: "Everything Is a Weapon", at: { hpFractionAtMost: 0.5 }, attackBonus: 1, attacksPerTurn: 2, arsenalAdd: attacks.slice(16, 18), intents: [{ id: "overhead", name: "Overhead", telegraph: "Winds up high.", zone: "High", power: 2, target: "highestHp", counter: { exposeDefense: 2 } }] },
    ],
  };
}
