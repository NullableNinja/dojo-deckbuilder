// Paper-Fu agent names and screen names (docs/accounts-plan.md, "Agent names"): the word data, every pair the generator
// can deal (none offensive or awkward), stable seeds and numbers, the screen-name rules and their folding, the identity
// a stored profile describes (new, older and custom profiles), plain-text names, and the profile table's SQL in step
// with the site's lists.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import { AGENT_ADJECTIVES, AGENT_NOUNS, DISCRIMINATOR_MAX, agentNameFor, discriminatorFor, formatHandle, isAgentSeed, isAwkwardPair, newAgentSeed } from "../../app/platform/agent-name.ts";
import { generatedIdentity, handleOf, hasStoredIdentity, identityFromRecord, renamedIdentity } from "../../app/platform/agent-identity.ts";
import { MODERATION, NAME_LETTERS, isBlockedNumber, moderationProblem, moderationWords, normalizeScreenName, validateScreenName } from "../../app/platform/screen-name.ts";
import { cleanName } from "../../app/play/friend-duel.ts";

const data = JSON.parse(readFileSync(new URL("../../content/agent-names.json", import.meta.url), "utf8"));
const dealtPairs = () => AGENT_ADJECTIVES.flatMap((adjective) => AGENT_NOUNS.filter((noun) => !isAwkwardPair(adjective, noun)).map((noun) => `${adjective} ${noun}`));

test("the word lists: at least 150 of each, single Title Case words, no repeats, no overlap, all clean", () => {
  for (const [label, words] of [["adjectives", data.adjectives], ["nouns", data.nouns]]) {
    assert.ok(words.length >= 150, `${label}: ${words.length}`);
    assert.equal(new Set(words.map((word) => word.toLowerCase())).size, words.length, `${label} repeat a word`);
    for (const word of words) {
      assert.match(word, /^[A-Z][a-z]+$/, word);
      assert.ok(word.length <= 12, `${word} leaves too little room for a pair`);
      assert.notEqual(moderationProblem(word), "blocked", `${word} trips the word lists`); // reserved words are checked per pair below
    }
  }
  assert.deepEqual(data.adjectives.filter((word) => data.nouns.includes(word)), []);
  for (const [adjective, noun] of data.awkwardPairs) assert.ok(data.adjectives.includes(adjective) && data.nouns.includes(noun), `${adjective} ${noun}`);
});

test("hundreds of millions of handles, and every pair the generator can deal is clean, fits and reads well", () => {
  const pairs = dealtPairs();
  assert.ok(pairs.length * DISCRIMINATOR_MAX > 200_000_000, `${pairs.length} pairs`);
  assert.ok(pairs.length > AGENT_ADJECTIVES.length * AGENT_NOUNS.length * 0.98, "only a handful of pairs are set aside");
  const roots = MODERATION.blockedRoots;
  for (const name of pairs) {
    assert.deepEqual(validateScreenName(name), { ok: true, name });
    const [adjective, noun] = name.split(" ");
    assert.notEqual(adjective.slice(0, 4).toLowerCase(), noun.slice(0, 4).toLowerCase(), `${name} repeats itself`);
    // Read run together too, so no blocked word hides across the space ("Pen Island").
    const joined = name.toLowerCase().replace(/ /g, "");
    assert.ok(!roots.some((root) => joined.includes(root)), `${name} hides a blocked word`);
  }
  for (const [adjective, noun] of data.awkwardPairs) assert.ok(!pairs.includes(`${adjective} ${noun}`), `${adjective} ${noun} is dealt`);
});

test("a seed always deals the same handle; seeds spread across the lists; the number is 1 to 9999 and never blocked", () => {
  assert.deepEqual(agentNameFor(123456789), agentNameFor(123456789));
  assert.equal(formatHandle({ name: "Laminated Tiger", discriminator: 42 }), "Laminated Tiger #0042");
  const handles = new Set(), adjectives = new Set(), nouns = new Set();
  for (let seed = 0; seed < 20_000; seed += 1) {
    const dealt = agentNameFor(seed * 2654435761 >>> 0);
    handles.add(formatHandle(dealt));
    const [adjective, noun] = dealt.name.split(" ");
    adjectives.add(adjective); nouns.add(noun);
    assert.ok(dealt.discriminator >= 1 && dealt.discriminator <= DISCRIMINATOR_MAX && !isBlockedNumber(String(dealt.discriminator)));
    assert.equal(dealt.discriminator, discriminatorFor(seed * 2654435761 >>> 0));
  }
  assert.ok(handles.size > 19_950, `${handles.size} distinct handles from 20,000 seeds`);
  assert.equal(adjectives.size, AGENT_ADJECTIVES.length, "every adjective gets dealt");
  assert.ok(nouns.size >= AGENT_NOUNS.length - 2, "nearly every noun gets dealt");
  for (let draw = 0; draw < 50; draw += 1) assert.ok(isAgentSeed(newAgentSeed()));
  assert.ok(!isAgentSeed(-1) && !isAgentSeed(2 ** 32) && !isAgentSeed(1.5) && !isAgentSeed("7"));
});

