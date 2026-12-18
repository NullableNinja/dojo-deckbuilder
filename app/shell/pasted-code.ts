// A friend's pasted share link or raw code (Fight a Friend's postcards, Instant Replay), read without letting a bad
// escape break the form. A duel link may be the current #play/friend/<code> or an older #duel/<code>. Framework-free.

/** Read a pasted share link or its raw code, without letting a bad escape break the form. */
export function readPastedCode(paste: string, route: "duel" | "replay"): string | null {
  const value = paste.trim();
  const prefix = (route === "duel" ? ["#play/friend/", "#duel/"] : ["#replay/"]).find((candidate) => value.includes(candidate));
  if (!prefix) return value || null;
  const at = value.indexOf(prefix);
  try {
    return decodeURIComponent(value.slice(at + prefix.length)).trim() || null;
  } catch {
    return null;
  }
}
