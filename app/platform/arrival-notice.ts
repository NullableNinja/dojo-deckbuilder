// When progress from the player's other device asks for a refresh, and when to say so (owner bug: "Progress arrived
// from your other device" came back every couple of minutes on one phone).
//
//   - Only records the cloud really changed arrive here (app/platform/cloud-sync.ts reports nothing else).
//   - A record something on the page shows live (the career store, a watched record) has already updated in place: no
//     note. Only a record a page read once needs the refresh.
//   - At most one note a visit. Once shown (dismissed, timed out or acted on), the visit stays quiet; the refresh it
//     offers starts a new visit, which reads every record fresh, so only progress arriving after that can bring it back.
//   - Never over a bout, Autopilot, a pack opening or any other hold of the shell (app/shell/shell-busy.ts): the note
//     waits until the shell is quiet.
// Framework-free, for Node tests.

export type ArrivalNoticeDeps = {
  /** True when a merge that writes this record shows on the page without a refresh. */
  shownLive(name: string): boolean;
  /** True while something must not be interrupted. */
  busy(): boolean;
  /** Hear when the shell's holds change. Returns the unsubscribe function. */
  onBusyChange(listener: () => void): () => void;
  /** Show the note. */
  show(): void;
};

export function createArrivalNotice({ shownLive, busy, onBusyChange, show }: ArrivalNoticeDeps) {
  let shown = false;
  let waiting = false;
  let stopWaiting: (() => void) | null = null;

  const tryShow = () => {
    if (shown || !waiting) return;
    if (busy()) { stopWaiting ??= onBusyChange(tryShow); return; }
    stopWaiting?.();
    stopWaiting = null;
    waiting = false;
    shown = true;
    show();
  };

  return {
    /** Records a sync wrote on this device from the cloud. */
    arrived(applied: readonly string[]) {
      if (shown || !applied.some((name) => !shownLive(name))) return;
      waiting = true;
      tryShow();
    },
    /** Whether the note is waiting for a quiet shell (tests). */
    get waiting() { return waiting; },
  };
}
