// Checks content/editions/second-printing/series.json, the booster series (cut-over M10; self-contained since M13), and
// the one-collection migration's data beside it (content/editions/second-printing/migration.json). The series were
// seeded once from the First Printing boosters; since then the file is content, edited by hand, and this validates it:
// every card is a collectible card under its own name, in one series only and in no every-profile pack; every series
// names the Clearance Level it opens at, the level track's unlock-booster reward (when it has one) announces that same
// level, and it fills a pack; ids are unique; pack rules and bag looks are well formed. The migration data names real
// series, each retired booster once and each series at most once, and every retired kit card has a twin in a series.
// Run: node scripts/build/build-card-series.mjs [--check]
import { readFileSync } from "node:fs";

const PACKS = "content/packs.json";
const COLLECTIBLE = "content/editions/second-printing/collectible.json";
const SERIES = "content/editions/second-printing/series.json";
const MIGRATION = "content/editions/second-printing/migration.json";
const read = (path) => JSON.parse(readFileSync(path, "utf8"));

/** The level each series is opened at by the track's unlock-booster rewards, and every series a reward names. */
function trackUnlocks(packs) {
  const levels = new Map();
  const named = [];
  for (const { level, rewards } of packs.levelTrack?.levels ?? []) for (const reward of rewards) if (reward.kind === "unlock-booster") {
    named.push(reward.pack);
    if (!levels.has(reward.pack)) levels.set(reward.pack, level);
  }
  return { levels, named, finalLevel: Math.max(1, ...(packs.levelTrack?.levels ?? []).map((entry) => entry.level)) };
}

export function seriesProblems(series, packs, collectible, migration = null) {
  const problems = [];
  const cards = new Map(collectible.cards.map((card) => [card.catalogId, card]));
  const ids = new Set(packs.packs.map((pack) => pack.id));
  const issued = new Map(packs.packs.filter((pack) => pack.grant === "every-profile").flatMap((pack) => pack.cards.map((card) => [card.catalogId, pack.id])));
  const listedIn = new Map();
  const rules = packs.secondPrinting ?? {};
  const track = trackUnlocks(packs);
  const hex = /^#[0-9a-f]{6}$/i;
  for (const entry of series.series) {
    if (ids.has(entry.id)) problems.push(`${entry.id}: the series id is used twice`);
    ids.add(entry.id);
    if (!(Number.isInteger(entry.unlockLevel) && entry.unlockLevel >= 1 && entry.unlockLevel <= track.finalLevel)) problems.push(`${entry.id}: a series needs a whole-number "unlockLevel" from 1 to ${track.finalLevel}`);
    else if (track.levels.has(entry.id) && track.levels.get(entry.id) !== entry.unlockLevel) problems.push(`${entry.id}: the level track opens it at level ${track.levels.get(entry.id)}, but its "unlockLevel" is ${entry.unlockLevel}`);
    const announced = track.named.filter((id) => id === entry.id).length;
    if (announced > 1) problems.push(`${entry.id}: the level track opens it ${announced} times`);
    // Players see one set of cards (cut-over M11): a series name never carries the printing suffix.
    if (!entry.name?.trim()) problems.push(`${entry.id}: a series needs a name`);
    else if (rules.nameSuffix && entry.name.endsWith(rules.nameSuffix)) problems.push(`${entry.id}: its name must not end with "${rules.nameSuffix}"`);
    const boosterRules = entry.boosterRules;
    if (boosterRules !== undefined) {
      if (boosterRules.cardsPerPack !== undefined && !(Number.isInteger(boosterRules.cardsPerPack) && boosterRules.cardsPerPack >= 1)) problems.push(`${entry.id}: boosterRules.cardsPerPack must be a whole number from 1`);
      if (boosterRules.foil?.chance !== undefined && !(typeof boosterRules.foil.chance === "number" && boosterRules.foil.chance >= 0 && boosterRules.foil.chance <= 1)) problems.push(`${entry.id}: boosterRules.foil.chance must be in [0, 1]`);
    }
    if (entry.look !== undefined && !(hex.test(entry.look.tape ?? "") && hex.test(entry.look.ink ?? "") && typeof entry.look.stamp === "string" && entry.look.stamp.length >= 1 && entry.look.stamp.length <= 14)) problems.push(`${entry.id}: look needs a #rrggbb tape and ink and a stamp of 1-14 characters`);
    const cardsPerPack = boosterRules?.cardsPerPack ?? packs.boosterRules?.cardsPerPack ?? 1;
    if (!entry.cards?.length) problems.push(`${entry.id}: a series needs cards`);
    else if (entry.cards.length < cardsPerPack) problems.push(`${entry.id}: ${entry.cards.length} cards, fewer than one pack of ${cardsPerPack}`);
    const seen = new Set();
    for (const card of entry.cards ?? []) {
      const printed = cards.get(card.catalogId);
      if (!printed) problems.push(`${entry.id}: ${card.catalogId} is not a collectible Second Printing card`);
      else if (printed.name !== card.name) problems.push(`${entry.id}: ${card.catalogId} is named "${printed.name}" in the Second Printing, not "${card.name}"`);
      if (seen.has(card.catalogId)) problems.push(`${entry.id}: ${card.catalogId} is listed twice`);
      else if (listedIn.has(card.catalogId)) problems.push(`${entry.id}: ${card.catalogId} is also in ${listedIn.get(card.catalogId)}`);
      else if (issued.has(card.catalogId)) problems.push(`${entry.id}: ${card.catalogId} is also in ${issued.get(card.catalogId)}, which every profile owns`);
      seen.add(card.catalogId);
      if (!listedIn.has(card.catalogId)) listedIn.set(card.catalogId, entry.id);
    }
  }
  for (const id of new Set(track.named)) if (!series.series.some((entry) => entry.id === id) && !packs.packs.some((pack) => pack.id === id && pack.kind === "booster")) problems.push(`the level track opens "${id}", which is no series`);
  if (migration) problems.push(...migrationProblems(migration, series, collectible, rules.keyPrefix ?? collectible.keyPrefix, listedIn));
  return problems;
}

