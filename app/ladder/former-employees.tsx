// Former Employees on the bout card: when floor staffing seated a ghost at this stop, a personnel-file tag says whose
// (your own past run, "back" on the floor it reached, or a Temp Agency temp). Presentation only; the bout itself is the
// normal Ladder bout (engine/ladder/ghost-staffing.mjs seats the ghost).
import { STAFF_SOURCES } from "../../engine/ladder/ghost-staffing.mjs";
import "./former-employees.css";

export type StaffedBy = { source: string; handle: string; floor: number };

/** The tag's words: your own former employee, or a named temp. */
export function staffWords({ source, handle, floor }: StaffedBy) {
  return source === STAFF_SOURCES.own
    ? { stamp: "Former employee", line: `Your old Floor ${floor} self is back, with the deck that run built. Beat it to close the file.` }
    : { stamp: "Temp Agency", line: `${handle} is covering this desk, with the deck their run built on the way to Floor ${floor}.` };
}

export function FormerEmployeeTag({ staffedBy }: { staffedBy?: StaffedBy }) {
  if (!staffedBy) return null;
  const words = staffWords(staffedBy);
  return <p className="former-file"><span className="former-file__stamp">{words.stamp}</span> <span className="former-file__line">{words.line}</span></p>;
}
