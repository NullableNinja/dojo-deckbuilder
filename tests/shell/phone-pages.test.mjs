// Phone pages cut to size (docs/design/pages/pages-plan.md): Home, Personnel Files, Kata Problems and the Collection's
// progress. These check the page structure in source, the way the shell tests do; heights are measured in a browser.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { tableMatSource, phoneMatSource } from "../helpers/mat-source.mjs";
import { shellAppSource } from "../helpers/shell-source.mjs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("Home on a phone says its standing once, in the lobby strip, and files Card of the day · Forge Five in one folder", () => {
  const shell = shellAppSource();
  const home = shell.slice(shell.indexOf("function HomeView"), shell.indexOf("const QUICKSTART_STEPS"));
  assert.match(home, /<MobileDojoHome hero=\{hero\} lead=\{lead\}><HomeLowerFolder oriented=\{oriented\} \/><CoffeeSlip \/><\/MobileDojoHome>/, "the strip above the lead (W2-03) replaces the record rows below Today; the folder ends the phone screen's body");
  // Wide screens keep the stacked Home, and only they repeat the hero's call to play.
  assert.match(home, /\{!compact && <>\s*<TodayChecklist \/>\s*\{careerSummary && <CareerBand/, "the Bulletin moved into the Desk (#bulletin, W2-03) at every width");
  assert.doesNotMatch(home, /BulletinBoard/);
  assert.match(home, /\{!compact && <section className="home-final"/);
  const folder = read("app/home/home-folder.tsx");
  assert.doesNotMatch(folder, /BulletinBoard|id: "bulletin"/, "the Bulletin is a Desk page now");
  assert.match(folder, /\{ id: "card", label: "Card of the day"/);
  assert.match(folder, /forgeShown \? \[\{ id: "forge" as const, label: "Forge Five"/);
  assert.match(folder, /<HomeCardOfTheDay inFolder \/>/, "a phone has the CARDS tab, so the folder's card has no Library button (app-feel H2)");
  assert.match(folder, /<HomeForgeFive oriented=\{oriented\} inFolder \/>/);
  // The strip's seal links to the one Dojo Record, the Collection's Record tab; the packs chip shows only while tickets wait.
  const strip = read("app/home/home-strip.tsx");
  // A link to the Dojo Record once it opens (with the Collection); before then the player's own level, plain (mode-link.tsx).
  assert.match(strip, /<ModeLink route=\{DOJO_RECORD_ROUTE\} className="home-strip-record"/);
  assert.match(strip, /[{:]\s*packs && <StatChip href=\{serializeRoute\(\{ page: "collection", tab: "packs" \}\)\}/);
  assert.match(strip, /\{firstPack\.offered\s*\? <button type="button" className="home-strip-chip" onClick=\{firstPack\.open\}/, "a new career's first pack, when on offer, opens from the same chip (content/packs.json boosterRules.firstPack)");
  assert.match(shell, /useNearViewport<HTMLDivElement>\("240px 0px", focused\)/);
  assert.match(read("app/career/career-stamp.tsx"), /DOJO_RECORD_ROUTE: SiteRoute = \{ page: "collection", tab: "record" \}/);
});

test("the Bulletin is its own page in the Desk, with its own heading and this week's notices", () => {
  const board = read("app/home/bulletin-board.tsx");
  assert.match(board, /return <main className="shell bulletin" aria-labelledby="bulletin-title">\s*\{head\}/);
  assert.match(board, /<h1 id="bulletin-title">Department Bulletin<\/h1>/);
  assert.match(board, /origin="#bulletin\/weekly-incident"/);
  assert.match(read("app/shell/routes.ts"), /row\(\{ hash: "bulletin", id: "bulletin", loading: "page"/);
});

test("a folder sheet on Home keeps the light and dark tokens (no hard-coded colours, no green)", () => {
  const css = read("app/home/home-folder.css");
  assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b|rgba?\(/i);
  assert.doesNotMatch(css, /--pf-guard|green/i);
});

test("the roster strip moves focus with the arrows, Home and End, and stops at its ends", async () => {
  const { stripStep } = await import("../../app/play/roster-strip-step.ts");
  assert.equal(stripStep("ArrowRight", 0, 5), 1);
  assert.equal(stripStep("ArrowRight", 4, 5), 4);
  assert.equal(stripStep("ArrowLeft", 0, 5), 0);
  assert.equal(stripStep("Home", 3, 5), 0);
  assert.equal(stripStep("End", 1, 5), 4);
  assert.equal(stripStep("Enter", 1, 5), -1);
  assert.equal(stripStep("ArrowRight", 0, 0), -1);
});

test("Personnel Files is one folder: Your files (one sideways strip), Seals said once, and the Archive with sealed cases in one closed drawer", () => {
  const page = read("app/career/personnel-page.tsx");
  assert.match(page, /\{ id: "files", label: "Your files"/);
  assert.match(page, /\{ id: "seals", label: "Seals"/);
  assert.match(page, /\{ id: "archive", label: "Archive"/);
  assert.match(read("app/career/personnel-files-tab.tsx"), /<RosterStrip label=/);
  // The repeated "win all of any one of these fighters' chapters" line is said once, in the Archive's header.
  assert.equal(page.match(/Win all of any one of/g)?.length, 1);
  assert.match(page, /<details className="archive-sealed" open=\{focusSealed \|\| undefined\}>/);
  // A case opened from a file lands on the Archive tab; file addresses (#personnel/<catalog ID>) are unchanged.
  assert.match(page, /if \(caseFocus\) \{ setTab\("archive"\); replaceRoute\(\{ page: "personnel", tab: "archive" \}\); \}/);
  assert.match(page, /\{ page: "personnel", fighterId: id \}/);
  // Seals are explained once, with the files closest to their next seal (eight at most).
  assert.match(page, /function SealsGuide/);
  assert.match(page, /closestToSeal\(personnel, FIGHTERS/);
  assert.match(read("app/career/personnel.ts"), /export function closestToSeal\([^)]*limit = 8\)/);
});

test("Kata Problems is one folder: a tab per Form plus Rewards, the next problem first, a sealed Form as one card", () => {
  const page = read("app/learn/kata-page.tsx");
  // One set of cards (cut-over M11): no printing switch and no printing wording in the page head.
  assert.doesNotMatch(page, /kata-printing-switch|aria-label="Printing"|one for each printing|both printings/);
  assert.match(page, /label: `Form \$\{formNumeral\(form\.number\)\}`/);
  assert.match(page, /\{ id: "rewards", label: "Rewards"/);
  // It opens on the first open Form that still has a problem to solve.
  assert.match(page, /const firstWithWork = set\.forms\.find\(\(form\) => formOpen\(set, form, solved\) && form\.problems\.some/);
  // A sealed Form lists no problems: one card with what opens it, a meter and a way back.
  const sealed = page.slice(page.indexOf("if (!open && previous)"), page.indexOf("const next = form.problems.find"));
  assert.doesNotMatch(sealed, /form\.problems\.map/);
  assert.match(sealed, /role="meter"/);
  assert.match(sealed, /Back to Form/);
  assert.doesNotMatch(page, /Sealed until this Form opens/);
});

test("the Collection is one folder with the Pack Counter first, and how Merit is earned one tap from its head", () => {
  const page = read("app/collection/collection-page.tsx");
  assert.match(page, /const COLLECTION_TAB_IDS: CollectionTab\[\] = \["packs", "supply", "record", "unlocks", "cards", "wardrobe"\]/);
  // The Pack Counter is the first thing in the first tab (decision 255); the Supply Cabinet keeps its foil desk under it (257).
  assert.match(page, /\{tab === "packs" && <PacksTab /, "the Packs tab is its own section");
  const packs = page.slice(page.indexOf("function PacksTab("), page.indexOf("function SeriesTab("));
  assert.ok(packs.indexOf("<PackCounter") > 0 && packs.indexOf("<PackCounter") < packs.indexOf("<RecentCards"), "the Pack Counter leads the tab");
  assert.doesNotMatch(page, /StarterKit|TodaysFiling/, "no Starter Kit requisition and no second Card of the Day (Home has it)");
  assert.match(page, /\{tab === "supply" && <PfScreen className="collection-tab-screen">\s*\{!summary\.readOnly && <SupplyCabinet state=\{state\} \/>\}\s*<FoilDrawDesk \/>/);
  // One tap from the page head: turn to the Dojo Record and unfold the table there.
  assert.match(page, /className="text-link collection-earn-link" onClick=\{onShowEarning\}><span className="collection-earn-long">How <\/span>Merit<span className="collection-earn-long"> is earned<\/span>/);
  assert.match(page, /<CollectionHeading [^>]*onShowEarning=\{showEarning\}/);
  assert.match(page, /const showEarning = \(\) => \{ chooseTab\("record"\); setEarnOpen\(true\);/);
  // The Dojo Record and Unlocks tabs are their own sections (app/collection/collection-record.tsx, collection-unlocks.tsx).
  const record = read("app/collection/collection-record.tsx");
  assert.match(page, /<CollectionRecord summary=\{summary\} state=\{state\} earnOpen=\{earnOpen\} onEarnToggle=\{setEarnOpen\}/);
  assert.match(record, /<details className="collection-block collection-earn" id="merit-earned" open=\{earnOpen\}/);
  // Sideways lists on phones never turn the folder.
  assert.match(record, /id="level-track" data-pager-ignore=""/);
  assert.match(read("app/collection/collection-unlocks.tsx"), /<ul className="unlock-grid" data-pager-ignore="">/);
});

test("Petty Cash is explained in one short line (owner: shorten its description)", () => {
  const cabinet = read("app/story/supply-cabinet.tsx");
  assert.match(cabinet, /Every Merit you are paid adds .* Spending it never lowers your level\.<\/p>/);
  assert.doesNotMatch(cabinet, /your level counts every Merit you have ever earned/);
});

test("each folder tab has its own address, and the old addresses still open the same places", async () => {
  const { parseRoute, serializeRoute } = await import("../../app/shell/routing.ts");
  for (const tab of ["files", "seals", "archive"]) {
    assert.deepEqual(parseRoute(`#personnel/${tab}`), { page: "personnel", tab });
    assert.equal(serializeRoute({ page: "personnel", tab }), `#personnel/${tab}`);
  }
  assert.deepEqual(parseRoute("#personnel/Seals"), { page: "personnel", tab: "seals" });
  // A file is a catalog ID, never a tab word, and Bulletin and old links to a file still open it.
  assert.deepEqual(parseRoute("#personnel/DDB-CHR-CORE-014"), { page: "personnel", fighterId: "DDB-CHR-CORE-014" });
  assert.equal(serializeRoute({ page: "personnel", fighterId: "DDB-CHR-CORE-014", tab: "seals" }), "#personnel/DDB-CHR-CORE-014");
  for (const tab of ["packs", "supply", "record", "unlocks", "cards", "wardrobe"]) {
    assert.deepEqual(parseRoute(`#collection/${tab}`), { page: "collection", tab });
    assert.equal(serializeRoute({ page: "collection", tab }), `#collection/${tab}`);
  }
  assert.deepEqual(parseRoute("#collection"), { page: "collection" });
  assert.deepEqual(parseRoute("#kata/second-printing/form-2"), { page: "kata", edition: "second-printing", tab: "form-2" });
  assert.equal(serializeRoute({ page: "kata", edition: "first-printing", tab: "rewards" }), "#fundamentals/practice/first-printing/rewards");
  assert.deepEqual(parseRoute("#fundamentals/practice/second-printing/rewards"), { page: "kata", edition: "second-printing", tab: "rewards" });
  assert.deepEqual(parseRoute("#kata/second-printing"), { page: "kata", edition: "second-printing" });
  assert.deepEqual(parseRoute("#kata"), { page: "kata" });
  // Home's packs chip opens the Pack Counter by its own address.
  assert.equal(serializeRoute({ page: "collection", tab: "packs" }), "#collection/packs");
  assert.match(read("app/home/home-strip.tsx"), /href=\{serializeRoute\(\{ page: "collection", tab: "packs" \}\)\}/);
});

test("the phone folders keep their tabs in the address and the strip in view", () => {
  assert.match(read("app/career/personnel-page.tsx"), /route=\{\(next\) => \(\{ page: "personnel", tab: next \}\)\} sticky/);
  assert.match(read("app/learn/kata-page.tsx"), /route=\{address\} sticky/);
  assert.match(read("app/collection/collection-page.tsx"), /route=\{tabRoute\} sticky/);
});

test("Collection's Series and Wardrobe show eight or fewer inline and open the rest in a sheet", () => {
  const binder = read("app/collection/series-binder.tsx");
  assert.match(binder, /export const BINDER_PREVIEW = 8;/);
  assert.match(binder, /\(preview \? shown\.slice\(0, BINDER_PREVIEW\) : shown\)/);
  assert.match(binder, /<FileSheet open=\{sheetOpen\}/);
  const wardrobe = read("app/collection/wardrobe.tsx");
  assert.match(wardrobe, /<FileSheet open=\{open\} onClose=\{\(\) => setOpen\(false\)\} eyebrow="Hung in your office" title="The Diploma wall"/);
  assert.match(wardrobe, /role="radiogroup" aria-label=\{SLOT_TITLE\[slot\]\} onKeyDown=\{move\} data-pager-ignore=""/);
  const page = read("app/collection/collection-page.tsx");
  assert.match(page, /state=\{state\} preview \/>/);
  assert.match(read("app/collection/wardrobe-screen.tsx"), /<DiplomaWall level=\{diplomaLevel\} inSheet \/>/, "the Wardrobe tab keeps the Diploma wall in its sheet");
});

test("mobile audit batch 5: Duel and Replay fit a phone, a watched replay can be left, two tags readable", () => {
  // mat-1: single-column grids that cannot grow to their widest child (the paste row widened #duel and #replay to 406px).
  assert.match(read("app/play/friends.css"), /\.friends-page \{ display: grid; grid-template-columns: minmax\(0, 1fr\);/);
  assert.match(read("app/replay/replay-page.css"), /\.replay-page \{ display: grid; grid-template-columns: minmax\(0, 1fr\);/);
  assert.match(read("app/ui/paste-field.css"), /\.replay-paste \{ display: grid; grid-template-columns: minmax\(0, 1fr\);/);
  // mat-2: a watch-it-back reel has a 44px close button and closes on a backdrop tap; filed reels do not.
  const reel = read("app/mat/bout-reel-dialog.tsx");
  assert.match(reel, /\{onDismiss && <button type="button" className="bout-reel__close" aria-label=\{dismissLabel\}/);
  assert.match(reel, /dismissLabel = "Close the replay"/);
  assert.match(reel, /onClick: onDismiss \? \(event[^)]*\) => \{ if \(event\.target === event\.currentTarget\) onDismiss\(\); \} : undefined/);
  assert.match(read("app/mat/bout-reel-dialog.css"), /\.bout-reel__close \{[^}]*width: 44px; height: 44px;/);
  assert.match(read("app/replay/replay-page.tsx"), /const closeReel = \(\) => \{ setWatchingBeat\(null\); refocusWhenLost\(watchButton\);/);
  assert.match(read("app/replay/replay-page.tsx"), /onDismiss=\{closeReel\}/);
  assert.doesNotMatch(read("app/story/story-watch.tsx"), /onDismiss/, "a Story watch files its result: no early close");
  // modes-4 and ladder-1: two classes beat the inheriting rule, so the text keeps its on-action colour.
  assert.match(read("app/mat/auto-battle.css"), /\.phone-mat \.auto-takeover \{ color: var\(--pf-on-action\); \}/);
  assert.match(read("app/ladder/run-kit.css"), /\.field-offer \.field-offer-cost \{[^}]*color: var\(--pf-on-action\)/);
});

test("mobile audit batch 6: compact notes on phones, the Building Notice says its name once", () => {
  const shell = read("app/shell/shell.css");
  assert.match(shell, /\.paper-toast-stack > \.paper-toast:nth-last-child\(n \+ 3\) \{ display: none; \}/, "a phone shows the newest two notes");
  assert.match(shell, /\.paper-toast :is\(\.paper-toast-mark, \.paper-toast-tape\), \.paper-toast-copy > span \{ display: none; \}/);
  const slip = read("app/ladder/ladder-stops-ui.tsx");
  assert.doesNotMatch(slip, /lstop-notice__title/, "the line already names the notice");
  assert.match(slip, /aria-label=\{`Building Notice: \$\{title\}`\}/);
});

test("mobile audit batch 7: the phone mat, reference pages and Collection keep real text at 12px and nothing cut", () => {
  const mat = read("app/mat/phone-mat.css");
  for (const rule of [".phone-mat .pm-status", ".phone-mat .pm-focus small", ".phone-mat .pm-belt", ".phone-mat .pm-round small", ".phone-mat .pm-incoming span"]) {
    const line = mat.split("\n").find((entry) => entry.startsWith(`${rule} {`));
    assert.ok(line, rule);
    assert.doesNotMatch(line, /\b(7|8|9|10|11)px/, `${rule} has no sub-12px type (mat-3)`);
  }
  // mat-4, under W1-01: the one-row strip shows the first effect and how many more; the Stats sheet lists every one whole.
  assert.match(read("app/mat/phone-mat.tsx"), /\{statuses\.length > 1 && <button type="button" className="pm-status-more"[^>]*><span className="pm-status">\+\{statuses\.length - 1\}<\/span><\/button>\}/, "the strip says how many more effects (M1: a pill on the portrait that opens Stats)");
  assert.match(read("app/mat/phone-stat-glossary.tsx"), /\{statuses\.map\(\(status\) => <li key=\{status\}><StatusWords label=\{status\} \/><\/li>\)\}/, "the sheet lists every effect, never cut (each name explains itself, SN-121)");
  assert.match(read("app/learn/fundamentals.css"), /\.exam-file \.page-tabs button small \{ display: block; color: currentColor; opacity: \.8; font-size: 12px;/);
  assert.match(read("app/collection/cosmetics.css"), /\.wardrobe-item\.is-locked > :first-child \{ opacity: \.45; filter: grayscale\(1\); \}/);
  assert.doesNotMatch(read("app/collection/cosmetics.css"), /\.wardrobe-item\.is-locked \{[^}]*opacity/, "locked text keeps full contrast (collection-9)");
  assert.match(read("app/cards/library-filters.tsx"), /\{phone \? <>\n\s*<button type="button" className=\{`sp-filters-open/, "on a phone the sticky block is the search and one Filters button (collection-4, then UX-09)");
  assert.match(read("app/forge/forge-builder.tsx"), /scrollPageTo\(0, "instant"\);/, "the step jump ends before the how-to scrolls (collection-1, through app/ui/page-scroll.ts)");
  assert.match(read("app/forge/card-forge.css"), /html\[data-shows-forge-dock-fixed\] \{ scroll-padding-bottom: 80px; \}/, "scrolled controls stop above the one-row dock (LP-3 shrank it to ~64px)");
});

test("mobile audit batch 8: phone landscape keeps actions in reach without stacking bars", () => {
  const LAND = /@media \(max-width: 1099px\) and \(max-height: 500px\) and \(orientation: landscape\)/;
  const ladder = read("app/ladder/ladder.css");
  assert.match(ladder, LAND);
  assert.match(ladder, /\.field-page \.field-bout-controls \{ grid-template-columns: repeat\(3, minmax\(0, 1fr\)\); \}/, "one row of bout buttons (ladder-3)");
  assert.match(read("app/story/story.css"), /\.saga-sheet-actions\.is-docked \{ padding-block: 6px calc\(6px \+ env\(safe-area-inset-bottom\)\);/, "a slim Play chapter bar (story-5)");
  const mat = read("app/mat/phone-mat.css");
  assert.match(mat, /grid-template-areas: "body head" "body tabs" "body \." "body foot";/, "the Market beside its controls (mat-7)");
  assert.match(mat, /\.pm-menu-grid \{ grid-template-columns: repeat\(4, minmax\(0, 1fr\)\); \}/, "menu actions four abreast (mat-13)");
  assert.match(read("app/cards/card-inspector.css"), /\.card-inspector-card-wrap \{ width: min\(100%, calc\(\(100dvh - 130px\) \* \.66\)\); \}/, "the card sized by the height (collection-5)");
  assert.match(read("app/cards/card-inspector.css"), /top: calc\(9px \+ env\(safe-area-inset-top, 0px\)\)/, "the close button clears the notch (collection-7)");
  assert.match(read("app/collection/pack-ceremony.css"), /--bag-w: min\(168px, calc\(\(100dvh - 210px\) \* 5 \/ 7\)\)/, "the bag sized by the height (collection-6)");
  assert.match(read("app/shell/shell.css"), /padding: 12px max\(var\(--pf-shell-gutter\), env\(safe-area-inset-right, 0px\)\) 24px max\(var\(--pf-shell-gutter\), env\(safe-area-inset-left, 0px\)\)/, "the Desk clears the notch (shell-12)");
  assert.match(read("app/story/story-board.tsx"), /frame\.scrollTo\(\{ top: Math\.max\(0, Math\.min\(top, element\.offsetTop \+ element\.offsetHeight - frame\.clientHeight\)\), behavior: hopMs \? "smooth" : "auto" \}\);/, "the board window follows the peg (story-3), never past the paper (UX-04)");
});

test("mobile audit batch 9: focus comes back, files open at the top, tiles fit, Ladder labels at 12px", () => {
  const file = read("app/career/personnel-page.tsx");
  assert.doesNotMatch(file, /personnel-tab-\$\{tab\}`\)\?\.scrollIntoView/, "the file's tab is scrolled into its strip only (reference-4)");
  assert.match(file, /strip\.scrollLeft [-+]= /);
  const foil = read("app/collection/foil-draw.tsx");
  assert.match(foil, /onClose=\{closeReveal\}/, "closing the foil reveal hands focus back (collection-8)");
  assert.match(foil, /actions\.current\?\.querySelector<HTMLButtonElement>\("button:not\(:disabled\)"\)\?\.focus/);
  const ladder = read("app/ladder/ladder-run-view.tsx");
  assert.match(ladder, /if \(report\) \{ hadReport\.current = true; return; \}/, "Continue on a report moves focus on (ladder-4)");
  assert.match(read("app/ui/globals.css"), /\.starter-tabs \{ grid-template-columns: repeat\(2, minmax\(0, 1fr\)\); \}/, "the starter tiles fit their panel (reference-1)");
  assert.match(read("app/ladder/ladder-map.css"), /\.ladder-label \{[^}]*font: 800 12px/, "map stop names at 12px (ladder-6)");
  assert.match(read("app/today/job-board.css"), /\.job-client-line small, \.job-target small \{[^}]*font: 800 12px/);
  assert.match(read("app/mat/phone-stand.css"), /--pm-stand-w: min\(52vw, 200px, 22dvh\);/, "the standing card is sized by the height too (mat-5; mat-clunky PR 1)");
});

test("mobile audit batch 10: pinned tools are one slim strip and the Library reaches its cards sooner", () => {
  const pages = read("app/shell/mobile-pages.css");
  assert.match(pages, /\.rules-tools:has\(\.mobile-chapter-picker\) \{ display: grid; grid-template-columns: minmax\(0, 1fr\) minmax\(0, 1fr\);/, "search and chapter on one row (reference-2)");
  const exhibit = read("app/learn/fundamentals-page.tsx");
  assert.ok(exhibit.indexOf('className="exhibit-facts"') < exhibit.indexOf("{actionInto ? createPortal(action, actionInto) : action}"), "the facts sit above the pinned box (reference-3)");
  assert.match(read("app/cards/printing-page.tsx"), /<details className="sp-two-prices sp-about"><summary>[^\n]*About[^\n]*<\/summary>[\s\S]*Weapons and Armor print two prices/, "the two-prices note folds, now inside the one ⓘ fold (collection-3, W1-22)");
});

test("mobile audit batch 11: the tour holds the page between steps, the FFA ring fits, new players start at Orientation", () => {
  const overlay = read("app/learn/tour/spotlight-overlay.tsx");
  assert.match(overlay, /if \(host && view\.status === "running" && hold && props\.shield\) return createPortal\(<TourShield \/>, host\);/, "a hit between steps cannot be skipped past (mat-8)");
  assert.match(overlay, /useEffect\(\(\) => \(ref\.current \? inertAround\(\[ref\.current\]\) : undefined\), \[\]\);/, "taps and keys both wait");
  assert.match(tableMatSource(), /shield=\{Boolean\(vfx\) && !facingOff && !packOpen && !sceneReveal && !over\}/, "only a hit playing out is shielded, never a moment the player answers");
  const mat = read("app/mat/phone-mat.css");
  assert.match(mat, /\.phone-mat \.pm-ring \{ overflow-x: auto; overflow-y: hidden;/, "the ring never clips a seat (modes-1)");
  // Sideways the ring is a row of the field stack, above the opponent's strip (W2-01, tests/mat/landscape-split.test.mjs).
  assert.match(mat, /"top top" "field side"/, "sideways the ring keeps a row (modes-2)");
  assert.match(mat, /\.phone-mat \.pm-field > \* \{ flex: none; \}/, "no row in the stacks shrinks away");
  assert.doesNotMatch(mat, /\.phone-mat \.pm-ring \{ display: none; \}/);
  const home = shellAppSource();
  // W2-04: one lead at every width; a saved game outranks Orientation Day inside homeLead (tests/shell/home-lead.test.mjs).
  assert.match(home, /<MobileDojoHome hero=\{hero\} lead=\{lead\}>/, "the phone draws the same lead as the wide stage");
  assert.match(read("app/story/story.css"), /> \.saga-board \{ position: relative; inset: auto; height: max\(100%, 560px\); \}/, "the board keeps its size and scrolls (story-2)");
});

test("mobile audit batch 12: coach call fits, Boss named, slimmer landscape bars, one clear button, Top steps aside", () => {
  assert.match(read("app/today/quarterly-review.css"), /\.bout-reel:has\(\.qr-call\) \.reel-standee img \{ height: clamp\(80px, 13vh, 120px\); \}/, "the three plans fit a short phone (ladder-5)");
  assert.match(read("app/mat/card-fan.css"), /\.card-fan \{ display: grid; grid-auto-flow: column; grid-auto-columns: minmax\(0, 1fr\);/, "the plans sit side by side at every size, sideways too (the shared card fan, proposal 12)");
  assert.match(phoneMatSource(), /const seatLabel = seat\.isBoss \? bossTitle\(game\) : phoneSeatLabel\(\{ side, name, title, kicker \}\)/, "the Boss keeps its stage line, with a separate identity for each other seat (app/mat/seat-label.ts)");
  assert.match(read("app/play/play-stepper.css"), /body \.play-ready \{ padding-block: 4px; gap: 10px; \}/, "a slim ready bar sideways (mat-6)");
  assert.match(read("app/ui/globals.css"), /\.search-box input\[type="search"\]::-webkit-search-cancel-button \{ -webkit-appearance: none; appearance: none; \}/, "one clear button (reference-10)");
  assert.match(read("app/ui/globals.css"), /:root\[data-app-route="jobs"\] \.back-to-top \{ display: none; \}/, "Top stays off the Job Board's buttons (ladder-7)");
  assert.match(read("app/ladder/ladder-fighter-pick.tsx"), /className=\{`field-clock-in\$\{chosen && !screen \? " pf-pinned-cta" : ""\}`\}/, "the clock-in bar pins once a fighter is chosen, unless the phone screen holds it (ladder-8)");
  assert.match(read("app/story/story-play.tsx"), /onResume=\{\(\) => \{ setMenu\(false\); window\.requestAnimationFrame\(\(\) => document\.querySelector<HTMLElement>\("\.saga-strip \.saga-icon-button"\)\?\.focus\(\)\); \}\}/, "focus back on the menu button (story-10)");
  assert.match(read("app/shell/shell.css"), /@media \(max-width: 600px\), \(max-height: 500px\) and \(orientation: landscape\) \{/, "compact notes sideways too");
});

test("mobile audit batch 13: polish (labels, brass, hover, sheets, tour ring, bulletin, inspector preload)", () => {
  assert.match(read("app/ui/globals.css"), /--pf-brass-text: #76530f;/, "light brass text clears 4.5:1 on the dimmest paper (collection-13) and the mat board recess (a11y A11Y-6)");
  assert.match(read("app/shell/settings-record.css"), /\.settings-row span \{[^}]*-webkit-line-clamp: 2;/, "row subtitles wrap to two lines (shell-8)");
  assert.match(read("app/cards/printing-page.css"), /@media \(hover: hover\) \{ \.sp-tile:hover/, "no sticky hover lift on touch (collection-14)");
  assert.match(read("app/forge/forge-pose-sheet.tsx"), /if \(at > 0\) cell\?\.scrollIntoView\(\{ block: "nearest" \}\);/, "the pose sheet opens with its close button in view (collection-16)");
  assert.match(read("app/mat/ffa-ring.css"), /\.hud-target \{[^}]*min-height: 44px;/, "tablet target chips are 44px (modes-14)");
  assert.match(tableMatSource(), /usePreloadInspector\(\);/, "the inspector chunk loads while the mat is idle (mat-14)");
  assert.match(read("app/learn/tour/spotlight-geometry.ts"), /export function clampBox\(/, "tour rings stay on screen (shell-11)");
  assert.match(read("app/home/bulletin-board.tsx"), /<BulletinSteps cork=\{cork\} \/>/, "the Bulletin says where you are and steps with buttons (shell-9)");
  for (const file of ["app/collection/collection-page.css", "app/collection/pack-counter.css"]) assert.doesNotMatch(read(file), /font(-size)?:[^;]*\b(9|10|11)px/, `${file}: 12px floor (collection-12)`);
});

test("mobile audit batch 14: ledger stamps match the picker, binder sheet says its name once, props are named", () => {
  const ledger = read("app/story/story-ledger.tsx");
  assert.match(ledger, /import \{ sagaSpine \} from "\.\.\/\.\.\/engine\/story\/saga\.mjs";/, "the ledger reads the same open flags as the picker (story-11)");
  assert.match(ledger, /open=\{arc\.open && \(opens\.get\(chapter\.id\) \?\? false\)\}/);
  assert.match(read("app/collection/series-binder.tsx"), /className=\{`series-binder-head\$\{preview \? "" : " is-in-sheet"\}`\}/, "the sheet's title is not repeated (collection-15)");
  assert.match(read("app/forge/forge-art-desk.tsx"), /<small aria-hidden="true">\{prop\.name\}<\/small>/, "props named under their pictures, not by tooltip (collection-14)");
  assert.doesNotMatch(read("app/forge/forge-art-desk.tsx"), /title=\{prop\.name\}/);
});

test("mobile audit batch 16: owner calls LP-2, LP-3 and LP-5 (compact Library, folded Collection, mini Forge card, paged Rules)", () => {
  assert.match(read("app/cards/printing-page.css"), /@media \(max-width: 430px\) \{\n  \.sp-grid \{ grid-template-columns: repeat\(3, minmax\(0, 1fr\)\);/, "three compact Library tiles under 430px (LP-2)");
  const collection = read("app/collection/collection-page.tsx");
  assert.match(collection, /<details className="collection-more"><summary>More <small>Recently collected<\/small><\/summary><RecentCards/, "recent cards fold behind one More row on phones (LP-3)");
  assert.ok(collection.indexOf('useMediaQuery("(max-width: 760px)")') < collection.indexOf("if (!summary || !state)"), "the media hook runs before the early return");
  const builder = read("app/forge/forge-builder.tsx");
  assert.match(builder, /mini=\{!onePage && FORGE_STEPS\.indexOf\(step\) < 3\}/, "a mini card on Forge steps 1-3 (LP-3)");
  assert.match(builder, /\{narrow && <DockPrice design=\{design\} \/>\}/, "the price rides in the Back/Next row (LP-3)");
  assert.doesNotMatch(builder, /CostMeter design=\{design\} compact/);
  assert.match(read("app/forge/card-forge.css"), /\.forge-dock\.is-fixed \.forge-dock-buttons \{ grid-template-columns: minmax\(76px, auto\) auto minmax\(0, 1fr\);/);
  // LP-5 paging (one section per view, footer on the last page) is tested as behaviour in tests/learn/rules-paging.test.mjs.
  const rules = read("app/learn/rules-reader.tsx");
  assert.match(rules, /const view = sectionView\(selected\.sections, activeSectionId, paged, mark\?\.scope === INTRO_KEY\);/, "the reader pages with the tested rule (LP-5)");
  assert.match(rules, /const openedAt = chapterOpenedAt\.current\.at;/, "reading time counts from opening the chapter");
  assert.match(read("app/learn/reference-pages.tsx"), /Try one turn or play a guided fight against the Crash Test Dummy/, "Quick Start has a short mobile-first introduction");
  assert.match(read("app/learn/quickstart-hero.css"), /\.quickstart-v2 \.quickstart-hero-visual, \.quickstart-v2 \.quickstart-rules-link, \.quickstart-v2 \.quickstart-hero h1 br \{ display: none; \}/, "on phones the hero drops its picture and the Training path link (LP-5)");
});

test("mobile audit batch 17: notes wait behind any open aria-modal sheet, not only registry holds", () => {
  const hooks = read("app/shell/shell-busy-hooks.tsx");
  assert.match(hooks, /const domModal = useSyncExternalStore\(subscribeDomModal, readDomModal, \(\) => false\);\n  return shellOverlayHeld\(\) \|\| domModal;/, "the mat's Your decision sheet holds the toast lane");
  assert.match(hooks, /attributeFilter: \["aria-modal", "open"\]/);
  assert.match(hooks, /window\.requestAnimationFrame\(\(\) => \{ frame = 0; listener\(\); \}\)/, "mutations are coalesced to one check a frame");
});

test("mobile audit batch 18: 44px word and permalink targets, folded study notes and glance, Forge sideways", () => {
  const rules = read("app/learn/rules-reader.css");
  assert.match(rules, /\.section-permalink \{ flex: 0 0 auto; width: 44px; height: 44px;/, "the ¶ Copy link button is 44px");
  assert.match(rules, /\.gloss-term::after \{ content: ""; position: absolute; inset: -12px -4px; \}/, "glossary words get a 44px hit area without moving the line");
  assert.match(read("app/ui/term.css"), /\.term-info::after \{ content: ""; position: absolute; top: 50%; left: 50%; width: 44px; height: 44px;/, "a term's ⓘ clears 44px (a11y: at least 44 x 44; A11Y-D24 replaced the dotted word)");
  assert.match(read("app/learn/fundamentals-page.tsx"), /<details className="exhibit-study"(?:\s[^>]*)?>/, "Fundamentals study notes fold on phones");
  assert.match(read("app/career/personnel-page.tsx"), /<details className="personnel-glance"><summary>At a glance<\/summary>\{glance\}<\/details>/, "Personnel At a glance folds on phones");
  assert.doesNotMatch(read("app/career/personnel.css"), /font:[^;]*\b(9\.5|10)px/, "personnel labels at the 12px floor");
  assert.match(read("app/forge/card-forge.css"), /\.forge-builder-main:has\(> \.forge-bench\) \{ display: grid; grid-template-columns: 168px minmax\(0, 1fr\);/, "sideways the Forge bench stands beside the step");
});

test("mobile-fix-19: selected tab and chip text holds its paper-on-ink pair whatever the cascade-layer order", () => {
  // Unlayered (at column 0, outside any @layer block) so reset's "button { color: inherit }" cannot win in production.
  assert.match(read("app/play/play-setup.css"), /\n\.play-tabs__list button\[aria-selected="true"\] \{ color: var\(--pf-canvas\); \}/, "selected Play settings tab: paper text on the ink fill");
  assert.match(read("app/collection/ownership-look.css"), /\n\.ownership-filters button\[aria-pressed="true"\] \{ color: var\(--pf-on-blue-fill\); \}/, "pressed ownership chip: cream text on the ink-blue fill (W1-16)");
  for (const file of ["app/play/play-setup.css", "app/collection/ownership-look.css"]) {
    const css = read(file); const tail = css.slice(css.lastIndexOf("\n}") + 2);
    assert.match(tail, /aria-(selected|pressed)="true"\] \{ color:/, `${file}: the override sits after the last layer block`);
  }
});

test("mobile-fix-21 (Job Board Phase 2): compact contract rows, 44px Manual chips and Play search", () => {
  const css = read("app/today/job-board.css");
  assert.match(css, /\.jobs-board \{ display: grid; gap: 12px;/, "contracts are compact rows, one under another (4.4 -> about 1.5 screens)");
  assert.match(css, /\.job-row-main \{ display: grid; grid-template-columns: auto minmax\(0, 1fr\) auto;/, "client face, title, tier and fee, Read brief and the fight controls share a row (UX-11)");
  assert.match(css, /\.job-take \{ min-width: 76px; min-height: 44px; \}/, "Fight is a 44px target");
  assert.match(css, /\.job-more \{[^}]*min-height: 44px;/, "the brief opens from a 44px toggle");
  assert.match(read("app/learn/field-manual-page.css"), /\.manual-chip \{ min-width: 44px; min-height: 44px;/, "short Manual chips (Hit, KO, XP) are 44px wide");
  assert.match(read("app/play/play-setup.css"), /\.play-search input \{ flex: 1; align-self: stretch; min-width: 0; min-height: 44px;/, "the fighter search field is 44px tall");
});

test("mobile-fix-22: Fight a Friend tabs, compact Forge home, short hub hero tallies", () => {
  const friends = read("app/play/friends-page.tsx");
  assert.match(friends, /\{phone && <FriendSlot to="head"><FriendWays value=\{way\} onChange=\{chooseWay\} \/><\/FriendSlot>\}/, "phones show one way to play a friend at a time (owner call LP-8); upright, the tabs head the screen");
  assert.match(friends, /role="tablist" aria-label="Ways to play a friend"/);
  assert.match(friends, /\{shows\("open"\) && <OpenInvite phone=\{phone\} paste=\{paste\} setPaste=\{setPaste\} \/>\}/);
  assert.match(friends, /<form className="replay-paste" \{\.\.\.wayPanel\(phone, "open"\)\}/);
  assert.match(read("app/play/friends.css"), /\.friend-ways button\[aria-selected="true"\] \{ color: var\(--pf-canvas\); background: var\(--pf-ink\); \}/);
  assert.match(read("app/forge/forge-home.tsx"), /<ul className="forge-recipes is-compact" data-pager-ignore="">/, "all Forge recipes share a compact shelf on phones");
  assert.match(read("app/forge/card-forge.css"), /\.forge-recipes\.is-compact \{[^}]*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);/);
  assert.match(read("app/shell/mobile-pages.css"), /\.page-hero \.page-hero-tally \{ display: flex;/, "hub hero tallies are one line on phones (every hub, W2-02)");
});

test("mobile-fix-23: the Fundamentals exam button is on the first screen on phones", () => {
  const css = read("app/learn/fundamentals.css");
  assert.match(css, /\.exhibit \{ grid-template-columns: 92px minmax\(0, 1fr\);[^}]*\}\n  \.exhibit > \.exhibit-body \{ display: contents; \}/, "the examiner's card stands beside the exhibit's name");
  assert.match(css, /\.exhibit-photo \{ grid-column: 1; grid-row: 1 \/ span 2;/);
});

test("UX-17: the phone mat's strip gives the name its own row, HP one value, and cosmetic news waits out a match", () => {
  const css = read("app/mat/phone-mat.css");
  // Mobile-28 / W1-01: one row; the name sits outside the squeezed column, Stats is its own 44px cell, HP reads as one value.
  assert.match(css, /grid-template-areas: "portrait name name side stats" "portrait hp hp-value side stats" "meter meter meter meter meter" "roster roster roster roster roster";/);
  const mat = read("app/mat/phone-mat.tsx");
  assert.match(mat, /<strong className="pm-hp-value" aria-hidden="true">\{hpBarWords\(seat\.hp, seat\.maxHp, ghost\)\}<\/strong>/, "HP one value (a stood card's projection reads 25 → 24 while it stands, W2-14)");
  const nameRow = mat.match(/<p className="pm-hud-name" title=\{title\}>([\s\S]*?)<\/p>\s*<button type="button" className="pm-stat-glossary-trigger"[^>]*aria-haspopup="dialog"/);
  assert.ok(nameRow, "the name sits outside the squeezed column, with Stats in its own cell after it");
  assert.match(nameRow[1], /<b>\{title\}<\/b>/);
  const shell = shellAppSource();
  assert.match(read("app/shell/shell-busy.ts"), /Boolean\(toast\.cosmetic\) && \(!now\.home \|\| now\.match \|\| now\.cosmeticHeld\)/);
  assert.match(shell, /pushToast\(\{ kind: "note", cosmetic: true, eyebrow: "Card faces", title: "New card faces"/);
});

test("UX-07: the Desk's close leaves the tab order where its head is only read; the Bulletin's steps come first", () => {
  const shell = read("app/shell/shell.css");
  assert.match(shell, /\.desk-close \{ flex: none; width: 44px; height: 44px; display: none;/);
  assert.match(shell, /\.desk-head \{ position: static;[^}]*\}\n\s*\.desk-close \{ display: grid; \}/);
  const bulletin = read("app/home/bulletin-board.tsx");
  assert.match(bulletin, /<BulletinSteps cork=\{cork\} \/>\n\s*<div ref=\{cork\}/);
  assert.match(bulletin, /strip\.addEventListener\("focusin", reveal\)/);
});

test("UX-21: Escape leaves a watch-it-back reel, playback keys stay on the replay stage, radios take arrows", () => {
  const reel = read("app/mat/bout-reel-dialog.tsx");
  assert.match(reel, /const onEscape = \(\) => \{ if \(onDismiss\) onDismiss\(\);/);
  assert.match(reel, /onCancel: \(event[^=]*=> \{ event\.preventDefault\(\); onEscape\(\); \}/);
  assert.match(reel, /className="button ghost bout-reel__skip" onClick=\{skip\}>\{skipLabel\}</);
  assert.match(reel, /skipLabel=\{skipLabelFor\(beats\[last\]\)\}/);
  assert.match(reel, /const skipLabelFor = [^\n]*: "Skip to the end";/);
  const replay = read("app/replay/replay-page.tsx");
  assert.match(replay, /<div[^>]*className="replay-stage" tabIndex=\{0\}[^>]*onKeyDown=\{onKey\}>/);
  assert.doesNotMatch(replay, /<div className="replay-viewer" onKeyDown/, "Space and the arrows never leak from the speed radios or buttons");
  for (const source of [reel, replay]) assert.match(source, /role="radiogroup"[^>]*onKeyDown=\{radioArrowKeys\}/);
});

test("UX-20: a phone's Forge Type step keeps Type and Aim above the dock and names the pick beside Next", () => {
  const css = read("app/forge/card-forge.css");
  assert.match(css, /\.forge-builder\[data-mode="steps"\] \.forge-kinds \{ grid-template-columns: repeat\(3, minmax\(0, 1fr\)\);/);
  assert.match(css, /\.forge-builder\[data-mode="steps"\] \.forge-kind-line \{ display: block;/);
  const builder = read("app/forge/forge-builder.tsx");
  assert.match(builder, /`\$\{design\.kind\} · \$\{design\.zone\}`/);
  assert.match(builder, />Next <small>\{pick \?\? STEP_TITLES\[next\]\}<\/small>/);
});

test("UX-05: the phone Play ticket shows a two-line power with a labelled 44px control and a separate difficulty line", () => {
  const css = read("app/play/play-phone.css");
  assert.match(css, /\.play-ticket-phone__power \{[^}]*-webkit-line-clamp: 2;/);
  assert.match(css, /\.play-ticket-phone__info \{[^}]*min-width: 44px; min-height: 44px;/);
  const phone = read("app/play/play-phone.tsx");
  assert.match(phone, /className="play-ticket-phone__info" aria-expanded=\{powerOpen\} aria-controls="play-phone-power" aria-label="Full ability"/, "a chevron with a fixed name; aria-expanded says open or closed (app-feel P2)");
  assert.match(phone, /<small className="play-phone-row__extra">\{DIFFICULTIES\[props\.difficulty\]\.label\} opponent/);
});

test("UX-10: the Quarterly Review sums up its rules above Start, keeps the score in the coaching call, names the skip", () => {
  const panel = read("app/today/quarterly-review-panel.tsx");
  assert.match(panel, /<p className="qr-rules">Coach every \{COACHING\.every\} rounds · score = damage<\/p>\n\s*\{record\.active && [^\n]+Resuming uses no extra attempt\.<\/p>\}\n\s*<HostPortal host=\{actionRow\}>\n\s*\{\(record\.active \|\| left > 0\) && <button[^\n]+onClick=\{start\}[^\n]+Resume on the mat/);
  assert.match(panel, /\{record\.active && <button[^\n]+onClick=\{abandon\}/);
  assert.match(read("app/today/quarterly-coaching-fan.tsx"), /<dl className="qr-call-score"[^>]*><div><dt>Round<\/dt>.*<dt>\{names\[0\]\}<\/dt>.*<dt>\{names\[1\]\}<\/dt>/);
  assert.match(read("app/mat/bout-reel-dialog.tsx"), /"Skip to coaching break"\s*:\s*"Skip to the end"/);
});

test("UX-11: a Job Board row names who you fight, opens with Read brief, and starts beside its terms", () => {
  const page = read("app/today/job-board-page.tsx");
  assert.match(page, /<span className="job-vs">vs \{shortName\(contract\.opponent\)\}<\/span>/);
  assert.match(page, /\{open \? "Hide brief" : "Read brief"\}/);
  assert.match(page, /const start = <button type="button" className="button primary job-start" \{\.\.\.WARM_ON_INTENT\} \{\.\.\.launch\.buttonProps\} onClick=\{needsFighter \? chooseFighter : launch\.press\}>/);
  assert.match(page, /<\/ul>\n\s*\{!asSheet && start\}<\/div>/, "beside its terms; on an upright phone it is the contract sheet's foot instead");
  const css = read("app/today/job-board.css");
  assert.match(css, /\.job-more \{[^}]*min-height: 44px;/);
  assert.match(css, /\.job-start \{ min-height: 44px; \}/);
});

test("UX-09: the phone Card Library filters open from a 44px counted Filters button, and clear from the sheet or the empty grid", () => {
  const filters = read("app/cards/library-filters.tsx");
  for (const group of ["Card type", "Ownership", "Playable"]) assert.match(filters, new RegExp(`<h3 id=[^>]+>${group}</h3>`));
  assert.match(filters, /<b className="sp-filter-count" aria-hidden="true">\{on\}<\/b>/);
  assert.match(filters, /className="button ghost sp-filter-clear"[^>]*onClick=\{\(\) => clearFilters\(props\)\}>Clear filters/);
  assert.match(read("app/cards/printing-page.tsx"), /<p className="sp-empty">[^\n]*No cards match\.[^\n]*activeFilters\(filters\) > 0 && <button[^>]*onClick=\{\(\) => clearFilters\(filters\)\}>Clear filters<\/button>/);
  assert.match(read("app/cards/printing-page.css"), /\.sp-filters-open \{[^}]*min-height: 44px;/);
});

test("UX-12: sign-in puts the e-mail field and its 48px button under the title, and the sync pills under What syncs", () => {
  const office = read("app/career/badge-office-view.tsx");
  assert.match(office, /\{title\("Put your agent on file"\)\}\n\s*<p className="office-why"><b>Keep your progress safe on every device\.<\/b><\/p>/);
  const form = office.indexOf('<form className="office-field"'), syncs = office.indexOf("<h4 id={`${fieldId}-syncs`}>What syncs</h4>");
  assert.ok(form > 0 && syncs > form, "the form comes before What syncs");
  assert.ok(office.indexOf('<ul className="office-onfile">') > syncs, "the pills sit under What syncs");
  assert.match(read("app/platform/agent-card.css"), /@media \(orientation: landscape\) and \(max-height: 500px\) \{[^}]*\.agent-card \{/);
});

test("UX-06: Today's named tabs fit a phone, the shift action sits under the Night Shift title, Home stamps the opening level", () => {
  assert.match(read("app/today/today-page.css"), /@media \(max-width: 430px\) \{\n\s*\.today-tabs \.page-tabs button \{ flex: 1 1 0; min-width: 0;/);
  const today = read("app/today/today-page.tsx");
  for (const label of ["Daily", "Jobs", "Schedule"]) assert.ok(today.includes(`label: "${label}"`));
  const shift = read("app/today/today-night-shift.tsx");
  assert.match(shift, /<h2 id="today-night-title">[^\n]*\n\s*\{todaysFiling[^\n]*\(open \|\| unfinished\[today\]\) && button\(today, "Work tonight's shift", true\)\}/);
  assert.match(shift, /const open = canStart && isNightShiftDay\(now\)/, "new shifts stay on the weekend schedule");
  assert.match(shift, /night-shift-saved-title">Saved shifts<\/h3>/, "the dedicated desk exposes unfinished dates separately");
  assert.match(today, /view: "night-shift" \}\s*\}\)\}>Night Shift schedule and saved runs<\/a>/);
  const home = read("app/home/home-work.tsx");
  assert.match(home, /const opensAt = dailyAccess && !dailyAccess\.open \? dailyAccess\.level : null;/);
  assert.match(home, /<small className="mobile-dojo-opens">Daily Bout at L\{opensAt\}/);
  assert.match(read("app/home/home-work.css"), /\.mobile-dojo-opens \{[^}]*color: var\(--pf-brass-text\);/);
});

test("the Pack Counter separates the one-ticket price from the balance and shows the series goal", () => {
  const counter = read("app/collection/pack-counter.tsx");
  assert.match(counter, /label: "Open for 1 ticket", note: `\$\{plural\(tickets, "Booster Ticket"\)\} available`/);
  assert.match(counter, /Math\.min\(chosen\.cardsPerPack, chosen\.total - chosen\.owned\)/);
  assert.match(counter, /reward\.kind === "unlock-character" \? `Collect all \$\{series\.total\} to unlock fighter \$\{name\}` : `Collect all \$\{series\.total\} to unlock \$\{name\}`/);
  assert.match(read("app/collection/pack-counter.css"), /\.pack-counter-open \{ grid-column: 1 \/ -1;[^}]*width: 100%;/);
});

test("W2-08: the Quarterly Review's equipment is a dossier chip that stays a button; Start is the .bout-fight CTA with the next pay under it", () => {
  const panel = read("app/today/quarterly-review-panel.tsx");
  assert.match(panel, /<button type="button" className="qr-equipment" ref=\{buttonRef\} aria-haspopup="dialog" onClick=\{onOpen\}>/);
  assert.match(panel, /className="bout-fight qr-start"[^\n]+onClick=\{start\}[^\n]+\n\s*\{\(record\.active \|\| left > 0\) && <p className="qr-next-pay">\{nextPayWords\(nextMilestone\(week, record\.best, attemptMilestones\(edition, record\.active\)\)\)\}<\/p>\}/);
  const css = read("app/today/quarterly-review.css");
  assert.match(css, /\.qr-equipment \{[^}]*min-height: 64px;/, "the chip is a 44px+ target");
  assert.match(css, /prefers-reduced-motion: reduce\)[^\n]*\.qr-equipment, \.qr-equipment:active \{ transition: none; translate: none; \}/);
});
