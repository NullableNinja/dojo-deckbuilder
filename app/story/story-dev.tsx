// Dev-only harness for the Story Mode v2 phone screens (saga-dev.html; never in a build). It plays a chapter of the
// demo package with the real screens and the engine; bouts are filed by the engine's own simulator stand-in
// (engine/story/sim.mjs simBout) until app/story/story-launch.ts launches them on the real mat (the m1.5 step). The save
// is kept in sessionStorage as seed + actions, so a reload restores the same state.
import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";
import { simBout } from "../../engine/story/sim.mjs";
import { replay, createChapterRun } from "../../engine/story/chapter-run.mjs";
import { emptySaga, sagaSpine } from "../../engine/story/saga.mjs";
import { loadSagaChapters, sagaEnv } from "./story-package";
import { SagaArcPicker } from "./story-arc";
import { SagaChapterPlay } from "./story-play";
import type { RunAction } from "./story-view.ts";
import "../ui/globals.css";
import "./story.css";
import { visitStorage } from "../platform/save-store.ts";

const params = new URLSearchParams(location.search);
const theme = params.get("theme") === "dark" ? "dark" : params.get("theme") === "light" ? "light" : matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
document.documentElement.dataset.theme = theme;
document.documentElement.style.colorScheme = theme;
const KEY = "saga-dev-run";
type Saved = { arcId: string; chapterId: string; seed: number; actions: RunAction[] };
const read = (): Saved | null => { try { return JSON.parse(visitStorage.getItem(KEY) ?? "null"); } catch { /* storage blocked or the record unreadable: use the fallback */ return null; } };
const write = (saved: Saved | null) => { try { if (saved) visitStorage.setItem(KEY, JSON.stringify(saved)); else visitStorage.removeItem(KEY); } catch { /* storage blocked */ } };

function Harness() {
  const env = sagaEnv();
  const [run, setRun] = useState<Saved | null>(read);
  const still = params.get("still") === "1" || matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!run) return <SagaArcPicker env={env} progress={{ won: [], current: null }} shelf={{ spine: sagaSpine(env.pkg, emptySaga(env.pkg)), keepsake: () => ({ deskItem: null, card: null }), stamp: () => null }} onPlay={(arcId, chapterId) => { const next = { arcId, chapterId, seed: Number(params.get("seed")) || 7, actions: [] }; write(next); setRun(next); }} />;
  return <SagaChapterPlay env={env} arcId={run.arcId} chapterId={run.chapterId} seed={run.seed} actions={run.actions} still={still}
    onChange={(actions) => write({ ...run, actions })}
    onBout={(_bout, how, file) => {
      // The stand-in: the engine's simulator plays the bout from the current state (read back from the save).
      const saved = read() ?? run;
      const state = replay(env, createChapterRun(env, { arcId: saved.arcId, chapterId: saved.chapterId, seed: saved.seed }), saved.actions);
      const result = simBout(env, state);
      const playedBy = how === "hand" || how === "restart" ? "hand" : "watched";
      window.setTimeout(() => file({ won: result.won, hpAfter: result.hpAfter, opponentHpAfter: result.opponentHpAfter, how: playedBy }), 300);
    }}
    onExit={() => { write(null); setRun(null); }} />;
}

// Every chapter, loaded before the first render (app/story/story-package.ts loads chapters on demand).
loadSagaChapters("all").then(() => createRoot(document.getElementById("saga-dev")!).render(<StrictMode><Harness /></StrictMode>));
