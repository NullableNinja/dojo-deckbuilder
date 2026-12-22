// The spotlight tour engine, pure (docs/spotlight-tutorial-plan.md, Part 3). A tour is data (content/tours/*.json): a
// list of steps, each with a short note, the controls it lights and a condition that moves it on. This module checks a
// tour file, evaluates its conditions against facts a surface provides (app/learn/tour/mat-tour-facts.ts for the mat), fills
// the {fact.path} placeholders in its copy and works out which step applies now. It knows nothing about the game, the
// page or React; cards are named only by the tour file, never by code.

/** A fact's value: what a fact provider hands in. */
type FactValue = string | number | boolean | null | readonly string[] | { readonly [key: string]: FactValue };
export type Facts = { readonly [key: string]: FactValue };

/** The closed condition vocabulary. `has` asks whether a list fact holds a value. */
export type Condition =
  | { fact: string; is: string | number | boolean | null }
  | { fact: string; atLeast: number }
  | { fact: string; atMost: number }
  | { fact: string; has: string }
  | { all: Condition[] }
  | { any: Condition[] }
  | { not: Condition };

/**
 * A control a step lights, by its `data-tour` hook. `card` narrows it to one catalog card, `kind` to one kind of card
 * (attack, defense, ...), `value` to one choice of a set (data-tour-value: the Low zone, the Market). `look` lights it without letting it be pressed (something to read, not to tap). `when` lights
 * it only while a condition holds, so a step that spans two moments (Proceed, then throw) never lights a control the
 * player cannot use yet. `othersNote`, with `value`: the other choices of that hook are shown as unavailable, each with this
 * short note (Orientation picks one bonus), and their shortcuts do nothing while the step lasts.
 */
export type TourTarget = { tour: string; card?: string; kind?: string; value?: string; look?: boolean; when?: Condition; othersNote?: string };

/** A substep's current instruction, selected by the same facts as the spotlight targets. */
type TourCue = { when: Condition; title: string; text: string; brief: string };

export type TourStep = {
  id: string;
  title: string;
  text: string;
  /**
   * The step's action in one short line, shown when the note has to fold to a strip (a card standing up on a phone
   * leaves no room for the full note), so the player never has to open "More" to learn what to press.
   */
  brief?: string;
  /** Detail behind the coach strip's More, so the step's own words stay short (the Orientation copy cap, ~20 words). */
  more?: string;
  cues?: TourCue[];
  /** No targets: a centred note. Several: any of them. */
  targets: TourTarget[];
  /** "next": an explain step (a Next button). A condition: a do step, which moves on when the condition holds. */
  advance: "next" | { when: Condition };
  /** The step waits (the overlay steps aside, a small chip shows `waitText`) until this holds. */
  waitFor?: Condition;
  waitText?: string;
  /** The step is passed over while this does not hold (branches, and catching up after the player moved on). */
  showIf?: Condition;
  /** An optional branch: not counted in "Step n of m" until the player reaches it. */
  optional?: boolean;
  /**
   * Alternative endings share a branch name: "Step n of m" gives the branch one slot, whichever of its steps the player
   * sees, and however many. A step with a branch is optional.
   */
  branch?: string;
  /** The Next button's words on an explain step ("Finish" on the last one); "Next" when absent. */
  nextLabel?: string;
};

/**
 * Who guides the tour: a name, the fighter whose portrait the note shows (`art`, else the name), and, optionally, the
 * guide's own words for some steps (`say`, by step id) and for the outro. A tour with several guides rotates between
 * them, one per run, in the file's order (guideFor), so the rotation is data and no code ever names a guide.
 */
export type TourGuide = { name: string; art?: string; say?: Record<string, string>; outro?: string };

export type Tour = {
  id: string;
  version: number;
  surface: string;
  title: string;
  summary: string;
  /** One guide, or several taking turns run by run (guideFor). */
  guides: TourGuide[];
  /** What the note says when the tour runs out of steps before the surface is done ("You've got it from here"). */
  outro: string;
  steps: TourStep[];
  /** Surface-specific data the tour carries (the first match's table); the engine never reads it. */
  extra: Record<string, unknown>;
};

