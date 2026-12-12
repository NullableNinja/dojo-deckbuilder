// The fighter importer (docs/cleanup/content-dropin-study.md step 5): a fighter dropped in content/additions/fighters/
// <slug>/fighter.json, in the shape of the round-2 request (docs/for-chatgpt/fundamentals-examiners-fighters.md),
// becomes the game's own records: the Character card (content/cards.json shape), its ability effects (the Character
// card-effect family), the Personnel File, the voice and the index entry the Personnel cabinet lists. Fighter errata
// (content/additions/errata/) patch a Character card's stats and text here too. Pure: the build scripts read the files
// and write what this returns. Other fighters are named by name or catalog ID; nothing here names a fighter.

/** The folder name a fighter's art lives in (app/mat/fighter-art.ts presentationSlug). */
export const fighterSlug = (name) => String(name).toLocaleLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** A fighter file's printed card name. */
export const fighterName = (fighter) => fighter?.card?.name || fighter?.fighter || "";

/** Is this dropped-in fighter ready to play: an ID, and an ability whose every effect names an engine resolver? */
export function fighterPlayable(fighter, catalogId, resolvers) {
  const effects = fighter?.card?.effects;
  return Boolean(catalogId) && Array.isArray(effects) && effects.length > 0 && effects.every((effect) => typeof effect?.resolver === "string" && resolvers.has(effect.resolver));
}

/** A fighter's ledger entry (content/additions/fighter-ids.json): { catalogId, addedWeek }, or a bare ID (older form). */
const ledgerEntry = (fighter, ledger) => { const value = ledger?.[fighterName(fighter)]; return typeof value === "string" ? { catalogId: value } : value ?? null; };

/** The ID a fighter takes: its own, the ledger's, or nothing yet. */
export const fighterIdOf = (fighter, ledger) => fighter?.catalogId ?? ledgerEntry(fighter, ledger)?.catalogId ?? null;

/** The ISO week ("2026-W51") the ledger says a fighter joins week-keyed draws, or null (then it is always present). */
export const fighterAddedWeek = (fighter, ledger) => ledgerEntry(fighter, ledger)?.addedWeek ?? null;

