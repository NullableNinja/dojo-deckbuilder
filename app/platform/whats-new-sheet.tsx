// The What's new sheet, opened from the Field Agent card's What's new row (and from nowhere else). It reads the day's
// changes from content/whats-new.json, newest first, grouped under their day; an entry with a tryIt hash ends in a
// Try it link that goes there and closes the card. Loaded only when the row is pressed, so neither the shell nor the
// card's first paint carries it. FileSheet brings Escape, the focus trap and focus back on the row.
import { FileSheet } from "../ui/file-sheet";
import { entryDay, WHATS_NEW, type WhatsNewEntry } from "./whats-new.ts";
import { entryKey } from "./whats-new-key.ts";
import "./whats-new-sheet.css";

type Props = { open: boolean; onClose: () => void; onLeave: () => void };

/** The entries under each day, in the file's order (newest day first). */
function byDay(entries: readonly WhatsNewEntry[]) {
  const days = new Map<string, WhatsNewEntry[]>();
  for (const entry of entries) days.set(entry.date, [...(days.get(entry.date) ?? []), entry]);
  return [...days];
}

export default function WhatsNewSheet({ open, onClose, onLeave }: Props) {
  return <FileSheet open={open} onClose={onClose} className="whats-new" eyebrow="Field Agent · Bulletin" title="What's new" doneLabel="Got it" donePrimary>
    {byDay(WHATS_NEW).map(([date, entries]) => <section key={date} className="whats-new-day" aria-label={entryDay(date)}>
      <h3 className="whats-new-date"><time dateTime={date}>{entryDay(date)}</time></h3>
      <ol className="whats-new-list">
        {entries.map((entry) => <li key={entryKey(entry)} className="whats-new-entry">
          <h4>{entry.title}</h4>
          <p>{entry.body}</p>
          {entry.tryIt && <a className="whats-new-try" href={entry.tryIt} onClick={onLeave}>Try it <span aria-hidden="true">›</span></a>}
        </li>)}
      </ol>
    </section>)}
  </FileSheet>;
}
