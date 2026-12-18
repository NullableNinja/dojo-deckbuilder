// One run of a spotlight tour (docs/spotlight-tutorial-plan.md §3.3): where it stands, what Next, Pause, Resume and Skip
// do, and what is saved. Framework-free, so Node tests drive it with real match facts; app/learn/tour/use-tour.ts wraps it
// for React. Saved progress goes through app/learn/tour/tour-progress.ts and is written only when it changes.
import { afterNext, fillText, guideFor, holds, isDoStep, litTargets, stepIndex, tourPosition, tourProgress, type Facts, type Tour, type TourGuide, type TourStep, type TourTarget } from "./tour-script.ts";
import { fileTour, tourEntry, type TourStatus } from "./tour-progress.ts";
import type { StorageBackend } from "../../platform/save-store.ts";

type RunStatus = "running" | "paused" | "outro" | "ended";
type Store = Pick<StorageBackend, "getItem" | "setItem">;

/** What the overlay shows for the step in hand. */
export type StepView = {
  id: string;
  cue: number;
  title: string;
  text: string;
  /** The action in one line, for a note folded to a strip; null when the step has none. */
  brief: string | null;
  kind: "do" | "explain";
  /** The Next button's words on an explain step. */
  nextLabel: string;
  targets: TourTarget[];
  number: number;
  total: number;
  /** The step waits for the match (the Dummy's turn): the overlay steps aside behind a small chip. */
  waiting: string | null;
};

export type TourView = { status: "running"; step: StepView } | { status: "paused"; step: StepView | null } | { status: "outro"; text: string } | { status: "ended" };

export class TourRunner {
  status: RunStatus;
  index: number;
  readonly tour: Tour;
  /** This run's guide: the tour's guides take turns, one per run (guideFor). */
  readonly guide: TourGuide;
  private readonly store: Store | undefined;
  private reached: string[] = [];
  private ending: TourStatus | null = null;

  /** Runs only when the tour was started (its entry is in progress); otherwise the run is ended from the start. */
  constructor(tour: Tour, store?: Store) {
    this.tour = tour;
    this.store = store;
    const entry = tourEntry(tour.id, store);
    this.status = entry?.status === "in-progress" ? "running" : "ended";
    this.index = stepIndex(tour, entry?.step);
    this.guide = guideFor(tour, entry?.runs ?? 1);
  }

  private get outro() { return this.guide.outro ?? this.tour.outro; }

  /** The step that applies now (catching up past steps the player already did), without changing anything. */
  view(facts: Facts, done: boolean): TourView {
    if (this.status === "ended") return { status: "ended" };
    if (this.status === "outro") return { status: "outro", text: this.outro };
    const position = done ? null : tourPosition(this.tour, facts, this.index);
    if (!position) return this.status === "paused" ? { status: "paused", step: null } : done ? { status: "ended" } : { status: "outro", text: this.outro };
    const step = this.stepView(position.step, position.index, facts, position.waiting);
    return this.status === "paused" ? { status: "paused", step } : { status: "running", step };
  }

  /**
   * Brings the run in line with the facts: moves to the step that applies, saves it, and ends the run when the surface
   * is done (completed) or no step is left (the outro). Returns whether anything changed.
   */
  settle(facts: Facts, done: boolean): boolean {
    if (this.status === "ended" || this.status === "outro") return false;
    if (done) return this.end("completed");
    const position = tourPosition(this.tour, facts, this.index);
    if (!position) { this.status = "outro"; return true; }
    const moved = position.index !== this.index;
    this.index = position.index;
    if (!this.reached.includes(position.step.id)) this.reached.push(position.step.id);
    fileTour(this.tour.id, { status: "in-progress", version: this.tour.version, step: position.step.id }, this.store);
    return moved;
  }

  /**
   * Next, on an explain step. On the tour's last step (or the last of its ending's branch, the Forge's "Finish") it
   * completes the tour; elsewhere, with no step left, the outro says so.
   */
  next(facts: Facts, done: boolean) {
    if (this.status !== "running") return;
    const position = afterNext(this.tour, facts, this.index);
    if (!position && this.atLastStep()) { this.end("completed"); return; }
    this.index = position ? position.index : this.tour.steps.length;
    this.settle(facts, done);
  }

  /** Whether every step after this one is another way of ending (the same branch), so this step closes the tour. */
  private atLastStep() {
    const current = this.tour.steps[this.index];
    return this.tour.steps.slice(this.index + 1).every((step) => Boolean(current?.branch) && step.branch === current.branch);
  }

  /** Escape or Pause: the page is the player's again until they resume. Nothing is lost. */
  pause() { if (this.status === "running") this.status = "paused"; }
  resume() { if (this.status === "paused") this.status = "running"; }

  /** Skip tour: the run ends for good (until "Show me again"); the match carries on. */
  skip() { return this.end("skipped"); }

  /** The outro's button: the tour is done. */
  finish() { return this.end("completed"); }

  /** How the run ended, once it has. */
  get outcome(): TourStatus | null { return this.ending; }

  private end(status: "completed" | "skipped") {
    if (this.status === "ended") return false;
    this.status = "ended";
    this.ending = status;
    fileTour(this.tour.id, { status, version: this.tour.version }, this.store);
    return true;
  }

  private stepView(step: TourStep, index: number, facts: Facts, waiting: boolean): StepView {
    const reached = this.reached.includes(step.id) ? this.reached : [...this.reached, step.id];
    const { number, total } = tourProgress(this.tour, reached, index);
    const cue = step.cues?.findIndex((entry) => holds(entry.when, facts)) ?? -1;
    const copy = step.cues?.[cue];
    const brief = copy?.brief ?? step.brief;
    return {
      id: step.id, cue, title: fillText(copy?.title ?? step.title, facts), text: fillText(copy?.text ?? this.guide.say?.[step.id] ?? step.text, facts), nextLabel: step.nextLabel ?? "Next", brief: brief ? fillText(brief, facts) : null, kind: isDoStep(step) ? "do" : "explain", targets: litTargets(step, facts),
      number, total, waiting: waiting ? fillText(step.waitText ?? "", facts) : null,
    };
  }
}
