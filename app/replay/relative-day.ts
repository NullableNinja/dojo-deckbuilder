// When a match was filed, in the words a phone row has room for: "Today", "Yesterday", "3 days ago", then a short date
// ("Dec 2", with the year once it is not this one). Calendar days in the player's own time zone, not 24-hour spans.

const DAY_MS = 86_400_000;
const localDayNumber = (date: Date) => Math.round((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())) / DAY_MS);

/** `at` (an ISO time) relative to `now`. An unreadable time reads as nothing, never "Invalid Date". */
export function relativeDay(at: string, now = new Date()): string {
  const when = new Date(at);
  if (Number.isNaN(when.getTime())) return "";
  const days = localDayNumber(now) - localDayNumber(when);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days} days ago`;
  const sameYear = when.getFullYear() === now.getFullYear();
  return when.toLocaleDateString(undefined, sameYear ? { month: "short", day: "numeric" } : { month: "short", day: "numeric", year: "numeric" });
}