// ---------- Checking a tour file ----------

const STEP_KEYS = new Set(["id", "title", "text", "brief", "more", "cues", "target", "advance", "waitFor", "waitText", "showIf", "optional", "branch", "nextLabel"]);
const CUE_KEYS = new Set(["when", "title", "text", "brief"]);
/**
 * `match`: the surface's own data (the first match's table), carried in `extra` and never read here.
 */
const TOUR_KEYS = new Set(["$comment", "id", "version", "surface", "title", "summary", "guide", "outro", "steps", "match"]);
const TARGET_KEYS = new Set(["tour", "card", "kind", "value", "look", "when", "othersNote"]);
const GUIDE_KEYS = new Set(["name", "art", "say", "outro"]);
const ID = /^[a-z][a-z0-9-]*$/;

type Json = unknown;
const isObject = (value: Json): value is Record<string, Json> => typeof value === "object" && value !== null && !Array.isArray(value);
const isText = (value: Json): value is string => typeof value === "string" && value.trim().length > 0;

function conditionErrors(value: Json, path: string): string[] {
  if (!isObject(value)) return [`${path}: a condition is an object`];
  const keys = Object.keys(value);
  if ("all" in value || "any" in value) {
    const list = value.all ?? value.any;
    if (keys.length !== 1 || !Array.isArray(list) || !list.length) return [`${path}: "all" or "any" holds a non-empty list and nothing else`];
    return list.flatMap((entry, index) => conditionErrors(entry, `${path}.${keys[0]}[${index}]`));
  }
  if ("not" in value) return keys.length === 1 ? conditionErrors(value.not, `${path}.not`) : [`${path}: "not" stands alone`];
  if (!isText(value.fact)) return [`${path}: a condition names a "fact"`];
  const tests = keys.filter((key) => key !== "fact");
  if (tests.length !== 1) return [`${path}: one test per fact (is, atLeast, atMost or has)`];
  const [testKey] = tests;
  const operand = value[testKey];
  if (testKey === "is") return ["string", "number", "boolean"].includes(typeof operand) || operand === null ? [] : [`${path}.is: a string, number, true/false or null`];
  if (testKey === "atLeast" || testKey === "atMost") return typeof operand === "number" ? [] : [`${path}.${testKey}: a number`];
  if (testKey === "has") return isText(operand) ? [] : [`${path}.has: a string`];
  return [`${path}: unknown test "${testKey}"`];
}

function targetErrors(value: Json, path: string): string[] {
  if (!isObject(value)) return [`${path}: a target is an object`];
  const errors = Object.keys(value).filter((key) => !TARGET_KEYS.has(key)).map((key) => `${path}: unknown field "${key}"`);
  if (!isText(value.tour) || !ID.test(value.tour)) errors.push(`${path}.tour: a data-tour id (lower-case words and dashes)`);
  if (value.card !== undefined && !isText(value.card)) errors.push(`${path}.card: a catalog id`);
  if (value.kind !== undefined && !isText(value.kind)) errors.push(`${path}.kind: a card kind`);
  if (value.value !== undefined && !isText(value.value)) errors.push(`${path}.value: one choice (data-tour-value)`);
  if (value.othersNote !== undefined && (!isText(value.othersNote) || value.value === undefined)) errors.push(`${path}.othersNote: a short note, on a target that names one value`);
  if (value.look !== undefined && typeof value.look !== "boolean") errors.push(`${path}.look: true or false`);
  if (value.when !== undefined) errors.push(...conditionErrors(value.when, `${path}.when`));
  return errors;
}

function cueErrors(value: Json, path: string): string[] {
  if (!isObject(value)) return [`${path}: a cue is an object`];
  const errors = Object.keys(value).filter((key) => !CUE_KEYS.has(key)).map((key) => `${path}: unknown field "${key}"`);
  for (const key of ["title", "text", "brief"]) if (!isText(value[key])) errors.push(`${path}.${key}: required`);
  return [...errors, ...conditionErrors(value.when, `${path}.when`)];
}

