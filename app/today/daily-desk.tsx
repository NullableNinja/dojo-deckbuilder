// The Daily Bout desk route (#daily): the desk page (app/today/daily-bout-ui.tsx) with the weekly binder page mounted
// in. Kept in its own module because the mat loads daily-bout-ui for the Daily receipt: the weekly page, its code and
// its styles come only with the desk, and only while its earn rule is switched on.
import { Suspense } from "react";
import DailyBoutPage from "./daily-bout-ui";
import { useDailyClock } from "./use-daily-clock";
import { localDayNumber } from "./local-day.ts";
import { weekPageOn } from "./daily-week-page.ts";
import { lazyWithRetry } from "../shell/lazy-with-retry";
import { useWarmMat } from "../mat/warm-mat";

const DailyWeekPage = lazyWithRetry(() => import("./daily-week-page-ui").then((module) => ({ default: module.DailyWeekPage })));

function WeekPageMount() {
  const today = localDayNumber(useDailyClock());
  return <Suspense fallback={null}><DailyWeekPage today={today} /></Suspense>;
}

export default function DailyDesk() {
  useWarmMat();
  return <DailyBoutPage weekPage={weekPageOn() ? <WeekPageMount /> : null} />;
}
