// The Casebook's bar for a case (docs/story/rebuild-2026-12.md §5.2): an arc told on one hand-made board. Its own events
// carry every run (none drawn from the act or global decks), its set piece is one of its placed story stops, and its
// verdict bout is never easier than its fights. Called by the package validator (package-check.mjs) for every arc; it
// reports through the validator's collector. Pure.

/** A case's own events: what a first run can meet and what only a replay deals (the package guide's targets). */
export const CASE_BAR = Object.freeze({ firstRun: 12, replayOnly: 6, stopBoxes: 4 });
export const DIFFICULTY_ORDER = Object.freeze(["student", "certified", "master"]);

/**
 * The boxes a story stop shows a reader: every unconditional beat but its choice, plus one for its conditional lines
 * (they answer world flags that exclude each other, so a run sees one of them).
 */
const boxesShown = (beats) => beats.filter((beat) => beat.kind !== "choice" && !beat.when).length + (beats.some((beat) => beat.kind !== "choice" && beat.when) ? 1 : 0);

/** The rank of a bout's difficulty (student, certified, master), or -1 when it names none. */
const difficultyRank = (bout) => DIFFICULTY_ORDER.indexOf(bout?.difficulty);

/**
 * A case's bar (rebuild doc §5.2): its own first-run and replay events, no shared decks on a run, a set piece that is
 * one of its placed story stops, and a verdict bout never easier than the fights.
 */
export function checkCase(report, file, chapter, events, script) {
  const firstRun = events.filter((event) => !event.replayOnly && !event.chainOnly).length;
  const replays = events.filter((event) => event.replayOnly).length;
  if (firstRun < CASE_BAR.firstRun) report.error(file, "events", `a case needs at least ${CASE_BAR.firstRun} events of its own a first run can meet; it has ${firstRun}.`);
  if (replays < CASE_BAR.replayOnly) report.error(file, "events", `a case needs at least ${CASE_BAR.replayOnly} replay-only events of its own; it has ${replays}.`);
  const mix = chapter.events?.mix ?? {};
  if ((mix.act ?? 0) > 0 || (mix.global ?? 0) > 0 || !(mix.chapter > 0)) report.error(file, "events.mix", "a case draws only its own events: { \"chapter\": 1, \"act\": 0, \"global\": 0 }.");
  const stops = new Set((chapter.storyStops ?? []).map((stop) => stop.scene));
  if (!chapter.setPiece?.scene) report.error(file, "setPiece", "a case names its set piece: { \"scene\": \"<one of its story stops>\", \"label\": \"...\" }.");
  else if (!stops.has(chapter.setPiece.scene)) report.error(file, "setPiece.scene", `"${chapter.setPiece.scene}" is not one of this case's story stops (${[...stops].join(", ")}).`);
  // The text budget (S1-15): a phone reads a stop in four boxes or fewer, plus its choice.
  for (const stop of stops) if (boxesShown(script?.scenes?.[stop]?.beats ?? []) > CASE_BAR.stopBoxes) report.error(file, `storyStops.${stop}`, `a case's story stop shows at most ${CASE_BAR.stopBoxes} boxes plus its choice; "${stop}" shows ${boxesShown(script.scenes[stop].beats)}.`);
  const bouts = chapter.bouts ?? {};
  const boss = difficultyRank(bouts.boss);
  if (boss < 0) report.error(file, "bouts.boss.difficulty", `a case sets its verdict bout's difficulty: one of ${DIFFICULTY_ORDER.join(", ")}.`);
  const fights = difficultyRank(bouts.fights);
  if (bouts.fights && fights < 0) report.error(file, "bouts.fights.difficulty", `a case sets its fights' difficulty: one of ${DIFFICULTY_ORDER.join(", ")}.`);
  else if (boss >= 0 && fights > boss) report.error(file, "bouts.boss.difficulty", `the verdict bout (${bouts.boss.difficulty}) is easier than the fights (${bouts.fights.difficulty}); the verdict is never the easiest bout.`);
  // The elite is an optional detour (often a Boss Blitz boss on its own terms), so it may be the hardest bout of the case.
  if (bouts.elite && difficultyRank(bouts.elite) < 0 && !Number.isInteger(bouts.elite.difficultySteps)) report.error(file, "bouts.elite", "a case sets its elite's difficulty or difficultySteps.");
}


/**
 * An arc's shape: 4 to 6 chapters (`limits`), or a case of exactly one chapter held to the bar above. `context.chapters`
 * maps a chapter id to its raw entry (chapter, script, board, events).
 */
export function checkArcShape(report, context, file, arc, [low, high]) {
  const count = (arc.chapters ?? []).length;
  if (arc.format !== undefined && arc.format !== "case") report.error(file, "format", `"${arc.format}" is not an arc format; the one format is "case" (one hand-made board).`);
  if (arc.format !== "case") {
    if (count < low || count > high) report.error(file, "chapters", `an arc has ${low} to ${high} chapters; this one lists ${count}.`);
    return;
  }
  if (count !== 1) report.error(file, "chapters", `a case is one chapter; this one lists ${count}.`);
  for (const id of arc.chapters ?? []) {
    const entry = context.chapters.get(id);
    if (entry?.chapter && entry.chapter.status !== "planned") checkCase(report, `chapters/${id}/chapter.json`, entry.chapter, entry.events ?? [], entry.script);
  }
}
