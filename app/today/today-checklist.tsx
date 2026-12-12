// "Today" on Home (owner, Dec 5): what is still open today, so a returning player knows where to go. Story Mode
// (always on offer: the run to continue, else the chapter picker), the Job
// Board's contracts and crews, the Quarterly Review's attempts, the Daily Bout (owner, Dec 7: one quiet row, its number
// and streak, never a to-do) and the Corporate Ladder. Reads the local stores only (Story Mode's small status record,
// small status reader, never its data); every row links to its page.
import { dailyNumber, streaks, utcDay } from "./daily-bout";
import { readDailyRecord } from "./daily-store";
import { fieldTestStatus } from "../ladder/ladder-status";
import { boardFor, completedOn } from "./job-board";
import { backIn, dispatchesOf } from "./job-dispatch";
import { attemptsLeft, readReview, REVIEW } from "./quarterly-review";
import { navigate } from "../shell/routing";
import { sagaRunLine, sagaStatus } from "../story/story-status";
import { useModeAccess } from "../play/mode-gate";
import "./today-checklist.css";
import { currentWorldFlags } from "../story/world-state.ts";

/** `extra`: on offer, never counted as open (Story Mode, the Daily Bout, a Corporate Ladder run you have not started). */
type Row = { id: string; label: string; detail: string; done: boolean; extra?: boolean; go: () => void };

/** Story Mode's row, always on offer as what's next: the run on the board, else the chapter picker. */
function storyModeRow(): Row {
  const { active } = sagaStatus();
  const go = () => navigate({ page: "campaigns", story: active ? { view: "board" } : {} });
  return active
    ? { id: "story-mode", label: "Continue Story Mode", detail: sagaRunLine(active), done: false, extra: true, go }
    : { id: "story-mode", label: "Story Mode", detail: "Pick a chapter · one board a chapter", done: false, extra: true, go };
}

/** The Daily Bout, quietly: today's number, filed or not, and a streak once there is one worth naming. */
function dailyRow(now: number): Row {
  const today = utcDay(now);
  const record = readDailyRecord();
  const filed = Boolean(record.results[today]);
  const streak = streaks(record, today).played;
  const detail = [filed ? "Filed today" : "One seeded fight, the same for everyone", streak > 1 ? `${streak}-day streak` : ""].filter(Boolean).join(" · ");
  return { id: "daily", label: `Daily Bout #${dailyNumber(today)}`, detail, done: filed, extra: true, go: () => navigate({ page: "daily" }) };
}

function rows(now = Date.now()): Row[] {
  const board = boardFor(undefined, currentWorldFlags());
  const done = completedOn();
  const open = board.filter((contract) => !done.has(contract.id)).length;
  const crews = dispatchesOf().filter((dispatch) => !dispatch.collected);
  const back = crews.filter((dispatch) => Date.parse(dispatch.readyAt) <= now).length;
  const out = crews.filter((dispatch) => Date.parse(dispatch.readyAt) > now).sort((a, b) => a.readyAt.localeCompare(b.readyAt));
  const left = attemptsLeft(readReview());
  const ladder = fieldTestStatus().active;
  return [
    storyModeRow(),
    { id: "jobs", label: "Job Board", detail: back ? `${back} crew${back === 1 ? " is" : "s are"} back with a report` : open ? `${open} of ${board.length} contracts open${out.length ? ` · a crew is ${backIn(out[0].readyAt, now)}` : ""}` : "Every contract done today", done: !open && !back, go: () => navigate({ page: "jobs" }) },
    { id: "weekly", label: REVIEW.title, detail: left ? `${left} of ${REVIEW.attemptsPerDay} attempts left today` : "No attempts left today", done: !left, go: () => navigate({ page: "review" }) },
    dailyRow(now),
    ladder
      ? { id: "ladder", label: "The Corporate Ladder", detail: `Run in progress · Floor ${ladder.floor}, ${ladder.floorName}`, done: false, go: () => navigate({ page: "fieldtest" }) }
      : { id: "ladder", label: "The Corporate Ladder", detail: "Start a run: seven floors, one stop at a time", done: false, extra: true, go: () => navigate({ page: "fieldtest" }) },
  ];
}

export function TodayChecklist() {
  const access = useModeAccess();
  // A mode that is still closed is left off the list: it arrives with the unlock reveal (app/mode-reveal.tsx).
  const list = rows().filter((row) => access.forPlayCard(row.id)?.open !== false);
  const remaining = list.filter((row) => !row.done && !row.extra).length;
  return <section className="shell home-block today-list" aria-labelledby="today-title">
    <header className="home-block-head"><span className="home-block-tab" aria-hidden="true" /><div><h2 id="today-title">Today.</h2><p>{remaining ? `${remaining} thing${remaining === 1 ? "" : "s"} still open today.` : "All caught up for today."}</p></div></header>
    <ul>{list.map((row) => <li key={row.id} className={row.done ? "is-done" : row.extra ? "is-extra" : ""}>
      <button type="button" onClick={row.go}><span className="today-check" aria-hidden="true">{row.done ? "✓" : row.extra ? "+" : ""}</span><span><b>{row.label}</b><small>{row.detail}</small></span><i aria-hidden="true">→</i></button>
    </li>)}</ul>
  </section>;
}
