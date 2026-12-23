// An entry's identity in content/whats-new.json: its date and title, so a second change filed the same day still counts
// as new. Dependency-free, so the build (vite.config.ts) and the app name the newest entry the same way.
export const entryKey = (entry: { date: string; title: string }) => `${entry.date}|${entry.title}`;

/** The newest entry's key (the file is newest first), or null when nothing is filed. */
export const newestKey = (entries: readonly { date: string; title: string }[]) => (entries[0] ? entryKey(entries[0]) : null);
