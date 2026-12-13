// The landing slam on the Story board (app/ui/fx/fx-atlas.tsx): where the peg settles after a move, at the tier
// useFx() gives. Loaded lazily by app/story/story-board.tsx and kept mounted, so it only slams after a real move.
import type { CSSProperties } from "react";
import LandingSlam from "../ui/fx/fx-atlas";
import { useFx, useLandingKey } from "../ui/fx/use-fx";

export default function BoardLanding({ spaceId, settled, x, y, autopilot, fast }: { spaceId: string; settled: boolean; x: number; y: number; autopilot?: boolean; fast?: boolean }) {
  const fx = useFx({ autopilot, fast }), landed = useLandingKey(spaceId);
  if (!landed || !settled) return null;
  return <span className="saga-landing" style={{ "--x": `${x}%`, "--y": `${y}%` } as CSSProperties}><LandingSlam key={landed} fx={fx} seed={Math.round(x * 31 + y)} /></span>;
}
