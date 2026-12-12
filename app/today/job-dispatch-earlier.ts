// Crews sent on an earlier day (the Job Board, app/today/job-board-page.tsx). A dispatch is filed under the day it was sent,
// so once the board turns over at midnight its contract is gone from today's board; its report is read from here.
// Kept apart from app/today/job-dispatch.ts, which Home's Today list loads, so Home's first paint carries none of it.
import type { Dispatch } from "./job-dispatch.ts";
import { readJobProgress, type JobProgress } from "./job-progress.ts";

/** Crews sent on a day other than `day` whose report has not been read yet. */
export function earlierDispatches(day: string, progress: JobProgress = readJobProgress()) {
  const dispatches = (progress as JobProgress & { dispatches?: Dispatch[] }).dispatches ?? [];
  return dispatches.filter((entry) => !entry.collected && entry.day !== day);
}
