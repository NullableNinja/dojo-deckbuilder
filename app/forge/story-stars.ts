// Story Mode's Gold Stars into the Workshop (docs/design/gold-stars-fighter-track.md, "Gold Star supply"): when a Story
// result pays grants, each Gold Star reward is filed in the Workshop record as a grant earmarked for the fighter it is
// for (the case's fighter), so only that fighter's Personnel Track can spend it: you master the fighters you play.
// Kept apart from app/forge/workshop.ts so Story's pages never load the card databases the Workshop reads; the Workshop
// cleans the record (cleanWorkshop) every time it reads it, so this file only appends. Writes go through the save
// adapter, so the Workshop's cached copy hears them.
import { saveKey } from "../platform/save-manifest.ts";
import { saveStorage } from "../platform/save-store.ts";
import { GOLD_STAR_REWARD as GOLD_STAR } from "../career/career.ts";

const WORKSHOP_KEY = saveKey("paper-fu-forge-workshop-v1");
/** The cap on one grant, as app/forge/workshop.ts MAX_GRANT keeps it. */
const MAX_GRANT = 20;

type Reward = { kind: string; id?: string; amount?: number; for?: string };
type StoryGrant = { key: string; rewards: Reward[] };
type Storage = { getItem(key: string): string | null; setItem(key: string, value: string): void };

/**
 * The Workshop grants a Story result pays: one per grant key that carries Gold Stars, earmarked for the fighter its
 * rewards are `for` (a reward for no one in particular counts for any track or card).
 */
export function storyStarGrants(grants: StoryGrant[], at: string) {
  return grants.flatMap((grant) => {
    const stars = grant.rewards.filter((reward) => reward.kind === "forgeMaterial" && (reward.id ?? GOLD_STAR) === GOLD_STAR);
    const fighters = new Set(stars.map((reward) => reward.for ?? null));
    const fighter = fighters.size === 1 ? [...fighters][0] : null;
    const count = Math.min(MAX_GRANT, stars.reduce((sum, reward) => sum + (reward.amount ?? 0), 0));
    return count > 0 ? [{ source: `story:${grant.key}`, count, at, ...(fighter ? { fighter } : {}) }] : [];
  });
}

/** File a Story result's Gold Stars in the Workshop record, each grant key once. Returns how many Gold Stars it filed. */
export function fileStoryStars(grants: StoryGrant[], at: string, store: Storage = saveStorage): number {
  const incoming = storyStarGrants(grants, at);
  if (!incoming.length) return 0;
  try {
    const record = JSON.parse(store.getItem(WORKSHOP_KEY) ?? "null") ?? {};
    const known = new Set((Array.isArray(record.grants) ? record.grants : []).map((grant: { source?: string }) => grant?.source));
    const fresh = incoming.filter((grant) => !known.has(grant.source));
    if (!fresh.length) return 0;
    store.setItem(WORKSHOP_KEY, JSON.stringify({ ...record, grants: [...(Array.isArray(record.grants) ? record.grants : []), ...fresh] }));
    return fresh.reduce((sum, grant) => sum + grant.count, 0);
  } catch (error) {
    // Storage blocked or the record unreadable: nothing filed now; the Story receipt still shows the stars.
    console.warn("story-stars: could not file Gold Stars", error);
    return 0;
  }
}