/** The migration's own data: each retired booster became one existing series; each retired kit card has a twin to file. */
function migrationProblems(migration, series, collectible, prefix, listedIn) {
  const problems = [];
  const seriesIds = new Set(series.series.map((entry) => entry.id));
  const twins = new Set(collectible.cards.map((card) => card.catalogId));
  const retired = new Set();
  const became = new Set();
  for (const entry of migration.retiredSeries ?? []) {
    if (retired.has(entry.id)) problems.push(`migration: retired booster "${entry.id}" is listed twice`);
    retired.add(entry.id);
    if (seriesIds.has(entry.id)) problems.push(`migration: retired booster "${entry.id}" reuses a series id`);
    if (!seriesIds.has(entry.series)) problems.push(`migration: "${entry.id}" became "${entry.series}", which is no series`);
    else if (became.has(entry.series)) problems.push(`migration: another retired booster already became "${entry.series}"`);
    became.add(entry.series);
  }
  const kits = new Set();
  for (const kit of migration.retiredKits ?? []) {
    if (kits.has(kit.id)) problems.push(`migration: retired kit "${kit.id}" is listed twice`);
    kits.add(kit.id);
    if (!kit.cards?.length) problems.push(`migration: retired kit "${kit.id}" lists no cards`);
    for (const id of kit.cards ?? []) {
      const twin = `${prefix}${id}`;
      if (id.startsWith(prefix)) problems.push(`migration: ${kit.id}: ${id} must be a plain catalog ID`);
      else if (!twins.has(twin)) problems.push(`migration: ${kit.id}: ${id} has no collectible twin to file`);
      else if (!listedIn.has(twin)) problems.push(`migration: ${kit.id}: ${twin} is in no series, so a new career could never collect it`);
    }
  }
  return problems;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const problems = seriesProblems(read(SERIES), read(PACKS), read(COLLECTIBLE), read(MIGRATION));
  for (const line of problems) console.log(`error ${SERIES}: ${line}`);
  console.log(problems.length ? `${problems.length} problem(s)` : `${SERIES} and ${MIGRATION}: ok`);
  process.exitCode = problems.length ? 1 : 0;
}
