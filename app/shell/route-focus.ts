// What a keyboard or screen-reader player gets when the page changes (A11Y-D25). The old page usually takes the
// focused control with it (a button, a link, a Back from a page), which drops focus to <body>, and the next Tab would
// skip the whole new page; so whenever focus has dropped, the new page's heading takes it (or its first control, when
// it has no heading), and a screen reader reads that. Focus that survived the move (a tab in the bar) or that the page
// placed itself is left alone, and then one polite live region says the new screen's name instead, as the top bar names
// it. Never both, never twice, and nothing for the first page (the browser's own start) or for a change within a page
// (a card, a tab). A lazy page is waited for until its heading arrives, and the wait survives the same page committed
// again. While a modal dialog is open the screen behind it is not named: the dialog is what the player is in.
type Stage = { querySelector: (selector: string) => HTMLElement | null };

const focusLost = () => {
  const active = document.activeElement;
  return !active || active === document.body || !active.isConnected;
};

/** The shell's one route announcer: a polite live region, made before anything is said in it, never made inert. */
function routeAnnouncer(): HTMLElement {
  let node = document.querySelector<HTMLElement>("[data-route-announcer]");
  if (!node) {
    node = document.createElement("p");
    node.className = "sr-only";
    node.setAttribute("aria-live", "polite");
    node.setAttribute("data-route-announcer", "");
    node.setAttribute("data-stay-live", "");
    document.body.append(node);
  }
  return node;
}

let pendingSpeech: number | undefined;

/** Says the screen's name once: cleared first, so the same name twice in a row is still said. */
function announcePage(name: string) {
  if (document.querySelector("dialog:modal")) return;
  const node = routeAnnouncer();
  node.textContent = "";
  pendingSpeech = window.setTimeout(() => { node.textContent = name; }, 100);
}

const FIRST_CONTROL = "a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex='0']";

/** Gives focus to `target` without scrolling and without adding a heading to the Tab order. */
function takeFocus(target: HTMLElement) {
  if (target.tagName === "H1" && !target.hasAttribute("tabindex")) target.tabIndex = -1;
  target.focus({ preventScroll: true });
}

/**
 * Once the page's heading is there: focus that dropped goes to it; else, when `name` is given, the live region says it.
 * A page with no heading by `waitMs` hands dropped focus to its first control. Returns a function that stops waiting.
 */
export function focusNewPage(stage: Stage | null, { name = "", waitMs = 4000 } = {}): () => void {
  const land = () => {
    const heading = stage?.querySelector("h1");
    if (!heading) return false;
    if (focusLost()) takeFocus(heading);
    else if (name) announcePage(name);
    return true;
  };
  if (!stage || land()) return () => undefined;
  const observer = new MutationObserver(() => { if (land()) stop(); });
  const timer = setTimeout(() => {
    stop();
    const control = stage.querySelector(FIRST_CONTROL);
    if (focusLost() && control) takeFocus(control);
    else if (!focusLost() && name) announcePage(name);
  }, waitMs);
  const stop = () => { observer.disconnect(); clearTimeout(timer); };
  observer.observe(stage as unknown as Node, { childList: true, subtree: true });
  return stop;
}

let shownPage: string | null = null;
let waiting: () => void = () => undefined;

/**
 * After every route change: `page` is the page shown (a change within it is the same page), `byPage` whether the move
 * came from the page itself, `name` the screen's name (app/shell/shell-top.tsx screenTitle). The returned cleanup does
 * nothing: a wait for a lazy page is stopped only by the next page, never by the same page committed again.
 */
export function arriveOnPage(stage: Stage | null, page: string, byPage: boolean, name: string): () => void {
  const first = shownPage === null, changed = !first && shownPage !== page;
  shownPage = page;
  routeAnnouncer();
  if (changed) {
    // A page left within the announcer's 100ms is never named after it: the page now shown speaks for itself.
    window.clearTimeout(pendingSpeech);
    waiting();
    waiting = focusNewPage(stage, { name });
  } else if (!first && byPage) focusNewPage(stage); // the same page asked for again: only a dropped focus is caught
  return () => undefined;
}
