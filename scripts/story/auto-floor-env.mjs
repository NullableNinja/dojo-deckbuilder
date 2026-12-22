// What the Story Auto floor check plays on: the live package as the measure scripts load it, and a bout played by the
// real engine at the Story table (second printing, tempo, locations, balanced market), as the odds sheet plays it.
import { measuredArcs, storyEnv } from "../measure/story-credit-measure.mjs";

export const measuredStoryEnv = storyEnv;
export const liveArcs = () => measuredArcs();

/** A bout played out on the real engine at Story's table (app/story/story-bout-play.ts playSagaBout). */
export async function storyBoutPlayer() {
  const [{ playSagaBout }, { sagaTable }] = await Promise.all([import("../../app/story/story-bout-play.ts"), import("../../app/story/story-table.ts")]);
  const table = sagaTable();
  return (setup) => playSagaBout(setup, table);
}
