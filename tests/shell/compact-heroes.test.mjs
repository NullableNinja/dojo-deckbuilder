// W2-02, compact phone page heroes: on a phone the shell bar titles the page, so a hero's title is for screen readers
// only; its intro is one line with "How it works"; its tally is a chip; the Card Library has no third title.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const globals = read("app/ui/globals.css");
const phone = globals.slice(globals.indexOf("/* W2-02: the shell bar already titles the page"));

test("every hero's h1 stays in the page for screen readers but is not drawn on phones", () => {
  assert.match(phone, /:is\(\.page-hero, \.section-header, \.manual-head, \.settings-hero, \.search-page-heading, \.library-heading, \.learn-heading, \.collection-heading, \.forge-hero, \.bulletin-head, \.today-page:not\(\.today-activity-detail\) > \.today-head\) h1 \{ position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset\(50%\); white-space: nowrap; \}/);
  for (const [file, title] of [["app/learn/kata-page.tsx", "Kata Problems"], ["app/learn/field-manual-page.tsx", "Field Manual"], ["app/shell/settings-page.tsx", "Settings"], ["app/cards/card-library.tsx", "Card Library"]]) {
    assert.ok(read(file).includes(`>${title}</h1>`), `${file} keeps its h1`);
  }
  assert.match(read("app/ui/section-header.tsx"), /<h1>\{page && <span className="sr-only">\{page\}: <\/span>\}\{title\}<\/h1>/);
});

test("where a hero's title is a slogan, its h1 still names the page the shell bar names", () => {
  assert.match(read("app/story/backstory-page.tsx"), /<SectionHeader page="Backstory"/);
  assert.match(read("app/cards/card-library.tsx"), /<SectionHeader page="Card Library"/);
  assert.match(read("app/shell/search-page.tsx"), /<h1 id="dojo-search-title"><span className="sr-only">Search: <\/span>Find it\. File it\. Fight about it\.<\/h1>/);
});

test("the intro is one line where it can be opened, and whole where it cannot", () => {
  assert.match(phone, /\.page-hero-intro:not\(\.is-open\):has\(\+ \.page-hero-more\) \{ display: -webkit-box; -webkit-line-clamp: 1;/);
  assert.match(read("app/ui/section-header.tsx"), /<HeroIntro>\{intro\}<\/HeroIntro>/, "Rules and Backstory get the toggle");
  assert.match(read("app/ui/section-header.css"), /\.section-header \.page-hero-more \{ color: var\(--pf-brass-on-ink\); \}/, "the toggle reads on the navy poster");
});

test("the hero's extras step aside on phones and every hub tally is a chip", () => {
  assert.match(read("app/ui/section-header.css"), /\.section-header :is\(\.section-header-foot, \.section-header-art\) \{ display: none; \}/);
  assert.match(read("app/shell/mobile-pages.css"), /\.page-hero \.page-hero-tally \{ display: flex; align-items: baseline;/);
  assert.doesNotMatch(read("app/play/friends.css"), /\.friends-page \.page-hero h1/, "Friends uses the shared rule");
});
