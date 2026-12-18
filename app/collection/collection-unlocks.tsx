// The Collection's Unlocks tab (app/collection/collection-page.tsx picks the tab): the Forge Five tile, then the
// fighters and Bosses the level track clears for duty, each at its level. Presentation only.
import { useMemo } from "react";
import { BOSS_PROFILE_CARDS, FIGHTER_CARDS } from "../cards/card-index";
import { artistUrl, fighterIllustrationUrl } from "../cards/card-art";
import { economy } from "../career/career";
import { CollectionForgeTile } from "../forge/forge-showcase";
import { nextUnlock as firstToClear, unlocksStillWritten } from "./next-unlock";

/** Unlocks shown before "Show all": the next two rows. */
const UNLOCK_PREVIEW = 12;

type CatalogCard = { catalogId: string; name: string; image?: string | null };
/** The roster cards an unlock names: the fighters and the Second Printing's Boss Profiles (pictured by name). */
const CARDS = new Map<string, CatalogCard>([...FIGHTER_CARDS, ...BOSS_PROFILE_CARDS].map((card) => [card.catalogId, card]));
const starting = (economy.packs.unlockables as unknown as { characters: { starting: { catalogId: string }[] }; bosses: { starting: { catalogId: string }[] } });

/** `comingSoon`: a fighter whose card is still being written (its ID is reserved on the track). */
export type Unlock = { catalogId: string; name: string; level: number | null; kind: "fighter" | "boss"; owned: boolean; comingSoon?: boolean };

export function useUnlocks(roster: { characters: Set<string>; bosses: Set<string> } | null): Unlock[] {
  return useMemo(() => {
    const list: Unlock[] = [];
    for (const level of economy.levels) for (const reward of level.rewards) {
      if ((reward.kind === "unlock-character" || reward.kind === "unlock-boss") && reward.catalogId) {
        const kind = reward.kind === "unlock-boss" ? "boss" : "fighter";
        list.push({ catalogId: reward.catalogId, name: reward.name ?? CARDS.get(reward.catalogId)?.name ?? reward.catalogId, level: level.level, kind, owned: Boolean(roster && (kind === "boss" ? roster.bosses : roster.characters).has(reward.catalogId)), comingSoon: Boolean(reward.comingSoon && !CARDS.has(reward.catalogId)) });
      }
    }
    return list;
  }, [roster]);
}

type UnlocksProps = { unlocks: Unlock[]; showAllUnlocks: boolean; onShowAll: (update: (value: boolean) => boolean) => void };

/** The roster still to unlock: the next rows first, every one after "Show all". */
export function CollectionUnlocks({ unlocks, showAllUnlocks, onShowAll: setShowAllUnlocks }: UnlocksProps) {
  const startingFighters = starting.characters.starting.length;
  const startingBosses = starting.bosses.starting.length;
  const fightersTotal = unlocks.filter((entry) => entry.kind === "fighter").length + startingFighters;
  const fightersOwned = unlocks.filter((entry) => entry.kind === "fighter" && entry.owned).length + startingFighters;
  const bossesTotal = unlocks.filter((entry) => entry.kind === "boss").length + startingBosses;
  const bossesOwned = unlocks.filter((entry) => entry.kind === "boss" && entry.owned).length + startingBosses;
  const nextUnlock = firstToClear(unlocks);
  const beingWritten = unlocksStillWritten(unlocks);
  return <>
    {/* Forged cards: the Forge Five slots open on the level track. */}
    <CollectionForgeTile />
    <section className="collection-block" aria-labelledby="roster-title">
      <header><span className="eyebrow">{fightersOwned} of {fightersTotal} fighters · {bossesOwned} of {bossesTotal} Bosses</span><h2 id="roster-title">Fighters and Bosses to unlock</h2><p>{nextUnlock ? <>Next up: <b>{nextUnlock.name}</b> at Level {nextUnlock.level}.</> : beingWritten ? `Everyone on the track is cleared for duty; ${beingWritten} more ${beingWritten === 1 ? "is" : "are"} being written.` : "Everyone has been cleared for duty."} Computer opponents may field anyone.</p></header>
      <ul className="unlock-grid" data-pager-ignore="">
        {(showAllUnlocks ? unlocks : unlocks.slice(0, UNLOCK_PREVIEW)).map((entry) => {
          const card = CARDS.get(entry.catalogId);
          const art = card ? (fighterIllustrationUrl(card) ?? artistUrl(card)) : undefined;
          return <li key={entry.catalogId} className={`unlock-tile${entry.owned ? " is-owned" : ""} unlock-tile--${entry.kind}`}>
            <span className={`unlock-art${entry.comingSoon ? " is-silhouette" : ""}`} aria-hidden="true">{art ? <img src={art} alt="" loading="lazy" decoding="async" /> : <em>{entry.comingSoon ? "?" : entry.name.slice(0, 1)}</em>}{!entry.owned && <i>{entry.comingSoon ? "Coming soon" : "Locked"}</i>}</span>
            <b>{entry.name}</b>
            <small>{entry.owned ? (entry.kind === "boss" ? "Boss · cleared" : "Cleared for duty") : `${entry.kind === "boss" ? "Boss · " : ""}Level ${entry.level}${entry.comingSoon ? " · being written" : ""}`}</small>
          </li>;
        })}
      </ul>
      {unlocks.length > UNLOCK_PREVIEW && <button type="button" className="text-link collection-more" aria-expanded={showAllUnlocks} onClick={() => setShowAllUnlocks((value) => !value)}>{showAllUnlocks ? "Show fewer" : `Show all ${unlocks.length}`}</button>}
    </section>
  </>;
}
