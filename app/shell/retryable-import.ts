// A page file's import that a failure never poisons (P2-08). React.lazy caches what its loader resolves for the whole
// session, so a page that failed once offline stayed broken until a full reload. Here each attempt has a version: a
// failed load is dropped (the next get() loads again), retry() moves to a new version that subscribers re-render for,
// and a page left after a failure starts a fresh version next time it opens. Framework-free; app/shell/lazy-with-retry.tsx is the
// React side.
export type RetryableImport<T> = {
  /** The load for the current version: the one in flight, or a new one. A failed load is never kept. */
  get(): Promise<T>;
  version(): number;
  /** Try again: a new version, and every subscriber is told. */
  retry(): void;
  /** Whether this version was started by retry() (its failure means trying in place did not help). */
  startedByRetry(version: number): boolean;
  subscribe(listener: () => void): () => void;
  /** A page that failed is being left: leave its failed version behind, so the next visit loads afresh (no one is told). */
  freshAfterFailure(): void;
};

export function retryableImport<T>(load: () => Promise<T>): RetryableImport<T> {
  let version = 0;
  let failed = -1;
  let retryVersion = -1;
  // The version an unwatched failure moved to. If that one fails unwatched too, it is kept: a render still waiting on the
  // page (it never subscribed, because a suspended render never commits) shows that failure instead of loading forever.
  let movedUnwatched = -1;
  let current: Promise<T> | null = null;
  const listeners = new Set<() => void>();
  const move = () => { version += 1; current = null; };
  /** No one was subscribed when this attempt failed: the player may have left while it loaded, so the next visit loads afresh. */
  const leaveUnwatchedFailure = (attempt: number) => {
    if (listeners.size > 0 || attempt !== version || attempt === movedUnwatched) return;
    move();
    movedUnwatched = version;
  };
  return {
    get() {
      if (current) return current;
      const attempt = version;
      const loading = load().catch((error: unknown) => {
        if (current === loading) current = null;
        failed = attempt;
        leaveUnwatchedFailure(attempt);
        throw error;
      });
      current = loading;
      return loading;
    },
    version: () => version,
    retry() { move(); retryVersion = version; listeners.forEach((listener) => listener()); },
    startedByRetry: (attempt) => attempt === retryVersion,
    subscribe(listener) {
      listeners.add(listener);
      movedUnwatched = -1;
      return () => { listeners.delete(listener); };
    },
    freshAfterFailure() { if (failed === version) move(); },
  };
}
