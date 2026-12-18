#!/usr/bin/env node
// Art counts for the owner's summary (docs/qa/art-counts-2026-12.md): every fighter's pose frames, portrait (the
// transparent cut-out the mat and the Desk use) and profile avatar; card art for each printing; Boss art; what is
// missing or a placeholder; and what is waiting on ChatGPT. Read from the canon and the asset folders, the way the game
// finds them (app/mat/fighter-art.ts, app/mat/fighter-sprites.ts, app/cards/card-art.ts). Report only; changes nothing.
//   node --experimental-strip-types --no-warnings scripts/measure/art-counts.mjs                # print the report
//   node --experimental-strip-types --no-warnings scripts/measure/art-counts.mjs --out FILE     # write it
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DIALOGUE_POSES, PACK_ORDER, poseFromFileName } from "../../app/mat/pose-ids.ts";
import { presentationSlug, spriteFolderOwner } from "../../app/mat/slug.ts";

const ROOT = new URL("../../", import.meta.url).pathname;
const at = (...parts) => join(ROOT, ...parts);
const json = (path) => JSON.parse(readFileSync(at(path), "utf8"));
const files = (path, ending = ".webp") => (existsSync(at(path)) ? readdirSync(at(path)).filter((name) => name.endsWith(ending)) : []);
const folders = (path) => readdirSync(at(path), { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name);
const mark = (yes) => (yes ? "yes" : "**missing**");

const CARDS = json("content/editions/second-printing/cards.json").cards;
const PRINTING_ART = new Set(files("app/assets/editions/second-printing").map((name) => name.replace(/\.webp$/, "").toUpperCase()));
const FIGHTER_DIR = "app/assets/fighters";
const AVATARS = new Set([...files("app/assets/characters"), ...files("app/assets/characters/core-roster")].map((name) => name.replace(/\.webp$/, "")));

/** The sprite folders that belong to a fighter: its own, and any the loader maps to it (app/mat/slug.ts). */
const spriteFoldersOf = (slug) => folders(FIGHTER_DIR).filter((folder) => spriteFolderOwner(folder) === slug);

/** Which of the 32 pack poses and 12 dialogue poses a fighter's sprites hold (the half-size twins are copies). */
function spriteCoverage(slug) {
  const poses = new Set(spriteFoldersOf(slug).flatMap((folder) => [...files(`${FIGHTER_DIR}/${folder}/sprites`), ...files(`${FIGHTER_DIR}/${folder}/sprites`, ".png")]
    .map((name) => poseFromFileName(name, folder))).filter(Boolean));
  const missing = PACK_ORDER.filter((pose) => !poses.has(pose));
  return { pack: PACK_ORDER.length - missing.length, dialogue: DIALOGUE_POSES.filter((pose) => poses.has(pose)).length, ready: poses.has("ready-stance"), missing };
}

/** One row per fighter: every Character card of the printing the game deals, matched to its art folder by name. */
function fighterRows() {
  const known = new Set(folders(FIGHTER_DIR));
  const rows = CARDS.filter((card) => card.cardType === "Character").map((card) => {
    const slug = presentationSlug(card.name);
    const sprites = spriteCoverage(slug);
    return { name: card.name, id: card.catalogId, slug, folder: known.has(slug), portrait: existsSync(at(FIGHTER_DIR, slug, "portrait.webp")), avatar: AVATARS.has(slug), cardArt: PRINTING_ART.has(card.catalogId), ...sprites };
  });
  const matched = new Set(rows.map((row) => row.slug));
  const others = [...known].filter((slug) => !matched.has(spriteFolderOwner(slug))).sort().map((slug) => ({ slug, portrait: existsSync(at(FIGHTER_DIR, slug, "portrait.webp")), ...spriteCoverage(slug) }));
  return { rows, others };
}

function fighterTable({ rows, others }) {
  const missingList = (row) => (row.pack === 0 ? "all 32" : row.missing.length ? row.missing.join(", ") : "none");
  const lines = ["| Fighter | Catalog ID | Ready Stance | Pack poses (of 32) | Dialogue (of 12) | Portrait / cut-out | Avatar | Card art | Pack poses missing |", "|---|---|---|---|---|---|---|---|---|"];
  for (const row of rows) lines.push(`| ${row.name} | ${row.id} | ${mark(row.ready)} | ${row.pack} | ${row.dialogue} | ${mark(row.portrait)} | ${row.avatar ? "yes" : "no"} | ${mark(row.cardArt)} | ${missingList(row)} |`);
  const extra = others.map((row) => `| \`${row.slug}\` | ${row.portrait ? "yes" : "no"} | ${row.pack} | ${row.dialogue} |`);
  return [...lines, "", "Folders in `app/assets/fighters/` that no Character card of the printing names (Bosses, examiners and story cast drawn with the same convention):", "", "| Folder | Portrait | Pack poses (of 32) | Dialogue (of 12) |", "|---|---|---|---|", ...extra].join("\n");
}

/** Card art for the printing the game deals: an art file by catalog ID, else a cast stand-in, else "Art in progress". */
function printingTable() {
  const byType = new Map();
  for (const card of CARDS) {
    const key = card.cardType === "Boss" ? `Boss · ${card.subtype}` : card.cardType;
    const row = byType.get(key) ?? { cards: 0, art: 0, cast: 0, none: 0 };
    row.cards += 1;
    if (PRINTING_ART.has(card.catalogId)) row.art += 1; else if (card.art?.castIds?.length) row.cast += 1; else row.none += 1;
    byType.set(key, row);
  }
  const total = [...byType.values()].reduce((sum, row) => ({ cards: sum.cards + row.cards, art: sum.art + row.art, cast: sum.cast + row.cast, none: sum.none + row.none }), { cards: 0, art: 0, cast: 0, none: 0 });
  const lines = ["| Card type | Cards | Own art | Cast stand-in (placeholder) | \"Art in progress\" (placeholder) |", "|---|---|---|---|---|"];
  for (const [type, row] of [...byType].sort(([a], [b]) => a.localeCompare(b))) lines.push(`| ${type} | ${row.cards} | ${row.art} | ${row.cast} | ${row.none} |`);
  lines.push(`| **All** | **${total.cards}** | **${total.art}** | **${total.cast}** | **${total.none}** |`);
  return { table: lines.join("\n"), total };
}

/** Boss art outside the cards: the mat strip's parts and icons, and the Corporate Ladder's floor bosses. */
function bossArt() {
  const roster = json("content/bosses/roster.json").roster;
  const mat = files("app/assets/bosses");
  const ladder = files("app/assets/ladder/bosses");
  const profiles = roster.map((entry) => entry.profile);
  const profileCards = CARDS.filter((card) => profiles.includes(card.catalogId));
  return [
    `- **Boss roster:** ${roster.length} Boss profiles (\`content/bosses/roster.json\`); ${profileCards.filter((card) => PRINTING_ART.has(card.catalogId)).length} have their own card art.`,
    `- **Boss mat art** (\`app/assets/bosses/\`): ${mat.length} files: ${mat.map((name) => name.replace(/\.webp$/, "")).join(", ")}.`,
    `- **Corporate Ladder floor bosses** (\`app/assets/ladder/bosses/\`): ${ladder.length} of ${ladder.length} floors drawn: ${ladder.map((name) => name.replace(/\.webp$/, "")).join(", ")}.`,
  ].join("\n");
}

/** The queue in docs/for-chatgpt/ACTIVE-REQUESTS.md §3: one line per request, with its mark and status as filed. */
function chatGptQueue() {
  const text = readFileSync(at("docs/for-chatgpt/ACTIVE-REQUESTS.md"), "utf8");
  const queue = text.slice(text.indexOf("## 3. The queue"), text.indexOf("## 4."));
  const rows = queue.split("\n").filter((line) => /^\| AR-[A-Z]+-\d+ \|/.test(line)).map((line) => line.split("|").map((cell) => cell.trim()));
  const lines = ["| ID | Request | Mark | Status (as filed) |", "|---|---|---|---|"];
  for (const [, id, request, , markCell, status] of rows) lines.push(`| ${id} | ${(request.match(/\*\*(.+?)\*\*/)?.[1] ?? request).replace(/[:.]$/, "").replace(/\|/g, "/")} | ${markCell} | ${status || "open"} |`);
  return { table: lines.join("\n"), count: rows.length };
}

function summary(fighters, printing, queue) {
  const { rows } = fighters;
  const full = rows.filter((row) => row.pack === PACK_ORDER.length).length;
  const none = rows.filter((row) => row.pack === 0);
  return [
    `| What | Count |`, `|---|---|`,
    `| Fighters (Character cards in the Second Printing) | ${rows.length} |`,
    `| …with Ready Stance | ${rows.filter((row) => row.ready).length} |`,
    `| …with a complete 32-pose pack | ${full} |`,
    `| …with some poses, pack incomplete | ${rows.length - full - none.length} |`,
    `| …with no pose frames (portrait stands in on the mat) | ${none.length}${none.length ? `: ${none.map((row) => row.name).join(", ")}` : ""} |`,
    `| …with dialogue poses (any of 12) | ${rows.filter((row) => row.dialogue > 0).length} |`,
    `| …with a portrait / cut-out | ${rows.filter((row) => row.portrait).length} |`,
    `| …with a profile avatar | ${rows.filter((row) => row.avatar).length} |`,
    `| Second Printing cards with their own art | ${printing.total.art} of ${printing.total.cards} |`,
    `| Second Printing cards on a placeholder (cast stand-in or "Art in progress") | ${printing.total.cast + printing.total.none} |`,
    `| Requests open with ChatGPT (ACTIVE-REQUESTS §3) | ${queue.count} |`,
  ].join("\n");
}

function report() {
  const fighters = fighterRows();
  const printing = printingTable();
  const queue = chatGptQueue();
  return `# Art counts, December 2026

Generated by \`node --experimental-strip-types --no-warnings scripts/measure/art-counts.mjs --out docs/qa/art-counts-2026-12.md\`
from the canon and the asset folders, the way the game finds its art. Re-run it after an art delivery; do not edit the
tables by hand. Brief item 6 (the owner's final summary).

## Summary

${summary(fighters, printing, queue)}

## Fighters

A fighter's pose frames are its \`app/assets/fighters/<slug>/sprites/\` files read as the 32-pose pack contract
(\`PACK_ORDER\`, \`01-ready-stance\` … \`32-defeat\`) plus the 12 dialogue poses (\`33-talk\` … \`44-shrug\`). A missing pose
falls back to its closest substitute, then Ready Stance, then the portrait (\`content/fighter-poses/fallbacks.json\`). The
portrait (\`portrait.webp\`, transparent) is the cut-out the mat, the Desk and the Face-off use. Avatars
(\`app/assets/characters/\`) are the profile pictures, curated separately and not required for a playable fighter.

${fighterTable(fighters)}

## Card art per printing

The game deals one printing, the **Second Printing** (\`content/edition-policy.json\`, cut-over M12). The original printing is
retired with its art; none of its card art ships. Card art is one file per catalog ID in
\`app/assets/editions/second-printing/\`; without one, a card draws its cast stand-in (\`app/assets/editions/cast/\`), else
an "Art in progress" label.

${printing.table}

## Boss art

${bossArt()}

## Waiting on ChatGPT

The open queue as filed in [docs/for-chatgpt/ACTIVE-REQUESTS.md](../for-chatgpt/ACTIVE-REQUESTS.md) §3 (counts and the
order to send are in [ART_REQUESTS.md](../../ART_REQUESTS.md)). The tables above show what has landed.

${queue.table}
`;
}

const args = process.argv.slice(2);
const out = args.includes("--out") ? args[args.indexOf("--out") + 1] : null;
const text = report();
if (out) writeFileSync(at(out), text); else process.stdout.write(text);
