// Making everything but the lit controls and the tour's note inert (docs/spotlight-tutorial-plan.md §4.3), the way modal
// libraries do it: `inert` covers a whole subtree, so walk from each kept element up to <body> and set `inert` on every
// sibling along the way. Only what this module changed is restored. DOM only; no React, no game.

const SKIPPED = new Set(["SCRIPT", "STYLE", "LINK", "TEMPLATE", "META"]);
/** Marks what this module made inert, so a hit test can see past it (inert elements are not hit-testable). */
const MARK = "data-tour-inert";

/** Makes the page inert around `keep` (each kept element stays live with its subtree). Returns the undo. */
export function inertAround(keep: readonly Element[], root: Element = document.body): () => void {
  const kept = new Set(keep);
  const path = new Set<Element>();
  for (const element of keep) for (let node: Element | null = element; node && node !== root.parentElement; node = node.parentElement) path.add(node);
  const changed: Element[] = [];
  const visit = (parent: Element) => {
    for (const child of Array.from(parent.children)) {
      if (kept.has(child)) continue;
      if (path.has(child)) { visit(child); continue; }
      // A live region that must keep speaking (the route announcer, app/shell/route-focus.ts) is never made inert.
      if (SKIPPED.has(child.tagName) || child.hasAttribute("inert") || child.hasAttribute("data-stay-live")) continue;
      child.setAttribute("inert", "");
      child.setAttribute(MARK, "");
      changed.push(child);
    }
  };
  visit(root);
  return () => { for (const element of changed) { element.removeAttribute("inert"); element.removeAttribute(MARK); } };
}

/**
 * Runs a hit test as the player would see the page without the tour: what the tour made inert is live again for the
 * length of `test` (synchronously, so nothing is painted in between), then inert again. Without this, a control the
 * tour only lights to read (inert) could never be found under the finger.
 */
export function withoutTourInert<T>(test: () => T): T {
  const lifted = Array.from(document.querySelectorAll(`[${MARK}]`));
  for (const element of lifted) element.removeAttribute("inert");
  try { return test(); } finally { for (const element of lifted) if (element.hasAttribute(MARK)) element.setAttribute("inert", ""); }
}

/**
 * Marks the lit controls: each is described by the note's words (aria-describedby), so a screen reader hears the
 * instruction on the control, and carries data-tour-lit, so a fanned hand can lift the lit card above its neighbours.
 */
export function markLit(elements: readonly Element[], id: string): () => void {
  const before = elements.map((element) => [element, element.getAttribute("aria-describedby")] as const);
  for (const [element, previous] of before) {
    element.setAttribute("aria-describedby", previous ? `${previous} ${id}` : id);
    element.setAttribute("data-tour-lit", "");
  }
  return () => {
    for (const [element, previous] of before) {
      element.removeAttribute("data-tour-lit");
      if (previous === null) element.removeAttribute("aria-describedby"); else element.setAttribute("aria-describedby", previous);
    }
  };
}

/** Marks choices a step shows as unavailable (aria-disabled); returns the undo, which restores what each had. */
export function markUnavailable(elements: readonly Element[]): () => void {
  const before = elements.map((element) => [element, element.getAttribute("aria-disabled")] as const);
  for (const [element] of before) element.setAttribute("aria-disabled", "true");
  return () => { for (const [element, previous] of before) { if (previous === null) element.removeAttribute("aria-disabled"); else element.setAttribute("aria-disabled", previous); } };
}

/**
 * Whether a key press would reach a control the tour has not lit through its keyboard shortcut (aria-keyshortcuts, the
 * number keys on a choice sheet), so the overlay can swallow it while a step lights one choice.
 */
export function shortcutOffLimits(key: string, live: readonly Element[], root: ParentNode = document): boolean {
  if (!/^[0-9]$/.test(key)) return false;
  const owners = Array.from(root.querySelectorAll(`[aria-keyshortcuts~="${key}"]`));
  return owners.length > 0 && !owners.some((owner) => live.some((element) => element === owner || element.contains(owner)));
}

/** The open modal dialog on top, if any: the tour must live inside it, because everything outside is inert. */
export function topModalDialog(): HTMLDialogElement | null {
  const open = Array.from(document.querySelectorAll<HTMLDialogElement>("dialog[open]"));
  for (let index = open.length - 1; index >= 0; index -= 1) {
    try { if (open[index].matches(":modal")) return open[index]; } catch { /* :modal unsupported: treat an open dialog as modal */ return open[index]; }
  }
  return null;
}

/** The control to focus for a lit element: itself when it takes focus, else the first control inside it. */
export function focusableIn(element: Element): HTMLElement | null {
  const selector = "button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex='-1'])";
  if (element.matches(selector)) return element as HTMLElement;
  return element.querySelector<HTMLElement>(selector);
}
