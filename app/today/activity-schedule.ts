// The Today schedule and the Bulletin's event rows: each activity's state (open, started, filed, gated, upcoming), its
// one-line detail and where it opens, read from the stores that own them.
import { filedIncident, weeklyActivity } from "../home/weekly-activity.ts";
import { bracketComplete, MAX_POINTS, poolScore, roundsPlayed } from "../home/office-pool.ts";
import { readPoolEntry } from "../home/office-pool-store.ts";
import { readRivalry } from "../home/rivalry-store.ts";
import { seasonOfDay, seasonStartDay, SEASON_DAYS, yourTotal } from "../home/rivalry.ts";
import type { SiteRoute } from "../shell/routing.ts";
import { readSavedNightStatus } from "../story/story-status.ts";
import { currentWorldFlags } from "../story/world-state.ts";
import { activityIsSaved } from "./event-handoff.ts";
import { dayLabel, utcDay, type DailyRecord } from "./daily-bout.ts";
import { boardFor, completedOn } from "./job-postings.ts";
import { localDay, localDayNumber } from "./local-day.ts";
import { attemptsLeft, readReview, reviewScoreGoal } from "./quarterly-review.ts";
import { isNightShiftDay, nextNightShiftDate } from "./today-day.ts";

export type ActivityGroup = "Daily" | "Weekend" | "Weekly" | "Seasonal";
type ActivityState = "open" | "gated" | "started" | "filed" | "upcoming";
/** `term`: the Field Manual entry the label names, when it has one (the label links it). */
export type Activity = { group: ActivityGroup; label: string; term?: string; state: ActivityState; detail: string; route: SiteRoute };
const shiftDateLabel = new Intl.DateTimeFormat(undefined, { weekday: "long", month: "short", day: "numeric" });

function nightShiftActivity(date: Date): Activity {
  const route = { page: "campaigns", story: { view: "night-shift" } } as const;
  // Night Shift opens only on local weekend days (today-day.ts isNightShiftDay), so it is the Weekend row.
  const row = { group: "Weekend", label: "Night Shift", route } as const;
  const { filedToday, resumable } = readSavedNightStatus(localDay(date));
  const saved = resumable === 1 ? "1 saved shift to resume" : `${resumable} saved shifts to resume`;
  if (filedToday) return { ...row, state: "filed", detail: resumable ? `Today's shift filed · ${saved}` : "Today's shift filed" };
  if (resumable) return { ...row, state: "started", detail: saved };
  if (isNightShiftDay(date)) return { ...row, state: "open", detail: "A new shift is available today" };
  return { ...row, state: "upcoming", detail: `Next shift ${shiftDateLabel.format(nextNightShiftDate(date))}` };
}

/** An activity the player cannot open yet is shown as gated, with the way to its Clearance requirement. */
const gateWith = (canOpen: (page: SiteRoute["page"]) => boolean) => (activity: Activity): Activity =>
  canOpen(activity.route.page) ? activity : { ...activity, state: "gated", detail: "View the Clearance requirement" };

/** The Bulletin and Today use the same live facts, destinations and gate for their three rotating events. */
export function bulletinActivities(now = Date.now(), canOpen: (page: SiteRoute["page"]) => boolean = () => true): Activity[] {
  // The Bulletin runs on UTC weeks, the same for everyone (app/home/bulletin.ts); the dailies in
  // activitySchedule turn over at the player's local midnight instead (local-day.ts).
  const day = utcDay(now);
  const incident = weeklyActivity(day);
  const { board, id } = incident;
  const pool = readPoolEntry(board.week);
  const played = roundsPlayed(pool.results);
  const picks = pool.picks.flat().filter(Boolean).length;
  const rivalry = readRivalry(day);
  const end = seasonStartDay(seasonOfDay(day)) + SEASON_DAYS - 1;
  const incidentSaved = activityIsSaved({ kind: "incident", id });
  const incidentFiled = filedIncident(incident);
  // The Office Pool bracket has three rounds and seven picks (4 + 2 + 1 bouts, office-pool.ts).
  const rows: Activity[] = [
    { group: "Weekly", label: "Weekly Incident", state: incidentSaved ? "started" : incidentFiled ? "filed" : "open", detail: `${board.incident.title}${incidentFiled ? incidentFiled.won ? " · Won" : " · Lost" : ""}`, route: { page: "today", schedule: "weekly-incident" } },
    { group: "Weekly", label: "Office Pool", term: "office-pool", state: played === 3 ? "filed" : played || picks ? "started" : "open", detail: played === 3 ? `${poolScore(pool.picks, pool.results)} of ${MAX_POINTS} points` : played ? `${played} of 3 rounds settled` : bracketComplete(pool.picks) ? "Picks ready to lock" : `${picks} of 7 picks`, route: { page: "today", schedule: "office-pool" } },
    { group: "Seasonal", label: "Department Rivalry", state: rivalry.side ? "started" : "open", detail: rivalry.side ? `${rivalry.side} · ${yourTotal(rivalry)} K.O.s · closes ${dayLabel(end)}` : `Choose a department · closes ${dayLabel(end)}`, route: { page: "today", schedule: "rivalry" } },
  ];
  return rows.map(gateWith(canOpen));
}

export function activitySchedule(now: number, daily: DailyRecord, canOpen: (page: SiteRoute["page"]) => boolean): Activity[] {
  const day = localDayNumber(now);
  const date = new Date(now);
  const result = daily.results[day];
  const jobs = boardFor(localDay(date), currentWorldFlags());
  const done = completedOn(localDay(date));
  const jobsOpen = jobs.filter(({ id }) => !done.has(id)).length;
  const review = readReview();
  const left = attemptsLeft(review, localDay(date));
  const gate = gateWith(canOpen);

  return [
    gate({ group: "Daily", label: "Daily Bout", state: activityIsSaved({ kind: "daily", day }) ? "started" : result ? "filed" : "open", detail: result ? `${result.won ? "Won" : "Lost"} in ${result.rounds} ${result.rounds === 1 ? "round" : "rounds"}` : "One official seeded bout each day", route: { page: "daily" } }),
    gate({ group: "Daily", label: "Job Board", state: jobsOpen === 0 ? "filed" : jobsOpen < jobs.length ? "started" : "open", detail: `${jobsOpen} of ${jobs.length} contracts open today`, route: { page: "jobs" } }),
    gate(nightShiftActivity(date)),
    gate({ group: "Weekly", label: "Quarterly Review", state: review.active ? "started" : left ? "open" : "filed", detail: review.active ? "Attempt saved" : `${left} ${left === 1 ? "attempt" : "attempts"} left today · ${reviewScoreGoal(review.best)}`, route: { page: "review" } }),
    ...bulletinActivities(now, canOpen),
  ];
}
