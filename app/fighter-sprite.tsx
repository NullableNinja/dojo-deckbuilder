// The fighter on the mat as a posing sprite. It watches the fight (the table's combat effect, this fighter's
// events, and changes to its HP, Focus, Equipment and status effects such as Burn or Freeze), holds a pose for a moment, then settles back to a
// resting pose (Ready Stance, Weakened at low HP, Yell on its own Yell phase, Victory or Defeat at the end).
// Between poses the standee does a quick paper flip, skipped with reduced motion. Missing poses fall back as
// app/fighter-sprites.ts describes, so a fighter without sprites shows its portrait as before.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { poseForMoment, resolveSprite, restingPose, spritesFor, type PoseId, type PoseMoment, type ResolvedSprite } from "./fighter-sprites";
import type { ArtCard } from "./card-art";
import "./fighter-sprite.css";

type SpriteGame = { events: { type: string; [key: string]: unknown }[]; winner: number | null; activePlayer: number; phase: string };
type SpriteSeat = { id: number; hp: number; maxHp: number; focus: number; equipment: unknown[]; played: { subtype?: string; cardType?: string }[]; character: ArtCard; turnStats?: { consumableCount?: number } };
export type LivePose = ResolvedSprite & { wanted: PoseId };

const HOLD_MS = 1200;
/** Poses that are a ceremony rather than a reaction stay up for the whole moment. */
const LONG_HOLD: Partial<Record<PoseId, number>> = { "belt-up-bow": 1900, "combo-flourish": 1500 };
const isKata = (card: { subtype?: string; cardType?: string }) => /kata/i.test(`${card.subtype ?? ""} ${card.cardType ?? ""}`);
const snapshot = (seat: SpriteSeat) => ({ hp: seat.hp, focus: seat.focus, equipment: seat.equipment.length, statuses: (seat as { arena?: { effects?: unknown[] } }).arena?.effects?.length ?? 0, kata: seat.played.filter(isKata).length, consumables: seat.turnStats?.consumableCount ?? 0 });

/** The pose this fighter should show right now. */
export function useFighterPose({ game, seat, vfx, vfxId, zone, damage, reversal, pinned, still }: {
  game: SpriteGame; seat: SpriteSeat; vfx?: PoseMoment["vfx"]; vfxId?: number; zone?: string | null; damage?: number; reversal?: boolean; pinned?: PoseId | null; still?: boolean;
}): PoseId {
  const [moment, setMoment] = useState<PoseId | null>(null);
  const seen = useRef({ events: game.events.length, vfxId, ...snapshot(seat) });
  // The hold timer lives outside the effect, so a later game update cannot cancel the return to rest.
  const hold = useRef<number | undefined>(undefined);
  const impact = useRef<number | undefined>(undefined);
  useEffect(() => () => { window.clearTimeout(hold.current); window.clearTimeout(impact.current); }, []);
  const now = snapshot(seat);
  useEffect(() => {
    const before = seen.current;
    const events = game.events.slice(before.events);
    seen.current = { events: game.events.length, vfxId, ...now };
    const newVfx = vfxId !== before.vfxId ? vfx : undefined;
    const hasArt = (id: PoseId) => Boolean(spritesFor(seat.character).poses[id]);
    const pose = poseForMoment(seat.id, {
      vfx: newVfx, zone, damage, reversal, events,
      gained: { hp: now.hp - before.hp, focus: now.focus - before.focus, equipment: now.equipment - before.equipment, statuses: now.statuses - before.statuses, kata: now.kata - before.kata, consumables: now.consumables - before.consumables },
    }, hasArt);
    if (!pose) return;
    const blockImpact = newVfx === "block" && hasArt("block-impact");
    setMoment(blockImpact && still ? "block-impact" : pose);
    window.clearTimeout(impact.current);
    if (blockImpact && !still) impact.current = window.setTimeout(() => setMoment("block-impact"), 180);
    window.clearTimeout(hold.current);
    hold.current = window.setTimeout(() => setMoment(null), LONG_HOLD[pose] ?? HOLD_MS);
  }, [vfxId, game.events.length, now.hp, now.focus, now.equipment, now.statuses, now.kata, now.consumables]); // eslint-disable-line react-hooks/exhaustive-deps
  if (pinned) return pinned;
  if (game.winner !== null) return restingPose(seat, game);
  return moment ?? restingPose(seat, game);
}

/** The standee image. Same element and classes as the portrait it replaces, so the mat's styling still applies. */
export function FighterSprite({ card, pose, alt, still, fallback, onPose }: { card: ArtCard; pose: PoseId; alt: string; still: boolean; fallback: string; onPose?: (live: LivePose) => void }) {
  const sprite = resolveSprite(card, pose);
  const ref = useRef<HTMLImageElement>(null);
  const shown = useRef(sprite.url);
  useLayoutEffect(() => {
    if (shown.current === sprite.url) return;
    shown.current = sprite.url;
    if (still || typeof ref.current?.animate !== "function") return;
    // The paper flip: squash to an edge and open again (the `scale` property, so the idle bob keeps running).
    ref.current.animate([{ scale: "0.08 1" }, { scale: "1.06 1" }, { scale: "1 1" }], { duration: 180, easing: "cubic-bezier(.2, .9, .3, 1.2)" });
  }, [sprite.url, still]);
  useEffect(() => { onPose?.({ ...sprite, wanted: pose }); }, [sprite.url, pose]); // eslint-disable-line react-hooks/exhaustive-deps
  return <img ref={ref} className={sprite.source === "portrait" ? undefined : "fighter-sprite"} src={sprite.url ?? fallback} alt={alt} decoding="async" data-pose={sprite.pose ?? "portrait"} data-sprite={sprite.source} />;
}