test("screen names: 3 to 24 characters, Latin letters, digits, spaces and . - ' _, symbols apart", () => {
  for (const name of ["Tommy", "Agent 47", "José Núñez", "Zoë", "O'Malley", "Ink_Fist", "Dr. Staple", "Mary-Kate", "Dr. Ink", "Laminated Tiger", "abc", "A".repeat(24), "Grass Hitter", "Knight", "Classy Lass"]) {
    assert.deepEqual(validateScreenName(name), { ok: true, name }, name);
  }
  const problems = {
    "too-short": ["", "  ", "Al", "😀"],
    "too-long": ["A".repeat(25)],
    characters: ["<b>Tiger</b>", "Tiger & Lotus", "Ninja 👊", "Иван", "Tiger#4821", "a\"b\"c", "Tiger/Lotus"],
    "no-letter": ["12345"],
    shape: ["-Tiger", "Tiger.", "Ti--ger", "Ti .ger", "Ti- ger", "_abc"],
  };
  for (const [problem, names] of Object.entries(problems)) for (const name of names) assert.equal(validateScreenName(name).problem, problem, name);
  assert.equal(validateScreenName("  Laminated    Tiger ").name, "Laminated Tiger", "spaces collapse");
  assert.equal(validateScreenName("O’Malley").name, "O'Malley", "curly apostrophes file as straight ones");
});

test("look-alikes, invisible characters, digits for letters and stretched or spaced letters do not slip past", () => {
  assert.equal(normalizeScreenName("Аdmin"), "Admin", "Cyrillic A");
  assert.equal(normalizeScreenName("ｌａｍｉｎａｔｅｄ"), "laminated", "fullwidth");
  assert.equal(normalizeScreenName("𝐓𝐢𝐠𝐞𝐫"), "Tiger", "maths bold");
  assert.equal(normalizeScreenName("ᴛɪɢᴇʀ"), "tiger", "small capitals");
  assert.equal(normalizeScreenName("Ti​ger‮"), "Tiger", "zero-width and direction overrides");
  assert.deepEqual(moderationWords("f u c k ninja"), ["fuck", "ninja"]);
  const reserved = ["admin", "Аdmin", "ａｄｍｉｎ", "SuperAdmin", "Admin Bob", "Moderator", "M0derator", "Staff", "Official Tiger", "Paper-Fu Agent", "Paper Fu", "P4per Fu", "Player 1", "Field Agent", "Guest", "the department"];
  for (const name of reserved) assert.equal(validateScreenName(name).problem, "reserved", name);
  const blocked = ["shit", "5h1t", "shiiiit", "Sh1iiit Ninja", "f u c k", "f.u.c.k", "Ass Kicker", "a55", "Tiger 1488", "Tiger 69", "Lotus 0420", "Bitchy Tiger", "Nаzi Tiger"];
  for (const name of blocked) assert.equal(validateScreenName(name).problem, "blocked", name);
  assert.equal(validateScreenName("Badminton Ace").ok, true, "a reserved word inside another word is fine");
});

