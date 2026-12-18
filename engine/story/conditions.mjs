// The one condition evaluator for Story Mode (framework §2.8): beats, events, options, tiles, doors, gates, perks and
// world changes all use these object conditions. A condition reads facts about the run; it never names a card,
// fighter, chapter or story in code (content names IDs, and they are compared as data).

/** Every key a condition object may carry. */
export const CONDITION_KEYS = /* @__PURE__ */ Object.freeze([
  "flag", "notFlag", "allOf", "anyOf", "not", "arcComplete", "chapterWon", "lapsDone", "lap", "storyStopsSeen",
  "level", "hpAtMost", "receiptsAtLeast", "protagonistTag", "worldFlag", "objectiveDone",
]);

const TESTS = {
  flag: (facts, flag) => facts.flags.has(flag),
  notFlag: (facts, flag) => !facts.flags.has(flag),
  allOf: (facts, list) => list.every((entry) => conditionMet(entry, facts)),
  anyOf: (facts, list) => list.some((entry) => conditionMet(entry, facts)),
  not: (facts, inner) => !conditionMet(inner, facts),
  arcComplete: (facts, arcId) => facts.arcsComplete.has(arcId),
  chapterWon: (facts, chapterId) => facts.chaptersWon.has(chapterId),
  lapsDone: (facts, count) => facts.lapsDone >= count,
  // `lap` names the lap being played (1-based) while `lapsDone` counts finished ones: lap 2 begins at lapsDone 1.
  lap: (facts, lap) => facts.lapsDone + 1 >= lap,
  // "all" lets the default boss gate (§3.5: all story stops seen and two laps done) hold for any number of stops.
  storyStopsSeen: (facts, want) => want === "all" ? facts.storyStopsSeen >= facts.storyStopsTotal : facts.storyStopsSeen >= want,
  level: (facts, level) => facts.level >= level,
  // Up to 1 the value is a share of max HP (0.5 is half), above it a flat HP count, so `1` means any HP, not 1 HP.
  hpAtMost: (facts, share) => facts.hp <= (share <= 1 ? share * facts.maxHp : share),
  receiptsAtLeast: (facts, amount) => facts.receipts >= amount,
  protagonistTag: (facts, tag) => facts.protagonistTags.has(tag),
  worldFlag: (facts, flag) => facts.worldFlags.has(flag),
  // Compared both ways so content can also ask for an objective not yet done (`objectiveDone: false`).
  objectiveDone: (facts, want) => facts.objectiveDone === Boolean(want),
};

/** Whether a condition holds. A missing or empty condition always holds; every key present must hold. */
export function conditionMet(condition, facts) {
  if (!condition) return true;
  return Object.entries(condition).every(([key, value]) => {
    const test = TESTS[key];
    // An unknown key throws instead of reading as false, so a typo never silently hides a beat; story:check reports it
    // before play (package-check.mjs, through unknownConditionKeys).
    if (!test) throw new Error(`Unknown condition "${key}"`);
    return test(facts, value);
  });
}

/** The keys of a condition that the evaluator does not know, with their paths (for the validator). */
export function unknownConditionKeys(condition, path = "") {
  if (!condition || typeof condition !== "object") return [];
  return Object.entries(condition).flatMap(([key, value]) => {
    const here = `${path}${path ? "." : ""}${key}`;
    if (!TESTS[key]) return [here];
    if (key === "allOf" || key === "anyOf") return (Array.isArray(value) ? value : []).flatMap((entry, index) => unknownConditionKeys(entry, `${here}[${index}]`));
    if (key === "not") return unknownConditionKeys(value, here);
    return [];
  });
}

/** The flags a condition reads (for the validator's chain checks). */
function flagsRead(condition) {
  if (!condition || typeof condition !== "object") return [];
  return Object.entries(condition).flatMap(([key, value]) => {
    if (key === "flag" || key === "notFlag") return [value];
    if (key === "allOf" || key === "anyOf") return value.flatMap(flagsRead);
    if (key === "not") return flagsRead(value);
    return [];
  });
}
