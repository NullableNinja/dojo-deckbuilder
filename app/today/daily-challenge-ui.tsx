// The Daily Bout challenge on the page (docs/design/daily-bout-v2.md): the day's card face, the challenge's brief and
// goals, what a win gives, and how a finished bout did. Presentation only: the goals are read from content/daily-bout.json
// and checked by the engine (engine/daily/challenge.mjs); the reward is filed by app/today/daily-reward.ts.
import { useEffect, useState } from "react";
import { CardFace, type FaceCard } from "../cards/card-face";
import { useCareer } from "../career/use-career";
import { economy } from "../career/career";
import { softFailure } from "../platform/soft-failure.ts";
import { challengeBrief, collectionKey, dailyReceiptId, placementWords, type ChallengeCard, type ChallengeGoal, type DailyChallenge } from "./daily-challenge.ts";
import { placementOf } from "../../engine/daily/challenge.mjs";
import "./daily-challenge.css";
import { rewardFor, type ChallengePart, type DailyChallengeFiling, type DailyReward } from "./daily-reward.ts";

type SecondPrintingCard = FaceCard & { designType: string };

// The Second Printing's cards are a large file: loaded once, on the first challenge card shown.
let printing: Promise<Map<string, SecondPrintingCard>> | null = null;
const loadPrinting = () => {
  printing ??= import("../../content/editions/second-printing/cards.json")
    .then((module) => new Map((module.default as unknown as { cards: SecondPrintingCard[] }).cards.map((card) => [card.catalogId, card])))
    .catch((error: unknown) => { printing = null; throw error; });
  return printing;
};

function useSecondPrintingCard(catalogId: string) {
  const [card, setCard] = useState<SecondPrintingCard | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    setFailed(false);
    loadPrinting().then((cards) => { if (live) setCard(cards.get(catalogId) ?? null); }).catch((error) => { softFailure("daily-challenge-card", error); if (live) setFailed(true); });
    return () => { live = false; };
  }, [catalogId]);
  return { card: card?.catalogId === catalogId ? card : null, failed };
}

/** The day's card, printed as this player holds it; a paper skeleton until the printing has loaded. */
export function ChallengeCardFace({ catalogId }: { catalogId: string }) {
  const { card, failed } = useSecondPrintingCard(catalogId);
  return card
    ? <div className="cotd-print cotd-print--face" data-card-motion="fold-in"><CardFace card={card} stampKey={collectionKey(catalogId)} tile /></div>
    : <div className={`cotd-print cotd-print--pending${failed ? " is-failed" : ""}`} aria-hidden="true"><i /><i /><i /><i /></div>;
}

/** "Use X" for a held card, "Fire X" for a Combo, "X acts for you" for a Location (the scene). */
function useWords(card: ChallengeCard, times: string) {
  const placement = placementOf(card);
  return placement === "scene" ? `${card.name} acts for you${times}` : `${placement === "combo" ? "Fire" : "Use"} ${card.name}${times}`;
}

/** One goal, in words. `card`: the day's card (its placement picks the verb: a Location acts, a Combo fires). */
export function goalWords(part: Pick<ChallengePart, "id" | "needed" | "round">, card: ChallengeCard): string {
  const cardName = card.name;
  switch (part.id) {
    case "win": return "Win the bout";
    case "uses": return useWords(card, part.needed === 1 ? "" : ` ${part.needed} times`);
    case "finishingBlow": return `${cardName} lands the knockout`;
    case "onlyAttack": return `Strike with ${cardName} only`;
    case "byRound": return `Win by the end of round ${part.round}`;
    case "standingAtRound": return `Still standing when round ${part.round} starts`;
    default: return part.id;
  }
}

