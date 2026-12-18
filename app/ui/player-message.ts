// What an error may say to the player. The app throws plain errors with sentences written for players; the browser's
// own errors (a parse failure, a type error, a network or storage exception) carry technical text that is never shown.

const TECHNICAL: readonly (new (...args: never[]) => Error)[] = [SyntaxError, TypeError, RangeError, ReferenceError, URIError, EvalError];

/** The error's own sentence when the app wrote it for players, else `fallback`. */
export function playerMessage(error: unknown, fallback: string): string {
  if (!(error instanceof Error) || !error.message.trim()) return fallback;
  if (TECHNICAL.some((kind) => error instanceof kind)) return fallback;
  if (typeof DOMException === "function" && error instanceof DOMException) return fallback;
  return error.message;
}
