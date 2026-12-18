// A sheet's release and the page's own address change, put in order (P2-02). When a sheet closes in place it steps back
// over the entry it held a moment later; an address replace issued in that moment (Play's format picker closes its
// sheet, then rewrites #play/...) would strip the sheet's mark first, the step back would never happen, and a duplicate
// entry would be left for Back. So while a release is pending, a replace waits for it and then rewrites the page's own
// entry. Imported by app/shell/overlay-history.ts and app/shell/routing.ts; it imports neither, so no cycle forms.

let pending = 0;
const queued: (() => void)[] = [];

/** A sheet will step back over its entry: replaces wait until `end` runs. Returns `end`, which runs once. */
export function beginRelease(): () => void {
  pending += 1;
  let ended = false;
  return () => {
    if (ended) return;
    ended = true;
    pending -= 1;
    if (pending === 0) queued.splice(0).forEach((run) => run());
  };
}

/** Runs `run` now, or once every pending release has landed. */
export function afterRelease(run: () => void) {
  if (pending === 0) run();
  else queued.push(run);
}
