// When a bout watched in Ringside is filed (bug hunt, owner path, Dec 2026): as soon as its reel reaches the last beat,
// so a player who locks the phone, switches apps or reloads on the WON screen keeps the result. "See the report" then
// opens what the bout paid. A reel closed before its end (Escape skips, then closes) files on the close. Either way, once.

/** Files once: at the reel's last beat, or on the close when the end was never reached. `beat` (at the last beat) and
 * `close` give what the filing returned. */
export function fileOnceAtEnd<Filed>(file: () => Filed) {
  let filed: { value: Filed } | null = null;
  const once = () => { filed ??= { value: file() }; return filed.value; };
  return {
    beat(index: number, last: number) { return index >= last ? once() : undefined; },
    close: once,
  };
}
