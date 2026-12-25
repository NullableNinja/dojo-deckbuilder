// M1 (docs/briefs/mobile-rescore-plan.md §3b): the phone mat keeps the fighters' faces clear. The latest filing is a
// small chip on the floor, left out while a card stands and for a scene change (read from the fight log's event type,
// never a card); screen-reader-only children stay out of the layout (they made a 27px strip); your strip keeps your worn
// title and your rank moves to your Stats sheet; sideways, the coach line has two lines.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fightLogEntries } from "../../app/mat/fight-log.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const css = read("app/mat/phone-mat.css");
const arena = read("app/mat/phone-arena.tsx");

test("each fight-log entry carries its event type, so the mat can tell a scene change from a play", () => {
  const game = { events: [{ type: "defense-practice", player: 0, card: "x", focus: 1 }, { type: "scene-change", name: "Service Alley" }], players: [{ character: { name: "Ducktape" } }, { character: { name: "Steve" } }] };
  const [newest, older] = fightLogEntries(game, 0);
  assert.deepEqual([newest.kind, newest.line], ["scene-change", "Scene Change: Service Alley."]);
  assert.equal(older.kind, "defense-practice");
  assert.match(read("app/mat/match-table.tsx"), /fightLogEntries\(game, HUMAN, 1\)\[0\]; return entry \? \{ text: entry\.line, kind: entry\.kind \} : null;/);
});

test("the latest filing is a floor chip, left out while a card stands and for a scene change", () => {
  assert.match(arena, /if \(standing \|\| latest\?\.kind === "scene-change"\) return null;/);
  assert.match(arena, /standing=\{Boolean\(selected\)\}/);
  assert.match(css, /\.phone-mat \.pm-clash\.is-quiet \{ top: auto; bottom: 6px; width: min\(64%, 260px\); \}/);
  assert.match(css, /\.phone-mat \.pm-latest \{[^}]*-webkit-line-clamp: 2; line-clamp: 2;/, "two lines at most; the log has the rest");
  assert.doesNotMatch(read("app/learn/kata.css"), /pm-clash\.is-quiet/, "the floor chip needs no Kata placement beside the goes-first note");
});

test("screen-reader-only children (and the skip link) of the live shell keep their absolute position (no 27px strip)", () => {
  assert.match(read("app/mat/mat.css"), /\.playtest-shell--live > :not\(\.sr-only, \.skip-link\) \{ position: relative; z-index: 1; \}/);
});

test("your strip keeps its worn title, your rank is in your Stats sheet, and the sideways coach has two lines", () => {
  assert.doesNotMatch(css, /\.pm-hud--player \.pm-hud-name > small \{ display: none;/, "the worn title (an earned cosmetic) stays on the strip");
  assert.match(read("app/mat/phone-mat.tsx"), /phoneSeatLabel\(\{ side, name, title, kicker \}\)/, "the line has no rank");
  const sheet = read("app/mat/phone-stat-glossary.tsx");
  assert.match(sheet, /const rank = useFighterRank\(seat\?\.id \?\? -1, seat\?\.character\.catalogId\);/);
  assert.match(sheet, /\{rank && <div><dt>Rank <b>\{rank\}<\/b><\/dt>/);
  assert.match(css, /\.phone-mat \.pm-side > \.pm-dock \.pm-decision p \{ -webkit-line-clamp: 2; line-clamp: 2; \}/);
});

test("the first effect stays named in the strip; more effects are a 44px +N pill after it that opens Stats", () => {
  const mat = read("app/mat/phone-mat.tsx");
  assert.match(mat, /<b>\{title\}<\/b>\{chips\[0\] && <span className="pm-status" title=\{chips\[0\]\.full\}>\{chips\[0\]\.short\}<\/span>\}/);
  assert.match(mat, /className="pm-status-more" onClick=\{onStats\} aria-haspopup="dialog" aria-label=\{`\$\{statuses\.length - 1\} more \$\{statuses\.length === 2 \? "effect" : "effects"\}: \$\{statuses\.slice\(1\)\.join\(", "\)\}\. Open Stats`\}/);
  assert.match(mat, /stats and loadout\$\{statuses\.length \? `, effects: \$\{statuses\.join\(", "\)\}` : ""\}/, "the portrait names every effect");
  assert.match(mat, /<span className="pm-status" title=\{chips\[0\]\.full\}>\{chips\[0\]\.short\}<\/span>\}\{statuses\.length > 1 && <button type="button" className="pm-status-more"/, "in the name row, after the first effect");
  assert.match(css, /\.phone-mat \.pm-status-more \{[^}]*min-width: 44px; height: 44px; margin: 0 -8px -24px;/, "44px, hanging over the HP bar");
  assert.doesNotMatch(css, /\.pm-status-more \{[^}]*grid-area: portrait/, "never over the portrait's button (scripts/probes/phone-hud-targets-check.mjs)");
  assert.match(css, /\.phone-mat \.pm-status-more \.pm-status \{ border: 1px solid var\(--pf-brass\); \}/);
});