function stepErrors(value: Json, path: string): string[] {
  if (!isObject(value)) return [`${path}: a step is an object`];
  const errors = Object.keys(value).filter((key) => !STEP_KEYS.has(key)).map((key) => `${path}: unknown field "${key}"`);
  if (!isText(value.id) || !ID.test(value.id)) errors.push(`${path}.id: lower-case words and dashes`);
  if (!isText(value.title)) errors.push(`${path}.title: required`);
  if (!isText(value.text)) errors.push(`${path}.text: required`);
  if (value.brief !== undefined && !isText(value.brief)) errors.push(`${path}.brief: a short line`);
  if (value.more !== undefined && !isText(value.more)) errors.push(`${path}.more: the detail behind More`);
  if (value.cues !== undefined) {
    if (!Array.isArray(value.cues) || !value.cues.length) errors.push(`${path}.cues: a non-empty list of cues`);
    else errors.push(...value.cues.flatMap((cue, index) => cueErrors(cue, `${path}.cues[${index}]`)));
  }
  if (value.target !== undefined) {
    const targets = Array.isArray(value.target) ? value.target : [value.target];
    errors.push(...targets.flatMap((target, index) => targetErrors(target, `${path}.target[${index}]`)));
  }
  if (value.advance !== "next") {
    if (!isObject(value.advance) || Object.keys(value.advance).join() !== "when") errors.push(`${path}.advance: "next" or { "when": condition }`);
    else errors.push(...conditionErrors(value.advance.when, `${path}.advance.when`));
  }
  if (value.waitFor !== undefined) errors.push(...conditionErrors(value.waitFor, `${path}.waitFor`));
  if (value.waitFor !== undefined && !isText(value.waitText)) errors.push(`${path}.waitText: a step that waits says what it waits for`);
  if (value.showIf !== undefined) errors.push(...conditionErrors(value.showIf, `${path}.showIf`));
  if (value.optional !== undefined && typeof value.optional !== "boolean") errors.push(`${path}.optional: true or false`);
  if (value.branch !== undefined && (!isText(value.branch) || !ID.test(value.branch))) errors.push(`${path}.branch: lower-case words and dashes`);
  if (value.nextLabel !== undefined && (!isText(value.nextLabel) || value.advance !== "next")) errors.push(`${path}.nextLabel: a short label, on an explain step only`);
  return errors;
}

function guideErrors(value: Json, path: string, stepIds: ReadonlySet<unknown>): string[] {
  if (!isObject(value)) return [`${path}: a guide is an object with a name`];
  const errors = Object.keys(value).filter((key) => !GUIDE_KEYS.has(key)).map((key) => `${path}: unknown field "${key}"`);
  if (!isText(value.name)) errors.push(`${path}.name: required`);
  if (value.art !== undefined && !isText(value.art)) errors.push(`${path}.art: a fighter's name`);
  if (value.outro !== undefined && !isText(value.outro)) errors.push(`${path}.outro: a short line`);
  if (value.say !== undefined) {
    if (!isObject(value.say)) errors.push(`${path}.say: step ids and the guide's words for them`);
    else for (const [id, text] of Object.entries(value.say)) {
      if (!stepIds.has(id)) errors.push(`${path}.say: "${id}" is not a step of this tour`);
      if (!isText(text)) errors.push(`${path}.say.${id}: the guide's words`);
    }
  }
  return errors;
}

