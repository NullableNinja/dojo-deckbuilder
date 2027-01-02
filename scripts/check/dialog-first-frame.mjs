// Every pop-up's first painted frame is right (app/ui/modal-dialog.ts, app/shell/top-layer.tsx), judged inside
// scripts/check/shell-check.mjs over every dialog any of its phases opens, plus a phase of its own that opens the common
// ones at a phone and a desktop size in light and dark. A first frame is wrong three ways:
//   - painted late: the browser drew a frame between the React commit that rendered the pop-up open and its showModal(),
//     so that frame showed the page without it (the ID card did this on a phone, 2 runs in 7, while it opened from a
//     passive effect);
//   - out of place: under reduced motion, its first frame differs from where it settles (its box or a scroll inside it),
//     as the Field Manual's linked part once landed a frame late (#669 trace);
//   - without focus: focus is not in it on that first frame.
//
// Each browser context gets an init script that hooks React's commits through a DevTools-style hook and wraps
// showModal() and the `open` attribute. An open inside the commit that rendered it (a layout effect: React's DOM changes
// are still undelivered to a MutationObserver) is in time. Any other open is late by the frames painted since the last
// commit, which is the one that rendered it (React runs a commit's passive effects before it starts the next). A canary
// dialog, opened wrong all three ways on purpose, proves the trace can see each.
import { saveEntries, veteranSave } from "../measure/perf-audit.mjs";

/** Runs in the page, before the app: reports each dialog open to `__dialogOpened` (exposed by the check). */
function traceDialogOpens() {
  let frame = 0, lastCommitFrame = 0;
  const tick = () => { frame += 1; requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
    supportsFiber: true, isDisabled: false, renderers: new Map(),
    inject() { return 1; }, checkDCE() {}, onScheduleFiberRoot() {}, onCommitFiberUnmount() {}, onPostCommitFiberRoot() {},
    onCommitFiberRoot() { lastCommitFrame = frame; },
  };
  const observer = new MutationObserver(() => {});
  const watch = () => observer.observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });
  if (document.documentElement) watch(); else document.addEventListener("readystatechange", watch, { once: true });
  // Where the dialog is drawn (its content's box and every scroll inside it) and whether focus is in it.
  const look = (dialog) => {
    const box = (dialog.firstElementChild ?? dialog).getBoundingClientRect();
    let scrolled = 0;
    for (const element of dialog.querySelectorAll("*")) scrolled += element.scrollTop;
    const active = document.activeElement;
    return { x: Math.round(box.x), y: Math.round(box.y), width: Math.round(box.width), height: Math.round(box.height), scrolled: Math.round(scrolled), focused: dialog === active || dialog.contains(active) };
  };
  // Input after an open is the flow using the pop-up (a Tab scrolling a tall card): where it went then is not its own settling.
  let inputs = 0;
  for (const type of ["keydown", "pointerdown", "wheel"]) addEventListener(type, () => { inputs += 1; }, { capture: true, passive: true });
  const same = (a, b) => ["x", "y", "width", "height", "scrolled"].every((key) => Math.abs(a[key] - b[key]) <= 2);
  const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.motion === "reduced";
  // Read before the dialog opens: opening is itself a DOM change.
  const opening = (dialog) => {
    const inCommit = observer.takeRecords().length > 0;
    return { name: String(dialog.className || "dialog").trim().split(/\s+/)[0], at: location.hash, framesLate: inCommit ? 0 : frame - lastCommitFrame, size: `${innerWidth}x${innerHeight}`, theme: document.documentElement.dataset.theme || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"), reduced: reduced() };
  };
  const opened = (dialog, entry) => {
    // The first frame that shows it, then the dialog once it has held still for four frames (or a second has passed).
    requestAnimationFrame(() => {
      if (!dialog.isConnected || !dialog.open) return; // closed before it was ever painted: no first frame to judge
      const first = look(dialog);
      let last = first, still = 0, frames = 0;
      const done = (settled) => window.__dialogOpened?.({ ...entry, first, settled, placed: !entry.reduced || same(first, settled) });
      const size = `${innerWidth}x${innerHeight}`, inputsAtFirst = inputs;
      const settle = () => {
        if (!dialog.isConnected || !dialog.open) { done(last); return; } // closed before it settled: judged on what it showed
        // Turned (a check rotating the phone with the sheet up) or used: judged on where it stood before.
        if (`${innerWidth}x${innerHeight}` !== size || inputs !== inputsAtFirst) { done(last); return; }
        const now = look(dialog);
        still = same(now, last) && now.focused === last.focused ? still + 1 : 0;
        last = now;
        frames += 1;
        if (still >= 4 || frames >= 60) done(now);
        else requestAnimationFrame(settle);
      };
      requestAnimationFrame(settle);
    });
  };
  const show = HTMLDialogElement.prototype.showModal;
  HTMLDialogElement.prototype.showModal = function showModal(...args) { const entry = this.open ? null : opening(this); const result = show.apply(this, args); if (entry) opened(this, entry); return result; };
  const setAttribute = Element.prototype.setAttribute;
  Element.prototype.setAttribute = function trackedSetAttribute(name, value) { const entry = this instanceof HTMLDialogElement && name === "open" && !this.open ? opening(this) : null; const result = setAttribute.call(this, name, value); if (entry) opened(this, entry); return result; };
}

