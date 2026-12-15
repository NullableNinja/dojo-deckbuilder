import { Suspense, useEffect, useRef } from "react";
import { WeeklyIncident } from "../home/weekly-incident";
import { poolRoster, weeklyActivity } from "../home/weekly-activity.ts";
import { utcDay } from "./daily-bout.ts";
import { lazyWithRetry } from "../shell/lazy-with-retry";
import { serializeRoute, type ScheduleActivity } from "../shell/routing";
import { type Activity, type ActivityGroup } from "./activity-schedule.ts";

const OfficePoolSheet = lazyWithRetry(() => import("../home/office-pool-sheet"));
const RivalryNotice = lazyWithRetry(() => import("../home/rivalry-notice").then((module) => ({ default: module.RivalryNotice })));
const RewardHistory = lazyWithRetry(() => import("../career/reward-history"));
const groups: ActivityGroup[] = ["Daily", "Weekend", "Weekly", "Seasonal"];
const statusText = { open: "Open", gated: "Locked", started: "In progress", filed: "Filed", upcoming: "Scheduled" };

export function TodaySchedule({ activities }: { activities: Activity[] }) {
  return <div className="today-schedule">{groups.map((group) => <section key={group} aria-labelledby={`schedule-${group}`}>
    <h2 id={`schedule-${group}`}>{group}</h2>
    <ul className="today-rows">{activities.filter((activity) => activity.group === group).map(({ label, detail, state, route }) => <li key={label}>
      <a href={serializeRoute(route)}><span className="today-schedule-row"><b>{label}</b><small>{detail}</small></span><span className="today-schedule-state" data-state={state}>{statusText[state]}</span></a>
    </li>)}</ul>
  </section>)}</div>;
}

export function TodayActivity({ activity, now }: { activity: ScheduleActivity; now: number }) {
  const day = utcDay(now);
  const details = weeklyActivity(day);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.scrollIntoView({ block: "start" }); heading.current?.focus({ preventScroll: true }); }, [activity]);
  const labels = { "weekly-incident": "Weekly Incident", "office-pool": "Office Pool", rivalry: "Department Rivalry", rewards: "Reward history" };
  return <main className="page-shell shell today-page today-activity-detail" aria-labelledby="today-activity-title">
    <header className="today-head"><a className="button ghost" href={serializeRoute({ page: "today", schedule: true })}>‹ Today’s schedule</a><h1 id="today-activity-title" tabIndex={-1} ref={heading}>{labels[activity]}</h1></header>
    <Suspense fallback={<p role="status">Opening {labels[activity]}…</p>}>
      {activity === "weekly-incident" && <WeeklyIncident details={details} origin="#today/schedule/weekly-incident" />}
      {activity === "office-pool" && <OfficePoolSheet key={details.board.week} week={details.board.week} roster={poolRoster} table={details.board.incident.table} />}
      {activity === "rivalry" && <RivalryNotice key={day} day={day} />}
      {activity === "rewards" && <RewardHistory />}
    </Suspense>
  </main>;
}