/** Everything wrong with a tour file, as readable lines; empty when it is a valid tour. */
export function tourErrors(value: Json): string[] {
  if (!isObject(value)) return ["a tour is an object"];
  const extra = Object.keys(value).filter((key) => !TOUR_KEYS.has(key));
  const errors = extra.map((key) => `unknown field "${key}"`);
  if (!isText(value.id) || !ID.test(value.id)) errors.push("id: lower-case words and dashes");
  if (!Number.isInteger(value.version) || (value.version as number) < 1) errors.push("version: a whole number from 1");
  for (const key of ["surface", "title", "summary", "outro"]) if (!isText(value[key])) errors.push(`${key}: required`);
  if (!Array.isArray(value.steps) || !value.steps.length) return [...errors, ...guideErrors(value.guide, "guide", new Set()), "steps: a non-empty list"];
  errors.push(...value.steps.flatMap((step, index) => stepErrors(step, `steps[${index}]`)));
  const ids = value.steps.map((step) => (isObject(step) ? step.id : null));
  if (Array.isArray(value.guide)) {
    if (!value.guide.length) errors.push("guide: one guide, or a non-empty list of guides who take turns");
    errors.push(...value.guide.flatMap((guide, index) => guideErrors(guide, `guide[${index}]`, new Set(ids))));
  } else errors.push(...guideErrors(value.guide, "guide", new Set(ids)));
  ids.forEach((id, index) => { if (ids.indexOf(id) !== index) errors.push(`steps[${index}].id: "${String(id)}" is used twice`); });
  return errors;
}

/** A checked tour, ready to run. Throws with every problem listed when the file is not a valid tour. */
export function parseTour(value: Json): Tour {
  const errors = tourErrors(value);
  if (errors.length) throw new Error(`Invalid tour${isObject(value) && isText(value.id) ? ` "${value.id}"` : ""}:\n  ${errors.join("\n  ")}`);
  const file = value as Record<string, Json> & { steps: Record<string, Json>[] };
  const { $comment: _comment, id, version, surface, title, summary, guide, outro, steps, ...extra } = file;
  return {
    id: id as string, version: version as number, surface: surface as string, title: title as string, summary: summary as string,
    guides: (Array.isArray(guide) ? guide : [guide]) as TourGuide[], outro: outro as string, extra,
    steps: steps.map((step) => ({
      ...(step as unknown as TourStep),
      targets: step.target === undefined ? [] : (Array.isArray(step.target) ? step.target : [step.target]) as TourTarget[],
    })),
  };
}

/**
 * The guide for a tour's nth run (1 for the first): with several guides they take turns in the file's order, so the
 * same run always has the same guide (a reload keeps it) and each new run brings the next one.
 */
export function guideFor(tour: Tour, run: number): TourGuide {
  const turn = Math.max(1, Math.floor(Number.isFinite(run) ? run : 1)) - 1;
  return tour.guides[turn % tour.guides.length];
}

// ---------- Facts, conditions and copy ----------

/** A fact by its dotted path ("hp.them"), or undefined when the provider has no such fact. */
export function factAt(facts: Facts, path: string): FactValue | undefined {
  return path.split(".").reduce<FactValue | undefined>((value, key) => (value && typeof value === "object" && !Array.isArray(value) ? (value as Facts)[key] : undefined), facts);
}

/** Whether a condition holds for these facts. A missing fact never satisfies a test. */
export function holds(condition: Condition, facts: Facts): boolean {
  if ("all" in condition) return condition.all.every((entry) => holds(entry, facts));
  if ("any" in condition) return condition.any.some((entry) => holds(entry, facts));
  if ("not" in condition) return !holds(condition.not, facts);
  const value = factAt(facts, condition.fact);
  if (value === undefined) return false;
  if ("is" in condition) return value === condition.is;
  if ("atLeast" in condition) return typeof value === "number" && value >= condition.atLeast;
  if ("atMost" in condition) return typeof value === "number" && value <= condition.atMost;
  return Array.isArray(value) && value.includes(condition.has);
}

/** The copy with each {fact.path} replaced by the live fact, so the numbers are the match's own. */
export function fillText(text: string, facts: Facts): string {
  return text.replace(/\{([\w.]+)\}/g, (whole, path: string) => {
    const value = factAt(facts, path);
    return value === undefined || value === null || typeof value === "object" ? whole : String(value);
  });
}

/** Every {fact.path} a tour's copy uses, so a test can check the provider gives each one. */
export const placeholders = (tour: Tour) => {
  const copy = [...tour.steps.flatMap((step) => [step.text, step.waitText ?? "", step.brief ?? "", step.more ?? "", ...(step.cues ?? []).flatMap(({ title, text, brief }) => [title, text, brief])]), ...tour.guides.flatMap((guide) => Object.values(guide.say ?? {}))];
  return [...new Set(copy.flatMap((text) => [...text.matchAll(/\{([\w.]+)\}/g)].map((match) => match[1])))];
};

