// Every Boss Profile has a standee cutout (app/assets/fighters/<boss>/portrait.webp), so the mat never
// falls back to showing a printed card in the Boss's place.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";

// The Boss Profiles are the Second Printing's (content/editions/second-printing/runtime.json).
const cards = JSON.parse(readFileSync(new URL("../../content/editions/second-printing/runtime.json", import.meta.url), "utf8")).cards;
const slug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

test("each Boss Profile has a fighter cutout named after it", () => {
  // The Regional Manager (the Quarterly Review's Boss) is pictured as the week's fighter, so it has no cutout of its own.
  const bosses = cards.filter((card) => card.subtype === "Boss Profile" && !card.tags?.includes("Quarterly Review"));
  assert.ok(bosses.length >= 10);
  const missing = bosses.filter((card) => !existsSync(new URL(`../../app/assets/fighters/${slug(card.name)}/portrait.webp`, import.meta.url))).map((card) => card.name);
  assert.deepEqual(missing, []);
});
