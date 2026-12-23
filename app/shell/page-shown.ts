// Waits, inside a screen transition's update (app/shell/route-motion.ts), until the stage shows the page rather than
// its loading note. A module of its own, free of React and CSS, so its timing can be tested without a browser.

/** How often to look. A timer, not an animation frame: the browser runs no frame while a transition's update is pending. */
const LOOK_MS = 16;

/**
 * Resolves once the stage shows no loading note (a lazy page resolved) or `limitMs` pass. A frame-driven look never
 * came back during the update, so a move onto a page still loading (the mat from the Daily Bout desk) waited out the
 * browser's own 4 s limit, with the old page frozen on screen, and was aborted ("timeout in DOM update").
 */
export function pageShown(limitMs: number, stageLoading: () => boolean = () => Boolean(document.querySelector(".view-stage .mat-loading"))): Promise<void> {
  const until = performance.now() + limitMs;
  return new Promise((resolve) => {
    const look = () => (!stageLoading() || performance.now() > until ? resolve() : setTimeout(look, LOOK_MS));
    look();
  });
}
