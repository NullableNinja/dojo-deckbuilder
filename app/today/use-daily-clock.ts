import { useEffect, useState } from "react";
import { filedNow, untilLocalMidnight } from "./local-day";

/** Refresh at each wall-clock minute and exactly at the local date switch. */
export function useDailyClock() {
  const [now, setNow] = useState(filedNow);
  useEffect(() => {
    let timer = 0;
    function refresh() {
      window.clearTimeout(timer);
      setNow(filedNow());
      const clock = Date.now();
      const untilMinute = 60_000 - clock % 60_000;
      timer = window.setTimeout(refresh, Math.min(untilMinute, untilLocalMidnight(clock)));
    }
    const onVisible = () => { if (document.visibilityState === "visible") refresh(); };
    refresh();
    document.addEventListener("visibilitychange", onVisible);
    return () => { window.clearTimeout(timer); document.removeEventListener("visibilitychange", onVisible); };
  }, []);
  return now;
}
