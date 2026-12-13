// The Quarterly Review's coaching plans (content/quarterly-review.json `coaching`) as policy specs. A coaching call is
// a control entry `auto { style, plan }` on your agent's seat (docs/auto-play.md §2); the bout session resolves its
// plan through `coachingPlanSpec`, so a saved review replays from its save alone. Pure data: no React, no storage, no
// session (app/mat/engine-session.ts imports this, so it must not import the session back).
import config from "../../content/quarterly-review.json" with { type: "json" };

export type GamePlan = { id: string; name: string; call: string; habits: Record<string, unknown> };
export const COACHING = config.coaching;
export const PLANS = COACHING.plans as GamePlan[];
/** A plan by id; an unknown id is the first plan, as an unknown Auto style plays the default. */
export const planById = (id: string) => PLANS.find((plan) => plan.id === id) ?? PLANS[0];

/** The judgement your agent follows a call with (owner call 1 in docs/cleanup/autoplay.md §6 may move it to your Auto style). */
const AGENT_LEVEL = "master";
/** The policy spec of a coaching plan (engine/bout/policy.mjs): your agent's judgement on the plan's habits. */
export const coachingPlanSpec = (id: string) => ({ level: AGENT_LEVEL, habits: planById(id).habits });
