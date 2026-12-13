// The Quarterly Review's coaching plans (content/quarterly-review.json `coaching`, and each raid phase's own plan in
// content/quarterly-raid.json `phasePlans`) as policy specs. A coaching call is a control entry `auto { style, plan }`
// on your agent's seat (docs/auto-play.md §2); the bout session resolves its plan through `coachingPlanSpec`, so a saved
// review replays from its save alone. Pure data: no React, no storage, no session (app/mat/engine-session.ts imports
// this, so it must not import the session back).
import config from "../../content/quarterly-review.json" with { type: "json" };
import raid from "../../content/quarterly-raid.json" with { type: "json" };
import { watcherSpec } from "../mat/auto-styles.ts";

type GamePlan = { id: string; name: string; call: string; habits: Record<string, unknown> };
export const COACHING = config.coaching;
export const PLANS = COACHING.plans as GamePlan[];
/** The raid phases' own plans (docs/quarterly-review-v2.md): offered only in their phase, resolved like any plan. */
const PHASE_PLANS = raid.bosses.flatMap((boss) => boss.phasePlans) as GamePlan[];
/** A plan by id; an unknown id is the first plan, as an unknown Auto style plays the default. */
export const planById = (id: string) => PLANS.find((plan) => plan.id === id) ?? PHASE_PLANS.find((plan) => plan.id === id) ?? PLANS[0];

/** The policy spec of a coaching plan (engine/bout/policy.mjs): your agent on the plan's habits, never peeking (plan §2.4). */
export const coachingPlanSpec = (id: string) => watcherSpec("quarterly", planById(id).habits);
