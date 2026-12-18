// The facts behind the notification dots (app/today/open-tasks.ts), read from the records the pages already keep. Read
// only: nothing here files, spends or migrates. Loaded on demand by app/today/use-open-tasks.ts, so the shell's first
// paint carries none of the Job Board or Quarterly Review data.
import { nightsOf } from "../../engine/story/night-shift.mjs";
import { fieldTestStatus } from "../ladder/ladder-status.ts";
import { saveKey } from "../platform/save-manifest.ts";
import { saveStorage } from "../platform/save-store.ts";
import { softFailure } from "../platform/soft-failure.ts";
import { sagaStatus } from "../story/story-status.ts";
import { currentWorldFlags } from "../story/world-state.ts";
import { readDailyRecord } from "./daily-store.ts";
import { boardFor, completedOn } from "./job-postings";
import { localDay, localDayNumber } from "./local-day.ts";
import { attemptsLeft, readReview } from "./quarterly-review";
import { isNightShiftDay } from "./today-day.ts";
import type { TaskFacts } from "./open-tasks.ts";

const SAGA_RECORD = saveKey("paper-fu-story-saga-v1");

function nightFiled(day: string) {
  try { return nightsOf(JSON.parse(saveStorage.getItem(SAGA_RECORD) ?? "null")).archive.some((entry: { day: string }) => entry.day === day); } catch (error) { softFailure("open-tasks-night", error); return true; } // unreadable: count it filed, never nag
}

/** Today's facts on this device. */
export function readTaskFacts(now = new Date()): TaskFacts {
  const board = boardFor(undefined, currentWorldFlags());
  const done = completedOn();
  const review = readReview();
  return {
    dailyUnplayed: !readDailyRecord().results[localDayNumber(now.getTime())],
    jobsOpen: board.filter((contract) => !done.has(contract.id)).length,
    reviewAttemptsLeft: attemptsLeft(review),
    reviewInProgress: Boolean(review.active),
    nightShiftUnfiled: isNightShiftDay(now) && !nightFiled(localDay(now)),
    storyRunParked: Boolean(sagaStatus().active),
    ladderRunParked: Boolean(fieldTestStatus().active),
  };
}
