// Page flags: the shell marks <html>, <body> and .site-frame with a data-shows-* attribute while the page shows a
// given piece (a live mat, the forge builder, a pinned call to action...). Page-wide CSS reads these attributes.
// It used to ask with :has() on html, body or .site-frame, and then every DOM change anywhere (each beat of the
// auto-battle reel) made the browser re-check those rules and restyle the shell. Checking the pieces here costs
// one query per batch of changes, and the attributes only change when a piece comes or goes.
// tests/shell/page-flags.test.mjs keeps page-level :has() from coming back.
import { useLayoutEffect } from "react";

// Each flag's attribute is data-shows-<name>; the selector is the old :has() argument. Pieces are looked for anywhere
// in the document: the ones the .site-frame rules ask about (mats, the forge builder) only ever render inside it.
export const PAGE_FLAGS: Readonly<Record<string, string>> = {
  "live-mat": ".playtest-shell--live",
  "mat-setup": ".playtest-shell--setup",
  "engine-mat": ".playtest-shell--engine",
  "phone-mat": ".phone-shell",
  "match-frame": ".site-frame--match",
  "match-result": ".playtest-shell--live .match-result",
  "mat-inspector": ".playtest-shell--live .playtest-inspector-backdrop",
  "ascend-desk": ".playtest-shell--live .ascend-desk-backdrop",
  "scene-reveal": "body > .scene-reveal",
  "card-inspector": ".universal-card-inspector-backdrop",
  "desk": ".desk",
  "pinned-cta": ".pf-pinned-cta",
  "pinned-fight": ".bout-fight.pf-pinned-cta",
  "field-pinned-cta": ".field-page .pf-pinned-cta",
  "clock-in-pinned": ".field-clock-in.pf-pinned-cta",
  "daily-fight-pinned": ".daily-hero-fight.pf-pinned-cta",
  "flow-screen": '.pf-screen[data-fit="flow"]',
  "pf-screen": ".pf-screen",
  "sticky-tabs": ".page-tabs-shell.is-sticky",
  "live-dock-open": ".live-dock.is-open",
  "forge-page": "main.forge-page",
  "forge-dock-fixed": "main.forge-page .forge-dock.is-fixed",
  "forge-builder": ".forge-builder",
  "forge-gold-actions": ".forge-gold-actions",
  "play-phone": ".play-phone",
  "play-phone-launch": ".play-phone-launch",
  "play-ready": ".play-ready",
  "friend-start-dock": ".friend-panel .friend-start-dock",
  "replay-transport": ".replay-transport",
  "field-reward-accept": ".field-reward-accept",
  "field-ended-actions": ".field-page--ended .field-end > .field-actions",
  "chain-split": ".field-board.is-chain-split",
  "story-board": ".saga-page.is-board > .saga-screen:not(.is-receipt)",
};

// The attributes the selectors above read; a change to any other attribute (a reel's inline style) can't move a flag.
const WATCHED_ATTRIBUTES = ["class", "data-fit"];

export const flagAttribute = (name: string) => `data-shows-${name}`;

export function shownFlags(root: ParentNode, flags = PAGE_FLAGS): Set<string> {
  const pieces = [...root.querySelectorAll(Object.values(flags).join(", "))];
  return new Set(Object.keys(flags).filter((name) => pieces.some((piece) => piece.matches(flags[name]))));
}

function flagHolders(doc: Document): Element[] {
  return [doc.documentElement, doc.body, doc.querySelector(".site-frame")].filter((holder): holder is Element => Boolean(holder));
}

export function markPageFlags(doc: Document, flags = PAGE_FLAGS, Observer: typeof MutationObserver = MutationObserver): () => void {
  const apply = () => {
    const shown = shownFlags(doc, flags), holders = flagHolders(doc);
    for (const name of Object.keys(flags)) for (const holder of holders) holder.toggleAttribute(flagAttribute(name), shown.has(name));
  };
  apply();
  const observer = new Observer(apply);
  observer.observe(doc.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: WATCHED_ATTRIBUTES });
  return () => {
    observer.disconnect();
    for (const name of Object.keys(flags)) for (const holder of flagHolders(doc)) holder.removeAttribute(flagAttribute(name));
  };
}

// A layout effect, so the first paint already carries the flags; later changes land in the observer's microtask,
// which also runs before the browser paints.
export function PageFlags() {
  useLayoutEffect(() => markPageFlags(document), []);
  return null;
}
