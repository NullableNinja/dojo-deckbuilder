// What a keyboard or screen-reader player gets when the page changes. A move made from the page (a button, a link, a
// Desk search result) usually takes the pressed control with the old page, which drops focus to <body>; the next Tab
// would then skip the whole new page, so the new page's heading takes focus (it joins no Tab order). Focus that survived
// the move (a tab in the bar) or that the page placed itself is left where it is, and Back or a typed address never
// moves it. Whenever the page changed and its heading did not take focus, one polite live region names the new page,
// so a screen reader is never left silent while the screen behind it changed (A11Y-D25, with the screen transitions of
// app/shell/route-motion.ts). A lazy page is waited for until its heading arrives.
type Stage = { querySelector: (selector: string) => HTMLElement | null };

const focusLost = () => {
  const active = document.activeElement;
  return !active || active === document.body || !active.isConnected;
};

/** The shell's one route announcer: a polite live region, made before anything is said in it. */
function routeAnnouncer(): HTMLElement {
  let node = document.querySelector<HTMLElement>("[data-route-announcer]");
  if (!node) {
    node = document.createElement("p");
    node.className = "sr-only";
    node.setAttribute("aria-live", "polite");
    node.setAttribute("data-route-announcer", "");
    document.body.append(node);
  }
  return node;
}

let pendingSpeech: number | undefined;

/** Says the new page's name once: cleared first, so the same name twice in a row is still said. */
function announcePage(name: string) {
  const node = routeAnnouncer();
  node.textContent = "";
  pendingSpeech = window.setTimeout(() => { node.textContent = name; }, 100);
}

/**
 * Lands focus on the new page's heading when focus went with the old page (`focus`), else names the page in the live
 * region (`announce`). Returns a function that stops waiting for a lazy page.
 */
export function focusNewPage(stage: Stage | null, { focus = true, announce = false, waitMs = 4000 } = {}): () => void {
  const land = () => {
    if (focus && !announce && !focusLost()) return true;
    const heading = stage?.querySelector("h1");
    if (!heading) return false;
    if (focus && focusLost()) {
      if (!heading.hasAttribute("tabindex")) heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    } else if (announce) announcePage((heading.textContent ?? "").trim());
    return true;
  };
  if (!stage || land()) return () => undefined;
  const observer = new MutationObserver(() => { if (land()) stop(); });
  const timer = setTimeout(() => stop(), waitMs);
  const stop = () => { observer.disconnect(); clearTimeout(timer); };
  observer.observe(stage as unknown as Node, { childList: true, subtree: true });
  return stop;
}

let shownPage: string | null = null;

/**
 * After every route change: `page` is the page shown (a change within it, a card or a section, is the same page) and
 * `byPage` whether the move came from the page itself. The first page is the browser's own start: nothing moves.
 */
export function arriveOnPage(stage: Stage | null, page: string, byPage: boolean): () => void {
  const changed = shownPage !== null && shownPage !== page;
  shownPage = page;
  routeAnnouncer();
  // A page left within the announcer's 100ms is never named after it: the page now shown speaks for itself. (The same
  // page committed again, as the route mover may, keeps its pending name.)
  if (changed) window.clearTimeout(pendingSpeech);
  if (!byPage && !changed) return () => undefined;
  return focusNewPage(stage, { focus: byPage, announce: changed });
}