// ---------- Which step applies ----------

export const isDoStep = (step: TourStep) => step.advance !== "next";
const shown = (step: TourStep, facts: Facts) => !step.showIf || holds(step.showIf, facts);
const done = (step: TourStep, facts: Facts) => step.advance !== "next" && holds(step.advance.when, facts);

type TourPosition = { index: number; step: TourStep; waiting: boolean };

/**
 * The step that applies now, from `from` on: the first step whose `showIf` holds and whose action has not already
 * happened. That is how a do step moves on, how a branch is passed over and how a resumed tour catches up with a
 * player who carried on alone. Null when no step is left.
 */
export function tourPosition(tour: Tour, facts: Facts, from = 0): TourPosition | null {
  for (let index = Math.max(0, from); index < tour.steps.length; index += 1) {
    const step = tour.steps[index];
    if (!shown(step, facts) || done(step, facts)) continue;
    return { index, step, waiting: Boolean(step.waitFor && !holds(step.waitFor, facts)) };
  }
  return null;
}

/**
 * Folding (the mat's coach strip): an explain step followed in the file by a do step reads as that do step's lead-in, so
 * the player learns it while doing the next thing instead of pressing Next. Returns the do step's index, or null.
 */
export function foldTarget(tour: Tour, index: number): number | null {
  const step = tour.steps[index], following = tour.steps[index + 1];
  return step && following && !isDoStep(step) && isDoStep(following) ? index + 1 : null;
}

/** Where "Next" leads from an explain step. */
export const afterNext = (tour: Tour, facts: Facts, index: number) => tourPosition(tour, facts, index + 1);

/** The index of a saved step id (where a tour resumes), or 0 for an id the tour no longer has. */
export const stepIndex = (tour: Tour, id: string | null | undefined) => Math.max(0, tour.steps.findIndex((step) => step.id === id));

/**
 * "Step 3 of 13": the step's place in the tour, out of the steps every player sees, plus one slot per branch of
 * alternative endings (the player sees one ending, and a second one that follows it keeps the same slot, so the count
 * never jumps), plus the other optional steps this player reached. `reached` lists the ids reached so far (this one
 * included). Every step every player sees counts before this one, reached or not, so a reloaded tour (which has reached
 * nothing yet) or one that caught up with the player still reads "Step 9 of 13", never "Step 1". With `fold`, lead-ins
 * (foldTarget) take no slot of their own.
 */
export function tourProgress(tour: Tour, reached: readonly string[], index: number, { fold = false } = {}) {
  const seen = new Set(reached);
  const folded = new Set(fold ? tour.steps.filter((_, at) => foldTarget(tour, at) !== null) : []);
  const place = folded.has(tour.steps[index]) ? foldTarget(tour, index)! : index; // a lead-in reads as the step it leads into
  const counted = (step: TourStep) => (step.branch || folded.has(step) ? false : !step.optional || seen.has(step.id));
  const slots = (steps: readonly TourStep[]) => steps.filter(counted).length + new Set(steps.flatMap((step) => (step.branch ? [step.branch] : []))).size;
  const current = tour.steps[place];
  const before = tour.steps.slice(0, place).filter((step) => !current?.branch || step.branch !== current.branch);
  const number = slots(before) + 1;
  return { number, total: Math.max(number, slots(tour.steps)) };
}

/** The targets a step lights now: those without a `when`, and those whose `when` holds. */
export const litTargets = (step: TourStep, facts: Facts) => step.targets.filter((target) => !target.when || holds(target.when, facts));

/** Every data-tour hook a tour lights, so a test can check the surface renders each one. */
export const tourHooks = (tour: Tour) => [...new Set(tour.steps.flatMap((step) => step.targets.map((target) => target.tour)))];
/** Every catalog card a tour names. */
export const tourCards = (tour: Tour) => [...new Set(tour.steps.flatMap((step) => step.targets.flatMap((target) => (target.card ? [target.card] : []))))];
