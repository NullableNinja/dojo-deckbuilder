// The Collection's Dojo Record tab (app/collection/collection-page.tsx picks the tab): your level, Booster Tickets and
// stubs, how Merit is earned (folded until asked for), and the level track with every level's rewards. Presentation
// only: every number comes from the career store and the data.
import { useEffect, useRef } from "react";
import { CareerRing, holdingsText, type useCareerSummary } from "../career/career-ui";
import { announcedRewards, plural, rewardLabel, SURPRISE_LABEL, titleCase } from "../career/career-labels";
import { careerStore, economy, GOLD_STAR_REWARD, type Reward } from "../career/career";
import type { useCareer } from "../career/use-career";
import { navigate } from "../shell/routing";
import { LevelMeter } from "../career/level-meter";
import { formatAmount } from "../ui/amount";

type Summary = NonNullable<ReturnType<typeof useCareerSummary>>;
type CareerState = NonNullable<ReturnType<typeof useCareer>["state"]>;

/** Levels shown before "Show all" (outside UX review, point 12): yours and the next two. */
const LEVEL_PREVIEW = 3;
const QUARTER_MARKS = ["25", "50", "75"] as const;

/** Your level and the next two (the last three once you are near the top). */
function previewLevels(level: number) {
  const at = Math.max(0, economy.levels.findIndex((entry) => entry.level === level));
  const start = Math.max(0, Math.min(at, economy.levels.length - LEVEL_PREVIEW));
  return economy.levels.slice(start, start + LEVEL_PREVIEW);
}

/** Reward chips for one level, by importance: tickets, fighters, Bosses, series, the rest. On a level still ahead the
 *  modes fold into one unnamed "Something new opens": a new mode is a surprise (app/mode-reveal.tsx), never a teaser. */
function rewardChips(listed: Reward[], ahead: boolean) {
  const all = announcedRewards(listed);
  const rewards = ahead ? foldModes(all) : all;
  const order = (reward: Reward) => ["unlock-mode", "unlock-character", "unlock-edition", "forge-slot", GOLD_STAR_REWARD, "booster-ticket", "foil-sheet", "unlock-boss", "unlock-booster", "title", "cosmetic"].indexOf(reward.kind);
  return [...rewards].sort((a, b) => order(a) - order(b)).map((reward, index) => ({ reward, key: `${reward.kind}-${index}`, label: reward.kind === "unlock-mode" && !reward.mode ? SURPRISE_LABEL : rewardLabel(reward) }));
}

/** The level's modes as one unnamed unlock-mode reward (no mode id), the rest as they are. */
function foldModes(rewards: Reward[]): Reward[] {
  const rest = rewards.filter((reward) => reward.kind !== "unlock-mode");
  return rest.length === rewards.length ? rest : [{ kind: "unlock-mode" }, ...rest];
}

const KIND_ICON: Record<string, string> = { "unlock-mode": "⚑", "foil-sheet": "✧", "unlock-edition": "❡", "booster-ticket": "▤", "unlock-character": "☗", "unlock-boss": "♛", "unlock-booster": "✦", "forge-slot": "⚒", [GOLD_STAR_REWARD]: "✪", title: "★", cosmetic: "◇" };

type RecordProps = { summary: Summary; state: CareerState; earnOpen: boolean; onEarnToggle: (open: boolean) => void; onPackCounter: () => void };

/** Your level and wallet, then how Merit is earned (the page head's link unfolds it). */
export function CollectionRecord({ summary, state, earnOpen, onEarnToggle: setEarnOpen, onPackCounter }: RecordProps) {
  const win = economy.packs.earnRules.matchResults.win as Record<string, number>;
  const loss = economy.packs.earnRules.matchResults.loss as Record<string, number>;
  const multipliers = economy.packs.earnRules.difficultyMeritMultipliers as Record<string, number>;
  const bonus = (id: string) => (economy.packs.earnRules.bonuses.find((entry) => entry.id === id)?.grants ?? {}) as Record<string, number>;
  return <>
    <header className="collection-hero">
      <CareerRing fraction={summary.fraction} size={132} stroke={9} className="collection-ring"><b>{summary.level}</b><small>Level</small></CareerRing>
      <div className="collection-hero-copy">
        <span className="eyebrow">Dojo record · {summary.diploma}</span>
        <h2>Clearance Level {summary.level}</h2>
        <LevelMeter state={state} underHeading />
      </div>
      <div className="collection-wallet" role="group" aria-label="Booster Tickets and Ticket Stubs">
        <div className="collection-ticket"><b>{summary.tickets}</b><span>Booster {summary.tickets === 1 ? "Ticket" : "Tickets"}</span></div>
        <span className="collection-stubs" role="img" aria-label={`${summary.stubs} of ${summary.stubRate} stubs`}>{Array.from({ length: summary.stubRate }, (_, index) => <i key={index} className={index < summary.stubs ? "is-held" : ""} />)}<small>{summary.stubs}/{summary.stubRate} stubs</small></span>
        {summary.tickets > 0
          ? <button type="button" className="button primary" onClick={onPackCounter}>To the Pack Counter</button>
          : <button type="button" className="button ghost" onClick={() => navigate({ page: "playtest" })}>Play a match to earn one</button>}
      </div>
    </header>
    <details className="collection-block collection-earn" id="merit-earned" open={earnOpen} onToggle={(event) => setEarnOpen(event.currentTarget.open)}>
      <summary><span className="eyebrow">How Merit is earned</span><b id="earn-title">Every finished match pays</b></summary>
      <dl>
        <div><dt>Win</dt><dd>+{win.merit} Merit · {plural(win["booster-ticket"] ?? 0, "Booster Ticket")}</dd></div>
        <div><dt>Close the match</dt><dd>+{loss.merit} Merit · {plural(loss["ticket-stub"] ?? 0, "Ticket Stub")}</dd></div>
        <div><dt>Stubs</dt><dd>{plural(summary.stubRate, "stub")} make a Booster Ticket</dd></div>
        <div><dt>Belt promotions</dt><dd>+{bonus("belt-promotion").merit} Merit each, in the match</dd></div>
        <div><dt>First win of the day</dt><dd>+{bonus("first-win-of-day").merit} Merit · {plural(bonus("first-win-of-day")["ticket-stub"], "stub")}</dd></div>
        <div><dt>Three wins in a row</dt><dd>+{plural(bonus("win-streak")["ticket-stub"], "stub")}</dd></div>
        <div><dt>Beat a Master</dt><dd>+{plural(bonus("master-win")["ticket-stub"], "stub")}</dd></div>
        <div><dt>Difficulty</dt><dd>{Object.entries(multipliers).map(([key, value]) => `${titleCase(key)} ×${value}`).join(" · ")}</dd></div>
        <div><dt>Foil Sheets</dt><dd>A quarter of the way to each level, at every level-up and from events · one sheet draws one foil</dd></div>
        <div><dt>Holdings now</dt><dd>{holdingsText(summary)} · {summary.sheets} {summary.sheets === 1 ? "Foil Sheet" : "Foil Sheets"}</dd></div>
      </dl>
      <p className="collection-fineprint">Matches shorter than {economy.packs.earnRules.eligibility.minimumCompletedRounds} rounds and Open Dojo matches pay nothing. Your record lives in this browser; export or import it from Settings.</p>
    </details>
  </>;
}

