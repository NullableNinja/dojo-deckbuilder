// Living Dojo (LD-01/LD-04): projected content matches the roster, chapters are recorded once, records and case files
// open on the right progress, and old or broken saves load safely.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { campaignDone, caseAccess, completeNode, emptyLivingSave, parseLivingSave, unlocked } from "../../app/career/living-dojo.ts";

const dir = new URL("../../app/data/living-dojo/", import.meta.url);
const index = JSON.parse(readFileSync(new URL("index.json", dir), "utf8"));
const archive = JSON.parse(readFileSync(new URL("archive.json", dir), "utf8"));
const cards = JSON.parse(readFileSync(new URL("../../app/data/cards.json", import.meta.url), "utf8")).cards;
const dossier = (id) => JSON.parse(readFileSync(new URL(`fighters/${id}.json`, dir), "utf8"));

test("every fighter in the catalog has one dossier, with a three-chapter campaign", () => {
  const characters = cards.filter((card) => card.cardType === "Character").map((card) => card.catalogId).sort();
  assert.deepEqual(index.fighters.map((entry) => entry.id).sort(), characters);
  assert.equal(readdirSync(new URL("fighters/", dir)).length, characters.length);
  // A fighter dropped in content/additions/fighters/ (scripts/build/import-fighters.mjs) has a Personnel File but no classic
  // campaign: Story arcs are its story.
  const base = new Set(JSON.parse(readFileSync(new URL("../../content/cards.json", import.meta.url), "utf8")).cards.map((card) => card.catalogId));
  for (const { id } of index.fighters) {
    const file = dossier(id);
    assert.equal(file.schemaVersion, 6);
    if (!base.has(id)) { assert.equal(file.campaign, null, `${id} is a dropped-in fighter`); continue; }
    assert.equal(file.campaign.nodes.length, 3, `${id} has three chapters`);
    for (const node of file.campaign.nodes) assert.ok(characters.includes(node.opponentId), `${node.id} faces a real fighter`);
  }
});

test("card lore only links cards that exist under that name, and junior pair talk is junior-safe", () => {
  // The lore names a card as it was printed; the Card Library opens the Second Printing card of that catalog ID, which
  // is the same card or its reprint under a new name (content/editions/second-printing/reprints.json).
  const dealt = new Map(JSON.parse(readFileSync(new URL("../../content/editions/second-printing/cards.json", import.meta.url), "utf8")).cards.map((card) => [card.catalogId, card.name]));
  const reprints = JSON.parse(readFileSync(new URL("../../content/editions/second-printing/reprints.json", import.meta.url), "utf8")).cards;
  let lines = 0;
  for (const { id } of index.fighters) {
    const file = dossier(id);
    for (const lore of file.cardLore) {
      lines += 1;
      assert.ok(dealt.has(lore.cardCatalogId), `${lore.cardCatalogId} is a card the Library opens`);
      const reprint = reprints[lore.cardCatalogId];
      assert.ok(dealt.get(lore.cardCatalogId) === lore.cardName || (reprint?.from === lore.cardName && reprint.to === dealt.get(lore.cardCatalogId)), `${lore.cardCatalogId} is ${lore.cardName}, or its reprint`);
    }
    if (file.junior) assert.equal(file.conversations.length === 0 || file.conversations.every((talk) => talk.fighters.includes(id)), true);
  }
  assert.ok(lines > 0, "the dossiers carry card lore, so the links were checked");
});

test("chapters are recorded once and the campaign completes on the last one", () => {
  let save = emptyLivingSave();
  const campaign = dossier(index.fighters[0].id).campaign;
  const id = index.fighters[0].id;
  save = completeNode(save, id, campaign.nodes[0].id, campaign.nodes, "t1");
  assert.equal(completeNode(save, id, campaign.nodes[0].id, campaign.nodes, "t2"), save, "winning a chapter twice changes nothing");
  assert.deepEqual(save.campaigns[id].nodes, [campaign.nodes[0].id]);
  save = completeNode(save, id, campaign.nodes[1].id, campaign.nodes, "t2");
  assert.equal(campaignDone(save, id), false);
  save = completeNode(save, id, campaign.nodes[2].id, campaign.nodes, "t3");
  assert.equal(campaignDone(save, id), true);
  assert.equal(save.campaigns[id].completedAt, "t3");
});

test("a chapter only counts if it belongs to the campaign and its prerequisite is won (ChatGPT audit P07)", () => {
  const campaign = dossier(index.fighters[0].id).campaign;
  const id = index.fighters[0].id;
  const empty = emptyLivingSave();
  assert.equal(completeNode(empty, id, "not-a-chapter", campaign.nodes, "t1"), empty, "an unknown chapter is refused");
  const last = [...campaign.nodes].sort((a, b) => b.order - a.order)[0];
  assert.equal(completeNode(empty, id, last.id, campaign.nodes, "t1"), empty, "the final chapter cannot be filed before its prerequisite");
});

test("records: confidential after the campaign, highly classified after campaign and Gold Seal; cases tease then open", () => {
  const done = new Set(), gold = new Set();
  const facts = { completed: (id) => done.has(id), mastered: (id) => gold.has(id) };
  const file = dossier("DDB-CHR-CORE-001");
  const [confidential, classified] = file.profile.classified;
  assert.equal(unlocked(confidential.unlock, facts), false);
  done.add("DDB-CHR-CORE-001");
  assert.equal(unlocked(confidential.unlock, facts), true);
  assert.equal(unlocked(classified.unlock, facts), false, "mastery is still needed");
  gold.add("DDB-CHR-CORE-001");
  assert.equal(unlocked(classified.unlock, facts), true);
  assert.equal(unlocked({ kind: "something-new" }, facts), false, "unknown gates stay locked");
  const caseFile = archive.caseFiles[0];
  done.clear();
  assert.equal(caseAccess(caseFile, facts), "sealed");
  done.add(caseFile.fighters[0]);
  assert.equal(caseAccess(caseFile, facts), "teaser");
  caseFile.fighters.forEach((id) => done.add(id));
  assert.equal(caseAccess(caseFile, facts), "open");
});

test("old, partial and corrupted saves load safely", () => {
  assert.deepEqual(parseLivingSave(null), emptyLivingSave());
  assert.deepEqual(parseLivingSave("{not json"), emptyLivingSave());
  assert.deepEqual(parseLivingSave(JSON.stringify({ version: 2 })), emptyLivingSave());
  const save = parseLivingSave(JSON.stringify({ version: 1, campaigns: { a: { nodes: ["x", 4] }, b: null, c: { nodes: "nope" } } }));
  assert.deepEqual(save.campaigns, { a: { nodes: ["x"], completedAt: "", startedAt: "" } });
  assert.deepEqual(save.seenPostCredits, []);
});
