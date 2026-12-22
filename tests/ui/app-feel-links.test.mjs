// App feel #3 and #10 (mobile app-feel audit): off Home and Play, a control is never an underlined web link on a phone,
// and the Bulletin's poster title gives way to the shell bar's.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(path, "utf8");
const css = read("app/ui/globals.css");
const phone = css.slice(css.indexOf("/* Unlayered, like the Learn, Job Board and Story sheets"));

test("a button drawn on an anchor never underlines", () => {
  assert.match(css, /@layer utilities \{\s*:is\(a\.button, \.button, a\.bout-fight\) \{ text-decoration: none; \}/);
});

test("on phones the stand-alone text links are ghost chips, but never on the Screens lane's Home and Play", () => {
  assert.match(phone, /^\/\*[^*]*\*\/\n@media \(max-width: 760px\) \{/, "unlayered, so it reaches the unlayered Learn, Job Board and Story sheets");
  assert.match(phone, /:root:not\(\[data-app-route="home"\], \[data-app-route="playtest"\]\) :is\(\.text-link, \.page-hero-more, \.job-more, \.today-rewards-link, \.today-memo-builder, \.saga-link\):not\(:is\(p, dd, dt, h1, h2, h3, h4, h5, h6\) \.text-link, \.play-roster__mystery-note \.text-link\) \{[^}]*min-height: 44px;[^}]*border: 1\.5px solid var\(--pf-line-strong\);[^}]*text-decoration: none;/);
  assert.doesNotMatch(phone.slice(0, phone.indexOf(":is(.job-more, .today-rewards-link")), /display: inline-flex/, "the shared chip rule never shows a link its own sheet hides");
  assert.match(phone, /:root :is\(\.learn-step, \.exhibit-objectives\) summary \{ text-decoration: none; \}/);
  assert.match(phone, /\.play-roster__mystery-note \.text-link\):active \{ box-shadow: none; opacity: 1; \}/, "a pressed chip flattens like every control");
  assert.match(phone, /@media \(prefers-reduced-motion: no-preference\) \{\s*:root:not\(\[data-app-route="home"\], \[data-app-route="playtest"\], \[data-motion="reduced"\]\)/, "and moves only where motion is welcome");
  assert.doesNotMatch(phone, /\)\.light \{/, "no rule for a .light chip nothing renders");
  assert.match(read("app/learn/quickstart-hero.css"), /\.quickstart-briefing-link \{[^}]*border: 1\.5px solid currentColor; color: var\(--pf-on-ink\);[^}]*text-decoration: none; \}/, "on the ink hero, an outline chip");
});

test("the Bulletin's title is the shell bar's on a phone", () => {
  assert.match(css, /\.forge-hero, \.bulletin-head, \.today-page:not\(\.today-activity-detail\) > \.today-head\) h1 \{ position: absolute;/);
});
