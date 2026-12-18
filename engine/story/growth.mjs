// Growth inside a chapter (framework §5): XP, levels on the package's thresholds, and the level-up offer: pick 1 of 3
// perks, at least two of them bout-relevant (a perk marked `board: true` changes only the board). Perks are lists of
// effects in the one effect schema; the engine reads their tags, rarity, `board` mark and `unlock`, never their IDs.
//
// Variety: a perk is offered at most once a chapter, so every level-up shows new faces. A perk with an `unlock` is a
// stronger version that opens once its condition holds: `{ perks: [id] }` upgrades one perk you took, `{ perks: [a, b] }`
// is a synergy of two, `{ tag, picks }` is a tag's Mastery capstone. An unlocked perk is offered as a guaranteed extra
// option on the next level-up. Once two picks share a tag, offers lean 2:1 toward that tag.
import { nextRng, pickWeighted, sampleWeighted } from "./streams.mjs";
import { enqueue } from "./run-state.mjs";
import { perkInSeason } from "./event-sets.mjs";

export const PERK_RARITIES = /* @__PURE__ */ Object.freeze(["common", "uncommon", "rare"]);
const RARITY_WEIGHT = { common: 6, uncommon: 3, rare: 1 };
/** The level from which a level-up may offer rarer perks than common. */
const COMMONS_UNTIL_LEVEL = 2;
const OFFER_SIZE = 3;
const BOUT_RELEVANT_MIN = 2;
/** What a level-up offers when a small package has no perk left to show: never an empty choice. */
const STEADY_PROGRESS = /* @__PURE__ */ Object.freeze({ label: "Steady Progress", text: "+2 max HP.", effects: Object.freeze([{ kind: "maxHp", amount: 2 }]), board: false, tags: [] });
/** Picks of one tag after which offers lean toward that tag, and how hard. */
const LEAN_AFTER_PICKS = 2;
const LEAN_WEIGHT = 2;

/** Adds XP (with the run's XP bonus on gains) and queues one level-up offer per threshold crossed. */
export function gainXp(env, state, amount, log) {
  const gained = amount > 0 ? amount + state.modifiers.xpBonus : amount;
  state.xp = Math.max(0, state.xp + gained);
  log.push({ kind: "xp", amount: gained, total: state.xp });
  const thresholds = env.pkg.rules.levels;
  while (state.level < thresholds.length && state.xp >= thresholds[state.level]) {
    state.level += 1;
    state.levelUps += 1;
    log.push({ kind: "levelUp", level: state.level });
    enqueue(state, levelUpChoice(env, state));
  }
}

/** How many perks the run has taken with each tag (the tag meter). */
function tagPicks(env, state) {
  const counts = {};
  for (const id of state.perks) for (const tag of env.pkg.perks.get(id)?.tags ?? []) counts[tag] = (counts[tag] ?? 0) + 1;
  return counts;
}

/** What kind of stronger version an unlockable perk is: an upgrade of one perk, a synergy of several, or a Mastery. */
export function unlockKind(perk) {
  if (!perk.unlock) return null;
  if (perk.unlock.tag) return "mastery";
  return (perk.unlock.perks ?? []).length > 1 ? "synergy" : "upgrade";
}

/** Whether an unlockable perk's condition holds: every perk it builds on was taken, or enough picks share its tag. */
function unlocked(perk, state, picks) {
  const { perks = [], tag, picks: needed = 0 } = perk.unlock;
  return perks.every((id) => state.perks.includes(id)) && (!tag || (picks[tag] ?? 0) >= needed);
}

/** Perks a level-up may offer now: never taken or offered before this chapter, unlocked, and commons only at first. */
function perksOpen(env, state) {
  const picks = tagPicks(env, state);
  const early = state.level <= COMMONS_UNTIL_LEVEL;
  return [...env.pkg.perks.values()].filter((perk) => perkInSeason(perk, state.eventSets) && !state.perks.includes(perk.id) && !state.perksOffered.includes(perk.id)
    && (perk.unlock ? unlocked(perk, state, picks) : !early || (perk.rarity ?? "common") === "common"));
}

/** When the fresh pool runs short, perks offered before but not taken may come back (counted as repeats). */
function perksSeenNotTaken(env, state) {
  return [...env.pkg.perks.values()].filter((perk) => !perk.unlock && !state.perks.includes(perk.id) && state.perksOffered.includes(perk.id));
}

function offerWeight(env, state) {
  const picks = tagPicks(env, state);
  const leaning = new Set(Object.entries(picks).filter(([, count]) => count >= LEAN_AFTER_PICKS).map(([tag]) => tag));
  return (perk) => (RARITY_WEIGHT[perk.rarity ?? "common"] ?? 1) * ((perk.tags ?? []).some((tag) => leaning.has(tag)) ? LEAN_WEIGHT : 1);
}

/** Up to `size` perks, at least two bout-relevant when the pool allows. */
function drawRegular(rng, pool, weight, size = OFFER_SIZE) {
  const bout = sampleWeighted(rng, pool.filter((perk) => !perk.board), Math.min(size, BOUT_RELEVANT_MIN), weight);
  const rest = sampleWeighted(rng, pool.filter((perk) => !bout.includes(perk)), size - bout.length, weight);
  return [...bout, ...rest];
}

/**
 * The perks a level-up offers, drawn on the `offers` stream: three regular perks (topped up from perks seen but not
 * taken only when the fresh pool is spent), plus one stronger version that has just unlocked, when there is one.
 */
function drawPerkOffer(env, state) {
  const rng = nextRng(state, "offers");
  const weight = offerWeight(env, state);
  const open = perksOpen(env, state);
  const regular = drawRegular(rng, open.filter((perk) => !perk.unlock), weight);
  if (regular.length < OFFER_SIZE) regular.push(...drawRegular(rng, perksSeenNotTaken(env, state), weight, OFFER_SIZE - regular.length));
  const unlockedNow = open.filter((perk) => perk.unlock);
  const extra = unlockedNow.length ? [pickWeighted(rng, unlockedNow, weight)] : [];
  return [...regular, ...extra].map((perk) => perk.id);
}

/** The level-up decision: the offered perks, and a reroll of the offer while the chapter has one left. */
export function levelUpChoice(env, state) {
  const perkIds = drawPerkOffer(env, state);
  state.perksOffered.push(...perkIds);
  const options = perkIds.map((id) => {
    const perk = env.pkg.perks.get(id);
    return { label: perk.name, text: perk.text, perk: id, effects: perk.effects, board: Boolean(perk.board), tags: perk.tags ?? [], rarity: perk.rarity ?? "common", unlocked: unlockKind(perk) };
  });
  if (!options.length) options.push({ ...STEADY_PROGRESS });
  else if (state.tokens.offerRerolls > 0) options.push({ label: "Reroll the offer", internal: "rerollOffer" });
  return { kind: "choice", source: "levelUp", title: `Level ${state.level}`, text: "Pick one perk.", options, tagMeter: tagPicks(env, state) };
}

/** Records a perk picked (its effects are applied by the caller, with the one effect applier). */
export function takePerk(state, perkId) { state.perks.push(perkId); }
