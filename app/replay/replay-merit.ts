// What a story fight or chapter card says it pays (owner, Dec 12; content/packs.json earnRules.storyReplay and
// earnRules.storyActs): "Replay: half Merit" after the first finish, "Replay: no Merit" after that, and an act priced off
// 1 says its rate. The share is the economy's forecast (engine/economy/story-replay.mjs storyBoutShare: the replay share
// times the act's pay scale, the rules the receipt is paid by); this only words it.
import { careerStore, economy } from "../career/career.ts";

/** Words for a share of Merit below full (null at full). */
export function replayWords(share: number): string | null {
  if (share >= 1) return null;
  if (share <= 0) return "Replay: no Merit";
  return share === 0.5 ? "Replay: half Merit" : `Replay: ${Math.round(share * 100)}% Merit`;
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

/**
 * The chapter card's line for a won chapter in act `act` on this device's career: what replaying its bouts pays, at the
 * replay share times the act's scale (null at full pay or with no career).
 */
export const chapterReplayLine = (event: string, chapter: string, act?: string): string | null =>
  storyMeritForecast(event, chapter, 1, undefined, act).replay;
