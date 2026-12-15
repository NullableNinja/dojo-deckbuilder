// What is still open today, for the notification dots (the owner, Dec 13: "a little dot on whatever still has something
// to do"). One data table maps each kind of open work to the place it lives (a place id from app/shell/site-navigation.ts);
// nothing here branches on a mode's name. Framework-free and pure, so Node tests it; app/today/open-tasks-facts.ts reads
// the facts from the records that already exist, and app/today/use-open-tasks.ts feeds the shell.

/** The facts the table reads: every one comes from a record another page already keeps. */
export type TaskFacts = {
  /** Today's Daily Bout has no official result yet. */
  dailyUnplayed: boolean;
  /** Job Board contracts not yet paid today. */
  jobsOpen: number;
  /** Quarterly Review attempts left today, this week. */
  reviewAttemptsLeft: number;
  reviewInProgress?: boolean;
  /** A weekend: tonight's Night Shift is not filed yet. */
  nightShiftUnfiled: boolean;
  /** A Story Mode chapter run is waiting on the board. */
  storyRunParked: boolean;
  /** A Corporate Ladder run is waiting on its floor. */
  ladderRunParked: boolean;
};

export type OpenTask = { id: string; place: string; label: string };
type TaskRule = { id: string; place: string; open: (facts: TaskFacts) => boolean; label: (facts: TaskFacts) => string };

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

/** Append-only: one line per kind of open work. `place` is where it is done. */
export const TASK_RULES: readonly TaskRule[] = [
  { id: "daily-bout", place: "daily", open: (facts) => facts.dailyUnplayed, label: () => "Today's Daily Bout is not fought yet" },
  { id: "job-board", place: "jobs", open: (facts) => facts.jobsOpen > 0, label: (facts) => `${plural(facts.jobsOpen, "contract")} open on the Job Board` },
  {
    id: "quarterly-review", place: "review",
    open: (facts) => facts.reviewAttemptsLeft > 0 || Boolean(facts.reviewInProgress),
    label: ({ reviewAttemptsLeft, reviewInProgress }) => {
      const attempts = reviewAttemptsLeft ? `${plural(reviewAttemptsLeft, "Quarterly Review attempt")} left today` : "";
      return [attempts, reviewInProgress ? "A Quarterly Review attempt is ready to resume" : ""].filter(Boolean).join(". ");
    },
  },
  { id: "night-shift", place: "today", open: (facts) => facts.nightShiftUnfiled, label: () => "Tonight's Night Shift is not worked yet" },
  { id: "story-run", place: "campaigns", open: (facts) => facts.storyRunParked, label: () => "A Story Mode run is waiting on the board" },
  { id: "ladder-run", place: "fieldtest", open: (facts) => facts.ladderRunParked, label: () => "A Corporate Ladder run is waiting on its floor" },
];

/** The open tasks, in table order; `reachable` drops work in a place this player cannot open yet. */
export function openTasks(facts: TaskFacts, reachable: (place: string) => boolean = () => true, rules: readonly TaskRule[] = TASK_RULES): OpenTask[] {
  return rules.filter((rule) => rule.open(facts) && reachable(rule.place)).map((rule) => ({ id: rule.id, place: rule.place, label: rule.label(facts) }));
}

/**
 * The tasks under each key: a task counts at its own place and at every key `keysOf` gives for that place (its parent
 * place, its Thumb Tab, its Desk drawer), so a dot can sit on a page, its tab and its drawer at once.
 */
export function tasksByKey(tasks: readonly OpenTask[], keysOf: (place: string) => readonly string[]): Map<string, OpenTask[]> {
  const byKey = new Map<string, OpenTask[]>();
  for (const task of tasks) {
    for (const key of new Set([task.place, ...keysOf(task.place)])) byKey.set(key, [...(byKey.get(key) ?? []), task]);
  }
  return byKey;
}

/** The dot's accessible words: "2 things to do: ...". */
export const dotLabel = (tasks: readonly OpenTask[]) => `${plural(tasks.length, "thing")} to do: ${tasks.map((task) => task.label).join("; ")}`;