/** The ISO week of a date ("2026-W50"), as app/today/quarterly-review.ts weekKey counts it. */
export function isoWeek(date = new Date()) {
  const day = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  day.setUTCDate(day.getUTCDate() + 4 - (day.getUTCDay() || 7));
  const week = Math.ceil(((day.getTime() - Date.UTC(day.getUTCFullYear(), 0, 1)) / 86_400_000 + 1) / 7);
  return `${day.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

/** The first ISO week that starts after a date: a fighter added on that date joins week-keyed draws then, so the week
 * already under way (and every earlier one) never changes. */
export const firstWeekAfter = (date = new Date()) => isoWeek(new Date(date.getFullYear(), date.getMonth(), date.getDate() + 7));

/**
 * The reserved "coming soon" ID that fits a fighter (content/packs.json level rewards: the four examiners), by a word of
 * the fighter's name in the placeholder's name, else the next free DDB-CHR-CORE number.
 */
export function proposeFighterId(fighter, reserved, taken) {
  const wordsOf = (text) => String(text ?? "").toLowerCase().split(/[^a-z0-9]+/).filter((word) => word.length > 2 && word !== "the");
  // Words every reserved placeholder shares ("examiner") say nothing about which one this is.
  const shared = new Set(wordsOf(reserved[0]?.name).filter((word) => reserved.every((entry) => wordsOf(entry.name).includes(word))));
  const free = reserved.filter((entry) => !taken.has(entry.catalogId));
  for (const source of [fighter?.fighter, fighterName(fighter)]) {
    const words = new Set(wordsOf(source).filter((word) => !shared.has(word)));
    const match = free.find((entry) => wordsOf(entry.name).some((word) => words.has(word)));
    if (match) return match.catalogId;
  }
  const numbers = [...taken, ...reserved.map((entry) => entry.catalogId)].map((id) => Number(String(id).match(/^DDB-CHR-CORE-(\d{3})$/)?.[1] ?? 0));
  return `DDB-CHR-CORE-${String(Math.max(0, ...numbers) + 1).padStart(3, "0")}`;
}

/** The Character card row, in content/cards.json's shape. */
export function characterRow(fighter, catalogId, { rulesVersion, catalogOrder, addedWeek = null }) {
  const card = fighter.card;
  const slug = fighterSlug(card.name);
  const stats = card.stats ?? {};
  return {
    id: `core-character-${slug}`, lineage: "Dojo Original", chiCost: null,
    details: { "Card Name": card.name, "Rules Text": card.rulesText, "Flavor Text": card.flavorText ?? "", "Rules Version": rulesVersion },
    buildPaths: [], rulesVersion, name: card.name, cardType: "Character", subtype: "Fighter", category: "Fighter",
    fpCost: "—", focusValue: "—", zone: "—", timing: "Character Setup", rulesText: card.rulesText, flavorText: card.flavorText ?? "",
    ...(card.reminder ? { reminder: card.reminder } : {}), ...(card.weakness ? { weakness: card.weakness } : {}),
    tags: card.tags ?? [], stats: { "Starting HP": String(stats.HP), ATK: String(stats.ATK), DEF: String(stats.DEF), Speed: String(stats.Speed) },
    sourceSheet: "Characters", deck: "Character Deck", catalogOrder, catalogId, availability: "Approved", v2Status: "Approved", sourceRulesVersion: rulesVersion,
    ...(addedWeek ? { addedWeek } : {}),
  };
}

/** A Character card with a fighter errata's fields laid over (stats by name, rules and flavor text). */
export function withFighterErrata(row, set) {
  const next = { ...row, stats: { ...row.stats }, details: { ...row.details } };
  const STAT = { HP: "Starting HP", ATK: "ATK", DEF: "DEF", Speed: "Speed" };
  for (const [name, value] of Object.entries(set.stats ?? {})) next.stats[STAT[name] ?? name] = String(value);
  if (set.rulesText !== undefined) { next.rulesText = set.rulesText; next.details["Rules Text"] = set.rulesText; }
  if (set.flavorText !== undefined) { next.flavorText = set.flavorText; next.details["Flavor Text"] = set.flavorText; }
  if (set.tags !== undefined) next.tags = [...set.tags];
  return next;
}

/**
 * content/cards.json with every playable dropped-in fighter added and every fighter errata applied.
 * @param {object} cardsJson content/cards.json
 * @param {{ fighters: { fighter: object, catalogId: string, addedWeek?: string }[], errata: { catalogId: string, set: object }[] }} drops
 */
export function catalogWithFighters(cardsJson, { fighters = [], errata = [] } = {}) {
  const characters = cardsJson.cards.filter((card) => card.cardType === "Character");
  const rulesVersion = characters[0]?.rulesVersion ?? cardsJson.version;
  let order = Math.max(0, ...cardsJson.cards.map((card) => Number(card.catalogOrder) || 0));
  const known = new Set(cardsJson.cards.map((card) => card.catalogId));
  const added = fighters.filter(({ catalogId }) => !known.has(catalogId)).map(({ fighter, catalogId, addedWeek }) => characterRow(fighter, catalogId, { rulesVersion, catalogOrder: (order += 1), addedWeek }));
  const patches = new Map(errata.filter((entry) => /^DDB-CHR-/.test(entry.catalogId)).map((entry) => [entry.catalogId, entry.set]));
  if (!added.length && !patches.size) return cardsJson;
  const cards = [...cardsJson.cards, ...added].map((card) => (patches.has(card.catalogId) ? withFighterErrata(card, patches.get(card.catalogId)) : card));
  const counts = { ...(cardsJson.counts ?? {}) };
  if (added.length && typeof counts.Character === "number") counts.Character += added.length;
  return { ...cardsJson, cards, total: cards.length, ...(cardsJson.counts ? { counts } : {}) };
}

/** The Character card-effect family (content/card-effects/characters.json) with each added fighter's ability. */
export function characterEffectsWith(registry, fighters = []) {
  if (!fighters.length) return registry;
  const cards = { ...registry.cards };
  for (const { fighter, catalogId } of fighters) {
    if (cards[catalogId]) continue;
    cards[catalogId] = { name: fighter.card.name, effects: fighter.card.effects.map((effect, index) => ({ id: effect.id ?? `character-${fighterSlug(fighter.card.name)}-${index + 1}`, ...effect })) };
  }
  return { ...registry, cards };
}

/** A name or catalog ID as a catalog ID, from the roster by name (case-insensitive). */
const idOfName = (nameToId, value) => (/^DDB-CHR-/.test(String(value)) ? value : nameToId.get(String(value).toLowerCase()) ?? null);

/**
 * The Personnel File (app/data/living-dojo/fighters/<id>.json), the voice (voices/<id>.json) and the index entry for a
 * dropped-in fighter. `nameToId` maps every fighter's name (the roster plus the drops) to its catalog ID.
 */
export function personnelRecords(fighter, catalogId, nameToId) {
  const personnel = fighter.personnel ?? {};
  const name = fighter.card.name;
  const delivery = personnel.delivery ?? "spoken";
  const number = catalogId.slice(-3);
  const speaker = (value) => (String(value).toLowerCase() === String(fighter.fighter ?? "").toLowerCase() ? catalogId : idOfName(nameToId, value) ?? catalogId);
  const relationships = [], conversations = [];
  for (const relation of personnel.relationships ?? []) {
    const targetId = idOfName(nameToId, relation.with);
    if (!targetId) continue;
    const id = `rel-${number}-${targetId.slice(-3)}`;
    const talks = (relation.banter ?? []).filter((entry) => (entry.turns ?? []).length).map((entry, index) => ({
      id: `${id}-banter-${String(index + 1).padStart(2, "0")}`, relationshipId: id, fighters: [catalogId, targetId], context: "pre_match", variant: entry.variant ?? "first_or_general",
      turns: entry.turns.map((turn) => ({ speakerId: speaker(turn.speaker), text: turn.text, delivery })),
    }));
    conversations.push(...talks);
    relationships.push({ id, type: relation.type, title: relation.title ?? "", sharedHistory: relation.sharedHistory ?? "", intensity: relation.intensity ?? 2, targetId, targetName: [...nameToId].find(([, value]) => value === targetId)?.[0] ?? targetId, conversationIds: talks.map((talk) => talk.id) });
  }
  const profile = personnel.profile ?? {};
  const classified = [
    profile.confidential && { id: `${catalogId}-confidential-01`, classification: "confidential", unlock: { kind: "campaign_completed", fighterId: catalogId }, text: profile.confidential },
    profile.highlyClassified && { id: `${catalogId}-classified-01`, classification: "highly_classified", unlock: { kind: "fighter_mastered", fighterId: catalogId, requiresCampaignCompleted: true }, text: profile.highlyClassified },
  ].filter(Boolean);
  const junior = Boolean(fighter.junior ?? personnel.junior);
  const dossier = {
    schemaVersion: 6, id: catalogId, name, delivery, junior, biography: { ...(personnel.biography ?? {}) },
    profile: { public: { ...(profile.public ?? {}) }, classified, ...(profile.voiceGuide ? { voiceGuide: profile.voiceGuide } : {}) },
    relationships, conversations,
    sayings: (personnel.sayings ?? []).map((saying, index) => ({ id: `${catalogId}-add-saying-${String(index + 1).padStart(3, "0")}`, context: saying.context, text: saying.text })),
    campaign: null, caseFileIds: [], incidentIds: [],
    cardLore: (personnel.cardLore ?? []).map((entry, index) => ({ id: `card-lore-${number}-add-${index + 1}`, cardCatalogId: entry.cardCatalogId ?? "", cardName: entry.card ?? entry.cardName ?? "", relationship: entry.relationship ?? "practitioner", lore: entry.lore ?? "" })),
  };
  const voice = {
    schemaVersion: 6, id: catalogId, delivery, junior,
    rivals: (personnel.rivals ?? []).map((value) => idOfName(nameToId, value)).filter(Boolean),
    lines: (personnel.lines ?? []).map((line, index) => ({ id: `${catalogId}-add-${String(index + 1).padStart(3, "0")}`, context: line.context, text: line.text, ...(line.targetId ? { targetId: line.targetId } : {}), audience: junior ? "junior_safe" : line.audience ?? "general_teen_plus", delivery: line.delivery ?? delivery, weight: line.weight ?? 1 })),
    reactive: [],
    conversations: conversations.map((talk) => ({ id: talk.id, fighters: talk.fighters, context: talk.context, variant: talk.variant, priority: 80, weight: 1, audience: junior ? "junior_safe" : "general_teen_plus", conditions: { pairExact: true, modeNot: "campaign", minPriorPairMatches: talk.variant.startsWith("rematch") ? 1 : 0 }, turns: talk.turns.map((turn) => ({ ...turn, targetId: turn.speakerId === catalogId ? talk.fighters[1] : catalogId })) })),
  };
  const indexEntry = { id: catalogId, name, arcTitle: personnel.biography?.arcTitle ?? null, motivation: personnel.biography?.motivation ?? "", campaignTitle: null, nodes: 0, relationships: relationships.length, caseFileIds: [] };
  return { dossier, voice, indexEntry };
}
