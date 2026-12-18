// The one history entry an open card Dossier holds over a mat: its own #cards/... address, pushed over whatever address
// the mat had (#play/quick-duel, #play/friend, #fundamentals/...). Back closes the Dossier and stays on the mat; closing
// it in place steps back over the entry, so the mat's exact address returns and no dead entry is left. This is the rule
// app/shell/overlay-history.ts applies to the Desk and the ID card: hold one entry, Back closes, close-in-place steps back.
import { pushTransientRoute, replaceTransientRoute, serializeRoute, type SiteRoute } from "../shell/routing.ts";

export function cardEntry() {
  /** The #cards/... address the open Dossier holds; "" while it holds none. */
  let shown = "";
  /** Whether opening really added an entry (pushTransientRoute adds none when the address already is the card's). */
  let pushed = false;
  /** Steps back closing asked for that the browser has not delivered yet (history.back() lands a task later). A card
   *  opened inside that moment takes its entry only once the step lands, or the step would pop it off at once. */
  let ownSteps = 0;
  const forget = () => { shown = ""; pushed = false; };
  const ours = () => pushed && window.location.hash === shown && Boolean(window.history.state?.ddbTransientRoute);
  const entry = {
    /** The Dossier shows `route`: the first card pushes one entry; turning to another card replaces it. */
    open(route: SiteRoute) {
      if (ownSteps) return;
      const hash = serializeRoute(route);
      if (hash === shown) return;
      if (shown) {
        replaceTransientRoute(route);
        shown = hash;
        return;
      }
      const before = window.location.hash;
      pushTransientRoute(route);
      shown = hash;
      pushed = window.location.hash !== before;
    },
    /** Closed in place (×, backdrop, Escape, or it went away): step back over its entry if that entry is still current. */
    close() {
      const step = ours();
      forget();
      if (step) { ownSteps += 1; window.history.back(); }
    },
    /**
     * After a popstate: true when Back or Forward left the Dossier's entry, so the Dossier must close. `showing` is the
     * card the Dossier shows now, if one is open: when the popstate is closing's own late step and a card was opened
     * meanwhile (even the same card again, which changes nothing on screen), it takes its entry now.
     */
    left(showing: SiteRoute | null = null) {
      if (ownSteps) {
        ownSteps -= 1;
        // A task later: every popstate listener (the shell's router among them) must read the mat's address first, or
        // the router would take the card's address for a page change and unmount the mat.
        if (showing && !ownSteps) window.setTimeout(() => { if (!ownSteps && !shown) entry.open(showing); }, 0);
        return false;
      }
      if (!shown || window.location.hash === shown) return false;
      forget();
      return true;
    },
    /** The mat went away (a page opened from the Dossier): forget the entry without touching history. */
    reset() { forget(); ownSteps = 0; },
  };
  return entry;
}