/** The goals a challenge sets, as parts not yet done (the brief's checklist). */
export function goalParts(goal: ChallengeGoal): ChallengePart[] {
  const parts: ChallengePart[] = [];
  if (goal.win) parts.push({ id: "win", done: false });
  if (goal.uses) parts.push({ id: "uses", done: false, needed: goal.uses });
  if (goal.finishingBlow) parts.push({ id: "finishingBlow", done: false });
  if (goal.onlyAttack) parts.push({ id: "onlyAttack", done: false });
  if (goal.byRound) parts.push({ id: "byRound", done: false, round: goal.byRound });
  if (goal.standingAtRound) parts.push({ id: "standingAtRound", done: false, round: goal.standingAtRound });
  return parts;
}

const REWARD_WORDS: Record<DailyReward, string> = {
  added: "it joins your collection.",
  foil: "you own it, so it turns foil.",
  kept: "you already hold it in foil. The win is still filed.",
  already: "today's card is already filed.",
  late: "that bout's day has passed, so no card this time.",
  none: "nothing this time.",
};

/** What meeting today's challenge gives this player, or that they already earned it. */
function useRewardLine(challenge: DailyChallenge): { earned: boolean; line: string } {
  const career = useCareer();
  const state = career.status === "career" ? career.state : null;
  if (!state || state.openDojo) return { earned: false, line: "Meet it with a career (not Open Dojo) to keep the card." };
  if ((state.claimedGrants ?? []).includes(dailyReceiptId(challenge.day))) return { earned: true, line: "Earned today. It is in your collection." };
  const reward = rewardFor({ owns: (id) => economy.ownedCards(state).has(id), foiled: (id) => economy.ownedFoils(state).has(id) }, challenge.card.catalogId);
  return { earned: false, line: `Meet it and ${REWARD_WORDS[reward]}` };
}

/**
 * The challenge's brief: its name, rules, the goals and what a win gives. `heading`: the brief's heading level;
 * `named`: whether the heading names the card too (Home's heading already does). `compact`: Home's phone card, where the
 * goals say what the rules paragraph would, so the paragraph is left to the Daily Bout's own page (app-feel H2).
 */
export function ChallengeBrief({ challenge, heading: Heading = "h3", named = true, compact = false }: { challenge: DailyChallenge; heading?: "h2" | "h3"; named?: boolean; compact?: boolean }) {
  const reward = useRewardLine(challenge);
  return <div className={`daily-challenge${compact ? " is-compact" : ""}`}>
    <span className="daily-challenge-kind">Today's challenge</span>
    <Heading className="daily-challenge-title">{challenge.type.name}{named && <small> · {challenge.card.name}</small>}</Heading>
    {!compact && <p>{challengeBrief(challenge)} {placementWords(challenge.card)}</p>}
    <ul className="daily-goals" aria-label="Goals">{goalParts(challenge.type.goal).map((part) => <li key={part.id}>{goalWords(part, challenge.card)}</li>)}</ul>
    <p className={`daily-challenge-reward${reward.earned ? " is-earned" : ""}`}><b>{reward.earned ? "Filed." : "The prize:"}</b> {reward.line}</p>
  </div>;
}

/** How a finished bout did against the challenge, goal by goal, and what it filed. */
export function ChallengeResult({ filing, card }: { filing: DailyChallengeFiling; card: ChallengeCard }) {
  const cardName = card.name;
  return <div className={`daily-challenge-result${filing.met ? " is-met" : ""}`} role="status">
    <strong>{filing.met ? "Challenge met" : "Challenge not met"}</strong>
    <ul className="daily-goals">{filing.parts.map((part) => <li key={part.id} className={part.done ? "is-done" : "is-missed"}>
      <span aria-hidden="true">{part.done ? "✓" : "✕"}</span> {goalWords(part, card)}{part.id === "uses" && part.count !== undefined ? ` (${part.count})` : ""}<span className="sr-only">{part.done ? ": done" : ": missed"}</span>
    </li>)}</ul>
    {filing.met && <p>{cardName}: {REWARD_WORDS[filing.reward]}</p>}
    {!filing.met && <p>Retry for the card today; your streak keeps the first result.</p>}
  </div>;
}
