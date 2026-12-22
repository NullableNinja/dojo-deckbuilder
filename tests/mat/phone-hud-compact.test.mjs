// The phone mat's fighter strips, compacted (docs/decisions/mobile-mat-hud-compact.md, Mobile-28/29, design study W1-01):
// one 44px row (portrait | the name and first effect over HP | Focus | Stats) and a slim Momentum track; ATK/DEF/SPD,
// every effect, equipment, the hand count and Combos are one tap away in the Stats sheet. The Boss ladder is a three-step
// strip. Arena heights per mode were measured in a browser and are in the PR.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const css = read("app/mat/phone-mat.css");
const mat = read("app/mat/phone-mat.tsx");
const sheet = read("app/mat/phone-stat-glossary.tsx");
const hud = mat.slice(mat.indexOf("function PhoneHud("), mat.indexOf("function PhoneOpponentRail("));

test("a strip is one 44px row and a Momentum track, in portrait and sideways alike", () => {
  assert.match(css, /\.phone-mat \.pm-hud \{[^}]*grid-template-columns: 44px minmax\(0, 1fr\) auto auto 44px; grid-template-areas: "portrait name name side stats" "portrait hp hp-value side stats" "meter meter meter meter meter" "roster roster roster roster roster";/);
  assert.doesNotMatch(css, /"row row/, "no second row of chips");
  assert.match(css, /\.phone-mat \.pm-stat-glossary-trigger \{ grid-area: stats;[^}]*min-width: 44px; min-height: 44px;/);
  assert.match(css, /\.phone-mat \.pm-hud \.mat-momentum \.mat-momentum__track \{ height: 4px; \}/);
  assert.match(css, /\.phone-mat \.pm-hud \.mat-momentum:not\(\.is-ready\) \.mat-momentum__label/, "COMBO READY still shows");
});

test("the strip keeps HP, Focus, the first effect (and how many more) and the name; Stats names what it holds", () => {
  assert.match(hud, /<strong className="pm-hp-value" aria-hidden="true">\{hpBarWords\(seat\.hp, seat\.maxHp, ghost\)\}<\/strong>/, "one HP value; a stood card's projection (W2-14) replaces it only while the card stands");
  assert.match(hud, /className="pm-focus" aria-hidden="true" title=\{`\$\{seat\.focus\} Focus`\}><StatGlyph stat="FP" \/><span>\{seat\.focus\}<\/span><small>FOCUS<\/small>/);
  assert.match(hud, /<b>\{title\}<\/b>\{chips\[0\] && <span className="pm-status" title=\{chips\[0\]\.full\}>\{chips\[0\]\.short\}<\/span>\}/, "the first effect is named in the name row: one word on a phone, the whole of it in its title, the strip's name and Stats");
  assert.match(hud, /\{statuses\.length > 1 && <button type="button" className="pm-status-more" onClick=\{onStats\}[^>]*><span className="pm-status">\+\{statuses\.length - 1\}<\/span><\/button>\}/, "how many more, as a pill that opens Stats (M1)");
  assert.match(hud, /aria-label=\{`Stats for \$\{fighter\.name\}: Attack \$\{stats\.atk\}, Defense \$\{stats\.def\}, Speed \$\{stats\.speed\}/);
  assert.match(hud, /<MomentumMeter game=\{game\} seat=\{seat\} compact \/>/);
});

test("everything that left the strip is in the Stats sheet: every effect, ATK/DEF/SPD, equipment, hand count, Combos", () => {
  assert.match(sheet, /statusLabels\(seat, game, Infinity\)/);
  assert.match(sheet, /<dt>Effects <b>\{statuses\.length\}<\/b><\/dt>/);
  for (const stat of ["Attack \\(ATK\\)", "Defense \\(DEF\\)", "Speed \\(SPD\\)", "Equipment"]) assert.match(sheet, new RegExp(`<dt>${stat}`));
  assert.match(sheet, /\{!mine && <div><dt>Cards in hand <b>\{seat\.hand\.length\}<\/b><\/dt>/);
  assert.match(sheet, /\{mine && onCombos && <button type="button" className="button ghost pm-stat-glossary__combos" onClick=\{\(\) => \{ onClose\(\); onCombos\(\); \}\}>Combos you know<\/button>\}/);
  assert.match(mat, /mine=\{statsSeat === me\.id\} onCombos=\{\(\) => props\.open\.combos\(me\.id\)\}/);
});

test("the rail's notes fold after 2s (instantly under reduced motion); the quiet filing sits on the floor, clear of them", () => {
  assert.match(css, /animation: pm-rail-fold \.2s ease-out 2s both;/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{ \.phone-mat \.pm-arena-rail \.pm-location small, \.phone-mat \.pm-arena-rail \.goes-first--phone > b \{ animation-duration: 0s; \} \}/);
  assert.match(css, /\.pm-clash\.is-quiet \{ top: auto; bottom: 6px;/, "M1: a floor chip (tests/mat/phone-mat-faces.test.mjs)");
  assert.match(css, /\.phone-mat \.pm-dock \{ min-height: 120px; \}/);
});

test("on the phone mat the Boss ladder is the three-step strip; its title and filing line stay for screen readers", () => {
  const brief = read("app/play/boss-run-brief.css");
  assert.match(brief, /\.phone-mat \.boss-run-brief > :is\(b, p\) \{ position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset\(50%\);/);
  assert.match(brief, /\.phone-mat \.boss-run-brief li span, \.phone-mat \.boss-run-brief li small \{[^}]*font-size: 12px;/);
});

test("every status has a short badge that keeps what tells it apart (no cut words, no shared first word)", async () => {
  const { statusChips } = await import("../../app/mat/mat-view.ts");
  const seatWith = (statuses, extra = {}) => ({ statuses, arena: { effects: [] }, ...extra });
  const one = (action, amount = 0, value, duration) => statusChips(seatWith([{ action, amount, value, duration }]))[0];
  const expected = {
    modifyAttackPower: [2, "ATK +2"], modifyDefense: [-1, "DEF -1"], modifyGuard: [1, "Guard +1"], modifyCost: [-1, "Cost -1"],
    preventDamage: [2, "Prevent 2"], piercing: [2, "Pierce 2"], restrictAttack: [0, "No attacks"], restrictReaction: [0, "No Reactions"],
    restrictConsumable: [0, "No Consumables"], restrictWeapon: [0, "No Weapons"], untargetable: [0, "Untargetable"],
    kataFocusBonus: [1, "Kata +1"], tempoLocked: [0, "Tempo lock"],
  };
  for (const [action, [amount, short]] of Object.entries(expected)) assert.equal(one(action, amount, undefined, "nextAttack").short, short, action);
  assert.equal(one("nextAttackZone", 0, "High").short, "Next: High");
  assert.equal(one("modifyAttackPower", 2, undefined, "nextAttack").full, "+2 Attack Power · next Attack", "the full label keeps its duration");
  assert.equal(one("someNewAction").short, "Some New Action", "an unknown action reads as words, never cut");
  // Tempo: ready and locked never share a badge.
  assert.equal(statusChips(seatWith([], { tempo: true }))[0].short, "Tempo");
  assert.notEqual(statusChips(seatWith([], { tempo: true }))[0].short, one("tempoLocked").short);
  // A status effect keeps its name and stacks, without its turns.
  assert.deepEqual(statusChips(seatWith([], { arena: { effects: [{ id: "crumple", name: "Crumpled", stacks: 2, turns: 1 }] } }))[0], { full: "Crumpled ×2 · 1 rd", short: "Crumpled ×2" });
  const shorts = Object.keys(expected).map((action) => one(action, 1).short);
  assert.equal(new Set(shorts).size, shorts.length, "no two statuses share a badge");
});
