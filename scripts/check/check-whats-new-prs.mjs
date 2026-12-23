#!/usr/bin/env node
// What's new says only what is live (docs/decisions/whats-new/README.md, WN-11): every pull request an entry lists in
// `prs` must be merged. Asks GitHub through the gh CLI (signed in), so it runs by hand when the file changes, not in
// the offline test tier.
//
//   npm run whats-new:check           exit 1 if any listed pull request is not merged
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const REPO = "NullableNinja/dojo-deckbuilder";
const { entries } = JSON.parse(readFileSync(new URL("../../content/whats-new.json", import.meta.url), "utf8"));
/** When the pull request merged, or "" while it is open or closed unmerged. Throws when gh cannot ask. */
const mergedAt = (number) => execFileSync("gh", ["api", `repos/${REPO}/pulls/${number}`, "--jq", ".merged_at // \"\""], { encoding: "utf8" }).trim();

const unmerged = [];
for (const entry of entries) {
  for (const number of entry.prs) if (!mergedAt(number)) unmerged.push(`"${entry.title}" lists #${number}, which is not merged`);
}
if (unmerged.length) {
  console.error(`whats-new: ${unmerged.length} entr${unmerged.length === 1 ? "y says" : "ies say"} what is not live yet:\n  ${unmerged.join("\n  ")}`);
  process.exit(1);
}
console.log(`whats-new: every pull request the ${entries.length} entries list is merged.`);
