// When a bout watched in Ringside is filed (bug hunt, owner path, Dec 2026): as soon as its reel reaches the last beat,
// so a player who locks the phone, switches apps or reloads on the WON screen keeps the result. "See the report" then
// only closes the reel. A reel closed before its end (Escape skips, then closes) files on the close. Either way, once.

/** Files once: at the reel's last beat, or on the close when the end was never reached. */
export function fileOnceAtEnd(file: () => void) {
  let filed = false;
  const once = () => { if (filed) return; filed = true; file(); };
  return {
    beat(index: number, last: number) { if (index >= last) once(); },
    close: once,
  };
}
