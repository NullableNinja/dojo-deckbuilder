// The page's scroll, wherever it lives (mobile app-feel #1): the document on most routes, a fixed screen's body
// (.pf-screen-body, app/ui/pf-screen.tsx) where a route is a phone screen. Every scroll-to-top, scroll position and
// scroll listener goes through here, so a route can become a fixed screen without its code knowing.

/** The element that scrolls the current page: a fixed screen's body when one is showing and scrolls, else the document. */
export function screenScroller(): Element {
  const body = document.querySelector<HTMLElement>(".pf-screen-body");
  if (body && /(auto|scroll)/.test(getComputedStyle(body).overflowY)) return body;
  return document.scrollingElement ?? document.documentElement;
}

/** Scroll the page (the document and any screen body) to `top`. */
export function scrollPageTo(top: number, behavior: ScrollBehavior = "auto") {
  window.scrollTo({ top, behavior });
  const scroller = screenScroller();
  if (scroller !== (document.scrollingElement ?? document.documentElement)) scroller.scrollTo({ top, behavior });
}

/** How far the page has scrolled, and how far it can. */
export function pageScroll(): { top: number; range: number } {
  const scroller = screenScroller();
  return { top: scroller.scrollTop, range: Math.max(0, scroller.scrollHeight - scroller.clientHeight) };
}

/** Listen to the page's scroll wherever it happens (capture, so a screen body's scroll counts). Returns the remover. */
export function onPageScroll(listener: () => void): () => void {
  window.addEventListener("scroll", listener, { capture: true, passive: true });
  return () => window.removeEventListener("scroll", listener, { capture: true });
}
