// The fighter importer's file step (run by npm run game:generate): writes each playable dropped-in fighter's Personnel
// File and voice into app/data/living-dojo (fighters/<id>.json, voices/<id>.json) and lists it in index.json, so the
// Personnel cabinet, banter and the roster find it like any other fighter. Idempotent: the same drops write the same
// files, and a fighter whose file was removed leaves again. The records come from engine/content/fighter-import.mjs personnelRecords.
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { personnelRecords } from "../../engine/content/fighter-import.mjs";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const readJson = (path) => JSON.parse(readFileSync(`${ROOT}/${path}`, "utf8"));
const writeJson = (path, value) => writeFileSync(`${ROOT}/${path}`, `${JSON.stringify(value)}\n`);

/** Every fighter's name (and the short name before a comma) to its catalog ID: the roster plus the drops. */
export function rosterNames(drops) {
  const names = new Map();
  const add = (name, id) => { names.set(name.toLowerCase(), id); const short = name.split(",")[0].trim().toLowerCase(); if (!names.has(short)) names.set(short, id); };
  for (const card of readJson("content/cards.json").cards.filter((card) => card.cardType === "Character")) add(card.name, card.catalogId);
  for (const { fighter, catalogId } of drops) { add(fighter.card.name, catalogId); if (fighter.fighter) add(fighter.fighter, catalogId); }
  return names;
}

/** Writes the records of every dropped-in fighter; returns their catalog IDs. */
export function importFighters(drops) {
  const names = rosterNames(drops);
  const index = readJson("app/data/living-dojo/index.json");
  const ids = new Set(drops.map(({ catalogId }) => catalogId));
  // A fighter whose drop-in file was removed leaves the cabinet too: only base fighters and current drops stay.
  const base = new Set(readJson("content/cards.json").cards.map((card) => card.catalogId));
  const gone = index.fighters.map((entry) => entry.id).filter((id) => !base.has(id) && !ids.has(id));
  for (const id of gone) for (const dir of ["fighters", "voices"]) rmSync(`${ROOT}/app/data/living-dojo/${dir}/${id}.json`, { force: true });
  if (!drops.length && !gone.length) return [];
  const entries = index.fighters.filter((entry) => !ids.has(entry.id) && !gone.includes(entry.id));
  const juniors = new Set((index.juniorFighterIds ?? []).filter((id) => !ids.has(id) && !gone.includes(id)));
  for (const { fighter, catalogId } of drops) {
    const { dossier, voice, indexEntry } = personnelRecords(fighter, catalogId, names);
    writeJson(`app/data/living-dojo/fighters/${catalogId}.json`, dossier);
    writeJson(`app/data/living-dojo/voices/${catalogId}.json`, voice);
    entries.push(indexEntry);
    if (dossier.junior) juniors.add(catalogId);
  }
  writeJson("app/data/living-dojo/index.json", { ...index, juniorFighterIds: [...juniors], fighters: entries });
  return [...ids];
}