type TrackProps = { summary: Summary; showAllLevels: boolean; onShowAll: (update: (value: boolean) => boolean) => void };

/** The level track: your level and the next two, or all of them, each with what it pays on the way and at the top. */
export function LevelTrack({ summary, showAllLevels, onShowAll: setShowAllLevels }: TrackProps) {
  const currentRef = useRef<HTMLLIElement>(null);
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.motion === "reduced";
    // Centre the current level on its own sideways track only: scrollIntoView would also scroll the page down to it.
    const node = currentRef.current;
    const track = node?.parentElement;
    if (!node || !track) return;
    const offset = node.getBoundingClientRect().left - track.getBoundingClientRect().left;
    track.scrollTo({ left: track.scrollLeft + offset - (track.clientWidth - node.offsetWidth) / 2, behavior: reduce ? "auto" : "smooth" });
  }, [summary.level, showAllLevels]);
  return <section className="collection-block" aria-labelledby="track-title">
    <header><span className="eyebrow">The level track</span><h2 id="track-title">{economy.levels.length} levels of paperwork</h2><p>Every level pays four times: a Foil Sheet a quarter of the way, something good halfway, a keepsake at three quarters, and then the level-up itself: new modes, fighters, Forge slots and Gold Stars. Merit comes from every match you finish.</p></header>
    <ol className={`level-track${showAllLevels ? "" : " is-preview"}`} id="level-track" data-pager-ignore="">
      {(showAllLevels ? economy.levels : previewLevels(summary.level)).map((entry) => {
        const careerState = careerStore.get().state ?? { claimedQuarters: [] };
        const state = entry.level < summary.level ? "cleared" : entry.level === summary.level ? "current" : "locked";
        return <li key={entry.level} ref={state === "current" ? currentRef : undefined} className={`level-node is-${state}${summary.nextLevel?.level === entry.level ? " is-next" : ""}`} aria-current={state === "current" ? "step" : undefined}>
          <span className="level-node-badge"><small>Lv</small><b>{entry.level}</b>{state === "cleared" && <i aria-hidden="true">✓</i>}</span>
          <span className="level-node-merit">{formatAmount(entry.meritTotal)} Merit</span>
          <ul>{rewardChips(entry.rewards, state === "locked").map((chip) => <li key={chip.key} className={`reward-chip reward-chip--${chip.reward.kind}`}><i aria-hidden="true">{KIND_ICON[chip.reward.kind] ?? "•"}</i>{chip.label}</li>)}</ul>
          {entry.quarters && <ol className="level-node-quarters" aria-label={`On the way to Level ${entry.level + 1}`}>{QUARTER_MARKS.filter((quarter) => entry.quarters?.[quarter]?.length).map((quarter) => {
            const paid = (state === "cleared") || (state === "current" && (careerState.claimedQuarters ?? []).includes(`${entry.level}:${quarter}`));
            return <li key={quarter} className={paid ? "is-paid" : undefined}><b>{quarter}%</b>{entry.quarters![quarter]!.map(rewardLabel).join(", ")}{paid && <span className="sr-only"> (paid)</span>}</li>;
          })}</ol>}
          <span className="sr-only">{state === "cleared" ? "Cleared" : state === "current" ? "Your current level" : "Locked"}</span>
        </li>;
      })}
    </ol>
    <button type="button" className="text-link collection-more" aria-expanded={showAllLevels} aria-controls="level-track" onClick={() => setShowAllLevels((value) => !value)}>{showAllLevels ? "Show your level and the next two" : `Show all ${economy.levels.length} levels`}</button>
    {summary.progress.maxed && <p className="level-track-end">Past level {economy.levels.length}, every {formatAmount(economy.packs.levelTrack.afterFinalLevel?.meritPerReward ?? 2000)} Merit pays another Booster Ticket.</p>}
  </section>;
}
