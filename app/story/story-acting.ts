import cues from "../../content/story/stage-acting.json" with { type: "json" };
import type { PoseId } from "../mat/fighter-sprites";

type Side = "left" | "right";
export type StageActor = { id: string; side?: Side; pose?: PoseId; art?: string; featured?: boolean };
type ActingCue = { actor: string; art: string; side?: string };
const resting: Record<string, string> = cues.resting;
const scenes: Record<string, Record<string, ActingCue[]>> = cues.scenes;

/** A pose belongs to a resolved beat. Continuations keep the same pose until the next authored beat. */
export function actingCast(cast: StageActor[], scene: string, beatId: string): StageActor[] {
  const sceneCues = scenes[scene];
  const beatCues = sceneCues?.[beatId] ?? sceneCues?.[beatId.replace(/~\d+$/, "")];
  return cast.map((member) => {
    const cue = beatCues?.find(({ actor, side }) => side ? side === member.side : actor === member.id);
    if (!cue) return { ...member, art: resting[member.id] };
    const pose = cue.actor === member.id ? member.pose : undefined;
    return { id: cue.actor, side: member.side, pose, art: cue.art, featured: true };
  });
}
