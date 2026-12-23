// The line a chapter card prints for a replay (owner, Dec 12; content/packs.json earnRules.storyReplay): "Replay: half
// Merit" after the first finish, "Replay: no Merit" after that, nothing for a chapter not yet finished. The share is
// the economy's (engine/economy/collection.mjs chapterReplayShare); this only words it.
import { careerStore, economy } from "../career/career.ts";

/** Words for a share of Merit below full (null at full). */
export function replayWords(share: number): string | null {
  if (share >= 1) return null;
  if (share <= 0) return "Replay: no Merit";
  return share === 0.5 ? "Replay: half Merit" : `Replay: ${Math.round(share * 100)}% Merit`;
}

/**
 * The card line for a story chapter on this device's career (`finishedBefore`: the mode knows it is won); with `slot`,
 * for that fight of it (a fight already paid says so).
 */
export function replayMeritLine(event: string, chapter: string, finishedBefore = 0, slot?: string): string | null {
  const career = careerStore.get();
  if (career.status !== "career" || !career.state) return null;
  return replayWords(economy.chapterReplayShare(career.state, event, chapter, finishedBefore, slot));
}

/**
 * The bout card's Merit words for a story fight, from the economy's forecast (storyBoutShare: the replay share times the
 * act's pay scale, the rules the receipt is paid by). `replay`: a replayed fight, at its whole share ("Replay: half
 * Merit"); `act`: a first pay in an act priced above or below 1 ("This act pays 50% Merit"). Both null at full pay.
 */
export function storyForecastWords(forecast: { replay: number; act: number; share: number }): { replay: string | null; act: string | null } {
  if (forecast.replay < 1) return { replay: replayWords(forecast.share), act: null };
  return { replay: null, act: forecast.act === 1 ? null : `This act pays ${Math.round(forecast.act * 100)}% Merit` };
}

/** The card's words for a story fight on this device's career (null words with no career). */
export function storyMeritForecast(event: string, chapter: string, finishedBefore = 0, slot?: string, act?: string): { replay: string | null; act: string | null } {
  const career = careerStore.get();
  if (career.status !== "career" || !career.state) return { replay: null, act: null };
  return storyForecastWords(economy.storyBoutShare(career.state, event, chapter, finishedBefore, slot, act));
}
