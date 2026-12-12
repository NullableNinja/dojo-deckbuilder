// The level-up ceremony a result owed (app/collection/deferred-ceremony.ts), played once the player has left the result: when the
// shell has been quiet for a beat (no match, sheet, tour or reveal up, app/shell/shell-busy.ts). The level-up first, then any
// fighters it unmasks; the unlock reveal on Home (app/play/mode-reveal-stage.tsx) waits for both, since each holds the shell.
import { lazy, Suspense, useEffect, useState, useSyncExternalStore } from "react";
import { owedCeremony, settleCeremony, subscribeCeremony, type PendingCeremony } from "./deferred-ceremony.ts";
import { shellHolds, subscribeShellBusy } from "../shell/shell-busy";
import { ShellHold } from "../shell/shell-busy-hooks";

const LevelUpCeremony = lazy(() => import("../career/level-up-ceremony").then((module) => ({ default: module.LevelUpCeremony })));
const UnlockReveal = lazy(() => import("../shell/unlock-reveal").then((module) => ({ default: module.UnlockReveal })));

/** How long the shell must stay quiet before the ceremony starts, so it never lands on a closing sheet. */
const QUIET_BEAT = 450;

export function DeferredCeremonyMount() {
  const owed = useSyncExternalStore(subscribeCeremony, () => owedCeremony(), () => null);
  const [playing, setPlaying] = useState<PendingCeremony | null>(null);
  const [stage, setStage] = useState<"level" | "unlocks">("level");
  useEffect(() => {
    if (playing || !owed) return;
    let quietSince: number | null = null;
    const check = () => {
      if (shellHolds().length > 0 || document.visibilityState !== "visible") { quietSince = null; return; }
      quietSince ??= performance.now();
      if (performance.now() - quietSince >= QUIET_BEAT) { setStage("level"); setPlaying(owed); settleCeremony(); }
    };
    check();
    const poll = window.setInterval(check, 150);
    const stop = subscribeShellBusy(check);
    return () => { window.clearInterval(poll); stop(); };
  }, [owed, playing]);
  if (!playing) return null;
  const finish = () => setPlaying(null);
  return <Suspense fallback={null}>
    <ShellHold reason="reveal" />
    {stage === "level" && <LevelUpCeremony level={playing.level} rewards={playing.rewards} onDone={() => (playing.unlocks.length ? setStage("unlocks") : finish())} />}
    {stage === "unlocks" && <UnlockReveal unlocks={playing.unlocks} level={playing.level} onDone={finish} />}
  </Suspense>;
}
