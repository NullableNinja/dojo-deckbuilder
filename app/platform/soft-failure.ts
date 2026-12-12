// Soft failures: an error the app recovers from on purpose (a failed lazy load, an engine fault in a preview, a
// listener that threw) but that must not vanish. Call softFailure(context, error) from the catch that recovers: it
// counts every failure by context and, in a development build, logs the first one per context to the console. The
// recovery itself (the fallback value, the retry, the quiet UI) stays in the caller, so behaviour is unchanged.
// Catches that only guard blocked storage (private mode, quota) stay silent with a comment instead.

const counts = new Map<string, number>();

/** A Vite development build; Node tests have no build environment, so they only count. */
const devBuild = () => Boolean((import.meta as ImportMeta & { env?: { DEV?: boolean } }).env?.DEV);

/** Record a failure the caller recovers from; logs the first one per context in a development build. */
export function softFailure(context: string, error: unknown): void {
  const seen = counts.get(context) ?? 0;
  counts.set(context, seen + 1);
  if (seen === 0 && devBuild()) console.warn(`[soft failure] ${context}`, error);
}

/** How many soft failures each context has recorded this session (for tests and debugging). */
export const softFailureCounts = (): ReadonlyMap<string, number> => counts;
