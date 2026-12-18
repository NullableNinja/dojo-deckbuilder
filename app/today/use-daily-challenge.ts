// Today's Daily Bout challenge for Home (app/home): the rotation (app/today/daily-challenge.ts) loads after Home has
// painted, so Home's own bundle carries none of it. Pages that are their own chunk (Today, the Daily Bout desk) import
// daily-challenge directly.
import { useEffect, useState } from "react";
import { softFailure } from "../platform/soft-failure.ts";
import { localDayNumber } from "./local-day.ts";
import type { DailyChallenge } from "./daily-challenge.ts";

/** The day's challenge once the rotation has loaded, else null. `day`: the filed day (default today). */
export function useDailyChallenge(day = localDayNumber()): DailyChallenge | null {
  const [challenge, setChallenge] = useState<DailyChallenge | null>(null);
  useEffect(() => {
    let live = true;
    import("./daily-challenge.ts").then((module) => { if (live) setChallenge(module.dailyChallenge(day)); }).catch((error) => softFailure("daily-challenge-load", error));
    return () => { live = false; };
  }, [day]);
  return challenge?.day === day ? challenge : null;
}
