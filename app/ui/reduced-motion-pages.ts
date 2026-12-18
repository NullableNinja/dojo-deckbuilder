// The page-wide reduced-motion rule (app/ui/reduced-motion-pages.css), switched on only when it applies: motion reduced,
// on a page other than the mat or the Design Lab. A sheet whose media does not match is skipped by the browser, so the
// mat's taps no longer test its `*` against every element they restyle (docs/decisions/speed-battle.md, B21). The shell
// passes the sheet's text in (a `?inline` import), so this module stays plain and testable in Node.

const SHEET_ID = "pf-reduced-motion-pages";
/** Pages that keep their own motion rules under reduced motion (the rule's :not() list). */
const OWN_MOTION_ROUTES = new Set(["playtest", "lab"]);

/** Whether the page-wide rule applies: motion reduced, on a page without its own reduced-motion rules. */
export const pagesNeedStillness = (reduced: boolean, route: string) => reduced && !OWN_MOTION_ROUTES.has(route);

/** Adds the sheet (`css`) once, then turns it on or off for the current motion setting and page. */
export function syncReducedMotionPages(css: string, reduced: boolean, route: string) {
  if (typeof document === "undefined") return;
  let sheet = document.getElementById(SHEET_ID) as HTMLStyleElement | null;
  if (!sheet) {
    sheet = document.createElement("style");
    sheet.id = SHEET_ID;
    sheet.textContent = css;
    document.head.append(sheet);
  }
  sheet.media = pagesNeedStillness(reduced, route) ? "all" : "not all";
}