test("a new profile is dealt a name; an older one keeps a name its player chose; a dealt name never changes by itself", () => {
  const fresh = identityFromRecord({}, 77);
  assert.deepEqual(fresh, generatedIdentity(77));
  assert.equal(fresh.displayName, agentNameFor(77).name);
  for (const oldDefault of ["Paper-Fu Agent", "paper fu agent", "Dojo Agent", "", "   "]) {
    assert.deepEqual(identityFromRecord({ displayName: oldDefault }, 9), generatedIdentity(9), JSON.stringify(oldDefault));
  }
  assert.deepEqual(identityFromRecord({ displayName: " Tommy " }, 9), { displayName: "Tommy", nameSource: "custom", agentSeed: 9 });
  assert.equal(identityFromRecord({ displayName: "A name typed long before the rules arrived" }, 9).displayName.length, 36, "older custom names keep the old limit");
  assert.equal(identityFromRecord({ displayName: "Ti‮ger" }, 9).displayName, "Tiger", "never stored with direction overrides");
  // A stored generated name stays, even if the seed would deal another now (the word lists grew).
  assert.deepEqual(identityFromRecord({ displayName: "Laminated Tiger", nameSource: "generated", agentSeed: 5 }, 9), { displayName: "Laminated Tiger", nameSource: "generated", agentSeed: 5 });
  // ...unless its words were withdrawn: then the seed deals again.
  assert.deepEqual(identityFromRecord({ displayName: "Shitty Tiger", nameSource: "generated", agentSeed: 5 }, 9), generatedIdentity(5));
  assert.equal(hasStoredIdentity(fresh), true);
  assert.equal(hasStoredIdentity({ displayName: "Tommy" }), false);
  assert.match(handleOf(fresh), /^[A-Z][a-z]+ [A-Z][a-z]+ #\d{4}$/);
});

test("filing your own name: refused names leave the identity alone; a filed one keeps the seed and its number", () => {
  const agent = generatedIdentity(31337);
  const refused = renamedIdentity(agent, "Admin");
  assert.equal(refused.check.ok, false);
  assert.equal(refused.identity, agent);
  const filed = renamedIdentity(agent, "  Stapled   Lotus ");
  assert.deepEqual(filed.identity, { displayName: "Stapled Lotus", nameSource: "custom", agentSeed: 31337 });
  assert.equal(handleOf(filed.identity).split("#")[1], handleOf(agent).split("#")[1]);
});

test("names are plain text: never put into HTML, and a friend's name from a link is cleaned", () => {
  const offenders = readdirSync(new URL("../../app/", import.meta.url), { recursive: true }).filter((file) => /\.tsx$/.test(file))
    .filter((file) => /dangerouslySetInnerHTML/.test(readFileSync(new URL(`../../app/${file}`, import.meta.url), "utf8")));
  assert.deepEqual(offenders.filter((file) => !/^(profile-save|story-|card-forge|forge-)/.test(file.split("/").pop())), [], "only the QR code (an SVG the site draws) uses raw HTML here");
  assert.equal(cleanName("Ti‮ger​  Lotus", "Field Agent"), "Tiger Lotus");
  assert.equal(cleanName(undefined, "Field Agent"), "Field Agent");
  assert.equal(cleanName({ evil: true }, "Field Agent"), "Field Agent");
  assert.equal([...cleanName("x".repeat(40), "")].length, 24);
});

test("the profile table checks the same letters, words and numbers as the site", () => {
  const doc = readFileSync(new URL("../../docs/supabase-setup.md", import.meta.url), "utf8");
  const sql = doc.match(/```sql\n(-- Migration 2 \(agent profiles\)[\s\S]*?)```/)[1];
  const arrays = [...sql.matchAll(/array\[([^\]]*)\]/g)].map((match) => match[1].split(",").map((item) => item.trim().replace(/^'|'$/g, "")));
  const has = (list) => arrays.some((entry) => entry.length === list.length && list.every((item) => entry.includes(item)));
  assert.ok(has([...MODERATION.blockedWords, ...MODERATION.reservedWords]), "whole words");
  assert.ok(has(MODERATION.blockedRoots), "blocked roots");
  assert.ok(has([...MODERATION.reservedRoots.map((root) => `^${root}`), ...MODERATION.reservedRoots.map((root) => `${root}$`)]), "reserved roots");
  assert.ok(has(MODERATION.reservedNames), "reserved names");
  assert.ok(has(MODERATION.blockedNumbers), "blocked numbers in names");
  assert.ok(has(MODERATION.blockedNumbers.filter((number) => Number(number) <= DISCRIMINATOR_MAX)), "numbers never dealt");
  assert.equal(sql.split(`[${NAME_LETTERS}0-9]`).length - 1, 4, "the name pattern uses the site's letters");
  assert.ok(sql.includes(`display_name ~ '[${NAME_LETTERS}]'`), "at least one letter");
  assert.match(sql, /char_length\(display_name\) between 3 and 24/);
  assert.match(sql, /discriminator between 1 and 9999/);
});