/** Each way a dialog's first frame was wrong: painted late, drawn out of place, or shown without focus. */
function firstFrameProblems(open) {
  const where = `dialog ${open.name} on ${open.at || "the first page"} at ${open.size} ${open.theme}`;
  return [
    open.framesLate > 0 && `${where} opened ${open.framesLate} frame(s) after it was rendered`,
    !open.placed && `${where}: its first frame was drawn out of place (${JSON.stringify(open.first)} before settling at ${JSON.stringify(open.settled)})`,
    !open.first.focused && `${where}: its first frame was shown without focus in it`,
  ].filter(Boolean);
}

/**
 * Watches every context `browser` makes from now on. Returns the opens seen so far and `report(failures)`, which files
 * each dialog whose first frame was wrong and gives the counts: opens, kinds of dialog, and the views they were seen in.
 */
export function watchDialogFirstFrames(browser) {
  const opens = [];
  const newContext = browser.newContext.bind(browser);
  browser.newContext = async (...options) => {
    const context = await newContext(...options);
    await context.exposeBinding("__dialogOpened", (_source, open) => { opens.push(open); });
    await context.addInitScript(traceDialogOpens);
    return context;
  };
  const report = (failures) => {
    const real = opens.filter((open) => open.name !== CANARY);
    for (const open of real) failures.push(...firstFrameProblems(open));
    return { opens: real.length, kinds: new Set(real.map((open) => open.name)).size, views: new Set(real.map((open) => `${open.size} ${open.theme}`)).size };
  };
  return { opens, report };
}

/** The detector's own control (checkDialogFirstFrames): a dialog opened wrong on purpose. */
const CANARY = "first-frame-canary";

/**
 * Runs in the page: a dialog opened a few frames after it was added, with focus taken out of it at once and its content
 * moved after its first frame. The trace must see all three, or it is blind.
 */
async function openCanary(name) {
  const frames = (count) => new Promise((resolve) => { const step = (left) => (left ? requestAnimationFrame(() => step(left - 1)) : resolve()); step(count); });
  const dialog = document.createElement("dialog");
  dialog.className = name;
  dialog.innerHTML = "<div style='height:60px'>Canary</div><button type='button'>OK</button>";
  document.body.append(dialog);
  await frames(3);
  dialog.showModal();
  document.activeElement?.blur();
  await frames(1);
  dialog.firstElementChild.style.marginTop = "40px";
  await frames(12);
  dialog.close();
  dialog.remove();
}

/** Escape, then nothing open: no dialog, no Desk. */
async function closeWithEscape(page) {
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => !document.querySelector("dialog[open], .desk"));
}

/** The pop-ups every run opens, whatever else the other phases reach: the ID card, the Desk, a Field Manual entry (by a
 *  link to one of its parts, and from a chip), and on a phone the Card Library's filters and Play's setup sheets. A
 *  pop-up that does not open throws with its name. */
