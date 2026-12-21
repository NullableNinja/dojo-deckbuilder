// Step 1's row of other ways to play (app/play/play-stepper.tsx ModeBoard): each special with its live kicker and the
// page it opens. Case Files is no longer one of them: it is Boss Blitz's Cases tab (decision M5).
import { boardFor, completedOn } from "../today/job-board";
import { useDailyRecord } from "../today/daily-store";
import { localDayNumber } from "../today/local-day";
import { navigate } from "../shell/routing";
import { useCareer } from "../career/use-career";
import { fieldTestPitch } from "../ladder/ladder-pitch";
import { fieldTestStatus } from "../ladder/ladder-status";
import { sagaRunLine, sagaStatus } from "../story/story-status";
import { attemptsLeft, readReview, REVIEW } from "../today/quarterly-review";
import { forgeBadge, forgeKicker } from "../forge/forge-five-row";
import { forgeSlots } from "../forge/forge-five";
import { useForgeBinder } from "../forge/forge-binder-store";
import type { SpecialCard } from "./play-stepper";

/** The Daily chip's live line: today's official result once filed, else the card challenge waiting. */
const dailyKicker = (filed: { won: boolean } | undefined) => (filed ? `Filed · ${filed.won ? "won" : "lost"}` : "Card challenge · open");

export function usePlaySpecials(): SpecialCard[] {
  const career = useCareer();
  const forgeBinder = useForgeBinder();
  const fieldTest = fieldTestStatus();
  const weeklyLeft = attemptsLeft(readReview());
  const jobsToday = boardFor();
  const jobsPosted = jobsToday.length;
  const jobsDone = jobsToday.filter((contract) => completedOn().has(contract.id)).length;
  const storyMode = sagaStatus();
  const dailyFiled = useDailyRecord().results[localDayNumber()];
  return [
    { id: "story-mode", group: "practice", kicker: storyMode.active ? `Run in progress · ${sagaRunLine(storyMode.active)}` : "One chapter, one board", title: "Story Mode", hook: "Each fighter's story as a board game: roll, pick your route, fight Carbons and elites, and build a deck as you go.", action: storyMode.active ? "Continue Story Mode" : "Open Story Mode", badge: storyMode.active ? "Continue" : undefined, onSelect: () => navigate({ page: "campaigns", story: storyMode.active ? { view: "board" } : {} }) },
    { id: "daily", group: "today", place: "daily", kicker: dailyKicker(dailyFiled), title: "Daily Bout", hook: "One card, one challenge a day: meet it and the card is yours. Your first finish keeps your streak.", action: "See today's bout", onSelect: () => navigate({ page: "daily" }) },
    { id: "jobs", group: "today", place: "jobs", kicker: `${jobsPosted} contracts posted today${jobsDone ? ` · ${jobsDone} done` : ""}`, title: "The Job Board", hook: "Short stories that end in a fight. Win a contract and the client pays a fee; new jobs every day.", action: "Read the board", onSelect: () => navigate({ page: "jobs" }) },
    { id: "friends", group: "today", kicker: "Same device or by link", title: "Fight a Friend", hook: "Pass one phone back and forth, or send a duel by link and take turns over days.", action: "Find an opponent", onSelect: () => navigate({ page: "duel" }) },
    { id: "fieldtest", group: "practice", kicker: fieldTest.active ? `Run in progress · Floor ${fieldTest.active.floor} of ${fieldTest.floors}` : "Roguelite run with a story", title: "The Corporate Ladder", hook: fieldTestPitch, action: fieldTest.active ? "Continue the run" : "Start a run", badge: fieldTest.active ? "Continue" : undefined, onSelect: () => navigate({ page: "fieldtest" }) },
    { id: "weekly", group: "today", place: "review", kicker: `Weekly boss · ${weeklyLeft} of ${REVIEW.attemptsPerDay} attempts left today`, title: REVIEW.title, hook: `This week's Regional Manager has ${REVIEW.bossHp} HP. Deal as much damage as you can before you go down; milestones pay once a week.`, action: "Open the review", onSelect: () => navigate({ page: "review" }) },
    { id: "kata", group: "practice", kicker: "Earn card backs and titles", title: "Kata Problems", hook: "Short puzzles: find the knockout in one turn.", action: "Solve a puzzle", onSelect: () => navigate({ page: "kata" }) },
    { id: "forge", group: "practice", kicker: forgeKicker(forgeBinder, forgeSlots(career.state)), title: "Card Forge", hook: "Design a card that really plays. Star your favourites and they join the Market in your own matches.", action: forgeBinder.designs.length ? "Open the Card Forge" : "Make a card", badge: forgeBadge(forgeBinder, forgeSlots(career.state)), onSelect: () => navigate({ page: "forge" }) },
  ];
}
