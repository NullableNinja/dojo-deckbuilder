// Focus after an in-page move to another page (a button, a link, a Desk search result). The control that was pressed
// usually goes with the old page, which drops focus to <body>; the next Tab then skips the whole new page. So the new
// page's heading takes focus (it joins no Tab order). Focus that survived the move, such as a tab in the bar, or that
// the page placed itself, is left where it is. A lazy page is waited for until its heading arrives.
type Stage = { querySelector: (selector: string) => HTMLElement | null };

const focusLost = () => {
  const active = document.activeElement;
  return !active || active === document.body || !active.isConnected;
};

/** Returns a function that stops waiting for a lazy page. */
export function focusNewPage(stage: Stage | null, waitMs = 4000): () => void {
  const land = () => {
    if (!focusLost()) return true;
    const heading = stage?.querySelector("h1");
    if (!heading) return false;
    if (!heading.hasAttribute("tabindex")) heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
    return true;
  };
  if (!stage || land()) return () => undefined;
  const observer = new MutationObserver(() => { if (land()) stop(); });
  const timer = setTimeout(() => stop(), waitMs);
  const stop = () => { observer.disconnect(); clearTimeout(timer); };
  observer.observe(stage as unknown as Node, { childList: true, subtree: true });
  return stop;
}