async function openEveryDialog(page, base, phone) {
  const step = async (name, open) => { try { await open(); } catch (error) { throw new Error(`${name}: ${error.message.split("\n")[0]}`); } };
  await step("the ID card", async () => {
    await page.goto(`${base}#home`);
    await page.waitForSelector(".shell-top");
    await page.locator(".agent-badge").click();
    await page.waitForSelector("dialog.agent-card[open]");
    await closeWithEscape(page);
  });
  await step("the Desk", async () => {
    await page.locator(".shell-tab--desk").click();
    await page.waitForSelector(".desk");
    await closeWithEscape(page);
  });
  await step("a Field Manual part", async () => {
    await page.goto(`${base}#manual/rewards/merit/paid-time-off`);
    await page.waitForSelector("dialog[open] .is-part");
    await closeWithEscape(page);
  });
  await step("a Field Manual chip", async () => {
    await page.goto(`${base}#manual`);
    await page.locator("button.manual-chip").first().click();
    await page.waitForSelector("dialog[open]");
    await closeWithEscape(page);
  });
  if (!phone) return;
  await step("the Card Library's filters", async () => {
    await page.goto(`${base}#cards`);
    await page.locator(".sp-filters-open").first().click();
    await page.waitForSelector("dialog.sp-filter-sheet[open]");
    await closeWithEscape(page);
  });
  await step("Play's setup sheets", async () => {
    await page.goto(`${base}#play`);
    const rows = page.locator(".play-ticket-phone__rows button");
    await rows.first().waitFor();
    for (let row = 0; row < await rows.count(); row += 1) {
      await rows.nth(row).click();
      await page.waitForSelector("dialog[open]");
      await closeWithEscape(page);
    }
  });
}

/** Opens the canary on `page` and files what the trace failed to see in it. */
async function proveOnCanary(page, opens, where, failures) {
  const before = opens.length;
  await page.evaluate(openCanary, CANARY);
  await page.waitForTimeout(300);
  const canary = opens.slice(before).find((open) => open.name === CANARY);
  const blind = !canary ? ["it saw no open"] : [canary.framesLate > 0 || "a late open", !canary.placed || "a first frame out of place", !canary.first.focused || "a first frame without focus"].filter((found) => found !== true);
  if (blind.length) failures.push(`${where}: the first-frame trace missed ${blind.join(", ")} in its canary dialog`);
}

/**
 * The first-frame phase, at a phone and a desktop size, light and dark: the canary, which the trace must catch late, out
 * of place and unfocused, and with `flows` the pop-ups above first (their opens are judged by the report with every
 * other open). Each shell-check part proves its own trace; only one needs the flows. `opens` is what
 * watchDialogFirstFrames has seen. Returns how many views it ran.
 */
export async function checkDialogFirstFrames(browser, base, failures, opens, { flows = true } = {}) {
  let views = 0;
  for (const [width, height] of [[390, 844], [1440, 900]]) for (const theme of ["light", "dark"]) {
    const phone = width < 900;
    const where = `${width}x${height} ${theme}`;
    const context = await browser.newContext({ viewport: { width, height }, colorScheme: theme, isMobile: phone, hasTouch: phone, reducedMotion: "reduce", serviceWorkers: "block" });
    // A Level 30 save, so every mode is open and no first-visit sheet stands over the page.
    await context.addInitScript((entries) => { for (const { key, value } of entries) if (!localStorage.getItem(key)) localStorage.setItem(key, value); }, saveEntries(veteranSave()));
    const page = await context.newPage();
    try {
      if (flows) await openEveryDialog(page, base, phone);
      else { await page.goto(`${base}#home`); await page.waitForSelector(".shell-top"); }
      await proveOnCanary(page, opens, where, failures);
      views += 1;
    } catch (error) {
      failures.push(`${where}: the first-frame ${flows ? "pop-ups did not open" : "canary page did not load"} (${error.message.split("\n")[0]})`);
    }
    await context.close();
  }
  return views;
}
