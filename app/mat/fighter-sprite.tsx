// The fighter on the mat as a posing sprite. It watches the fight (the table's combat effect, this fighter's
// events, and changes to its HP, Focus, Equipment, items and status effects such as Burn or Freeze), plays the
// moment as a few frames (wind-up, strike, recovery; guard, impact; knockdown, K.O.) using whichever of those
// poses the fighter's sheet has, then settles back to a resting pose (an Entrance first, Ready Stance, Thinking
// while shopping, Winded at low HP, Yell on its own Yell phase, Victory or Defeat at the end).
// Each pose is decoded before it goes up, so the standee never blanks or shows a stale frame, and stays up at least
// MIN_POSE_MS, so nothing flashes. A fresh pose arrives with a paper turn (edge-on, swap, open again); the frames of a
// moment in progress snap on with a pop. With reduced motion poses simply change. Missing poses fall back as
// app/mat/fighter-sprites.ts describes, so a fighter without sprites shows its portrait as before.
// Once a fighter is on the mat, the poses a fight uses most (FIGHT_POSES) are fetched and decoded one after another,
// so the first strike is neither a download nor a decode; on a slow phone that starts after the first frame
// (docs/perf/mat-images-2026-12.md).
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { hasPoseDrawn, resolveSprite, type PoseId, type ResolvedSprite } from "./fighter-sprites";
import { poseForMoment, restingPose, type PoseMoment } from "./pose-map.ts";
import { awaitsMatMoment, MIN_POSE_MS, poseChange, poseSequence, REST_SETTLE_MS } from "./pose-sequence.ts";
import { facingProps, type ArtCard } from "../cards/card-art";
import "./fighter-sprite.css";

type SpriteGame = { events: { type: string; [key: string]: unknown }[]; winner: number | null; activePlayer: number; phase: string; round?: number };
type SpriteSeat = { id: number; hp: number; maxHp: number; focus: number; equipment: unknown[]; played: { subtype?: string; cardType?: string }[]; character: unknown };
export type LivePose = ResolvedSprite & { wanted: PoseId };

const HOLD_MS = 1200;
/** Poses that are a ceremony rather than a reaction stay up for the whole moment. */
const LONG_HOLD: Partial<Record<PoseId, number>> = { "belt-up-bow": 1900, "combo-flourish": 1500 };
/** The poses a fight uses most, made ready once a fighter is on the mat. */
const FIGHT_POSES: PoseId[] = ["ready-stance", "attack-windup", "strike-high", "strike-mid", "strike-low", "attack-recovery", "guard-high", "guard-mid", "guard-low", "block-impact", "hit-reel", "heavy-hit", "yell-kiai"];
const isKata = (card: { subtype?: string; cardType?: string }) => /kata/i.test(`${card.subtype ?? ""} ${card.cardType ?? ""}`);
const isItem = (card: { subtype?: string; cardType?: string }) => /consumable|reaction item/i.test(card.subtype ?? "");
const snapshot = (seat: SpriteSeat) => ({ hp: seat.hp, focus: seat.focus, equipment: seat.equipment.length, statuses: (seat as { arena?: { effects?: unknown[] } }).arena?.effects?.length ?? 0, kata: seat.played.filter(isKata).length, items: seat.played.filter(isItem).length });

// ---------- Sprite loading ----------

/** Sprite pictures already asked for, kept referenced so the browser keeps them; `decoded` settles once ready to paint. */
const loaded = new Map<string, { image: HTMLImageElement; decoded?: Promise<void> }>();

function fetchSprite(url: string) {
  let entry = loaded.get(url);
  if (!entry) {
    const image = new Image();
    image.decoding = "async";
    image.src = url;
    entry = { image };
    loaded.set(url, entry);
  }
  return entry;
}

/** Settles once `url` is decoded and can be painted at once (or failed to load: the standee then shows what it can). */
function decodeSprite(url: string): Promise<void> {
  if (typeof Image === "undefined") return Promise.resolve();
  const entry = fetchSprite(url);
  entry.decoded ??= typeof entry.image.decode === "function" ? entry.image.decode().catch(() => undefined) : Promise.resolve();
  return entry.decoded;
}

/** Decodes the poses about to go up (a moment's frames), so each is ready by the time its frame comes. */
function warmPoses(card: ArtCard | null | undefined, poses: PoseId[]) {
  if (!card) return;
  for (const pose of poses) {
    const { url } = resolveSprite(card, pose);
    if (url) void decodeSprite(url);
  }
}

/** `value`, but a change only comes through once it has held for `ms`: a value that comes and goes sooner never shows. */
function useSettled<T>(value: T, ms: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    if (Object.is(value, settled)) return;
    const timer = window.setTimeout(() => setSettled(value), ms);
    return () => window.clearTimeout(timer);
  }, [value, settled, ms]);
  return settled;
}

// ---------- Which pose ----------

/** The pose this fighter should show right now. */
export function useFighterPose({ game, seat, vfx, vfxId, zone, damage, reversal, pinned, still = false }: {
  game: SpriteGame; seat: SpriteSeat; vfx?: PoseMoment["vfx"]; vfxId?: number; zone?: string | null; damage?: number; reversal?: boolean; pinned?: PoseId | null; still?: boolean;
}): PoseId {
  const card = seat.character as ArtCard | null;
  // With reduced motion a moment is one held pose: no lead-in or follow-through frames, no Entrance.
  const drawn = (pose: PoseId) => hasPoseDrawn(card, pose);
  const extra = (pose: PoseId) => !still && drawn(pose);
  // A fighter whose sheet has an Entrance walks on with it before settling into Ready Stance.
  const [moment, setMoment] = useState<PoseId | null>(() => (game.round ?? 1) <= 1 && seat.played.length === 0 && extra("entrance") ? "entrance" : null);
  const seen = useRef({ events: game.events.length, ...snapshot(seat) });
  // The event count at which a strike, K.O. or promotion was held back once for the table's own moment (see below).
  const awaited = useRef(-1);
  // The frame timers live outside the effect, so a later game update cannot cancel the return to rest.
  const timers = useRef<number[]>([]);
  // The moment whose frames are playing, and when they finish: a later update in the same moment (another event, a
  // counter ticking) must not start the strike over, and a small reaction must not cut into a hit or block.
  const playing = useRef<{ vfxId?: number; until: number }>({ until: 0 });
  const clear = () => { timers.current.forEach((timer) => window.clearTimeout(timer)); timers.current = []; };
  const play = (frames: { pose: PoseId; ms: number }[]) => {
    clear();
    // Every frame of the moment is decoded now, so the strike is ready by the time the wind-up gives way to it.
    warmPoses(card, frames.map((frame) => frame.pose));
    let at = 0;
    frames.forEach((frame, index) => {
      if (index === 0) setMoment(frame.pose);
      else timers.current.push(window.setTimeout(() => setMoment(frame.pose), at));
      at += frame.ms;
    });
    timers.current.push(window.setTimeout(() => setMoment(null), at));
  };
  useEffect(() => { if (moment === "entrance") play([{ pose: "entrance", ms: 1100 }]); return clear; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // The poses a fight uses most are decoded one after another while the fighter stands at rest, so the first strike
  // is neither a download nor a decode.
  useEffect(() => {
    let live = true;
    void FIGHT_POSES.reduce((ready, pose) => ready.then(() => { const { url } = card ? resolveSprite(card, pose) : { url: undefined }; return live && url ? decodeSprite(url) : undefined; }), Promise.resolve());
    return () => { live = false; };
  }, [card]);
  const now = snapshot(seat);
  useEffect(() => {
    const before = seen.current;
    const events = game.events.slice(before.events);
    // A fighter reads each update before the table does, and the table turns a strike, K.O. or promotion into its
    // moment one render later. Posing for those events now (the Focus gained with a strike, say) would put a pose up
    // for a frame before the strike replaced it, so leave them unread once: the table's moment brings them back.
    if (!vfx && awaitsMatMoment(events) && awaited.current !== game.events.length) { awaited.current = game.events.length; return; }
    seen.current = { events: game.events.length, ...now };
    const pose = poseForMoment(seat.id, {
      vfx, zone, damage, reversal, events,
      gained: { hp: now.hp - before.hp, focus: now.focus - before.focus, equipment: now.equipment - before.equipment, statuses: now.statuses - before.statuses, kata: now.kata - before.kata, items: now.items - before.items },
    });
    if (!pose) return;
    const at = performance.now();
    if (vfx && playing.current.vfxId === vfxId) return;
    if (!vfx && playing.current.until > at) return;
    const frames = poseSequence(pose, { vfx, zone, damage, reversal }, extra, LONG_HOLD[pose] ?? HOLD_MS);
    playing.current = vfx ? { vfxId, until: at + frames.reduce((sum, frame) => sum + frame.ms, 0) } : { until: 0 };
    play(frames);
  }, [vfxId, game.events.length, now.hp, now.focus, now.equipment, now.statuses, now.kata, now.items]); // eslint-disable-line react-hooks/exhaustive-deps
  // The resting pose follows the phase, and the computer can pass through a phase in a few milliseconds: only a
  // resting pose that holds is shown.
  const resting = useSettled(restingPose(seat, game, drawn), REST_SETTLE_MS);
  if (pinned) return pinned;
  // The K.O. plays out before the result poses take over.
  if (game.winner !== null) return moment === "knockdown" || moment === "ko-flat" ? moment : resting;
  return moment ?? resting;
}

// ---------- The standee ----------

/** The paper turn: edge-on at TURN_EDGE_MS, where the picture changes unseen, then open again with a little overshoot. */
const TURN: Keyframe[] = [{ scale: "1 1", easing: "cubic-bezier(.55, 0, .9, .45)" }, { scale: "0.04 1.03", offset: 0.35, easing: "cubic-bezier(.2, .8, .3, 1)" }, { scale: "1.1 0.97", offset: 0.75 }, { scale: "1 1" }];
const TURN_MS = 320;
const TURN_EDGE_MS = 112;
/** A frame of a moment in progress: a quick squash-and-stretch as it lands. */
const POP: Keyframe[] = [{ scale: "1.08 0.95" }, { scale: "1 1" }];
const POP_MS = 140;

/**
 * The standee image. Same element and classes as the portrait it replaces, so the mat's styling still applies.
 * The pose it is asked for goes up once that picture is decoded and the current pose has had its minimum time. A
 * change animates the `scale` property only, so the idle bob and the mat's lunges (translate, rotate) keep running.
 */
export function FighterSprite({ card, pose, alt, still, fallback, onPose }: { card: ArtCard; pose: PoseId; alt: string; still: boolean; fallback: string; onPose?: (live: LivePose) => void }) {
  const urlOf = (sprite: ResolvedSprite) => sprite.url ?? fallback;
  const wanted = resolveSprite(card, pose);
  const [shown, setShown] = useState(wanted);
  const ref = useRef<HTMLImageElement>(null);
  const target = useRef(wanted);
  target.current = wanted;
  const stillRef = useRef(still);
  stillRef.current = still;
  // The picture on show (or going up) and since when, the change's timers and animation, and whether the next commit pops.
  const swap = useRef<{ url: string; since: number; live: boolean; wait?: number; edge?: number; motion?: Animation | null; pop?: boolean }>({ url: urlOf(wanted), since: -Infinity, live: true });

  const animate = (frames: Keyframe[], duration: number) => {
    const image = ref.current;
    return image && typeof image.animate === "function" ? image.animate(frames, { duration, easing: "linear" }) : null;
  };
  const change = (next: ResolvedSprite) => {
    const state = swap.current;
    const how = poseChange(performance.now() - state.since, stillRef.current);
    window.clearTimeout(state.edge);
    state.motion?.cancel();
    state.url = urlOf(next);
    state.motion = how === "turn" ? animate(TURN, TURN_MS) : null;
    // A pose's minimum time counts from when its picture is up: edge-on, for a turn.
    state.since = performance.now() + (state.motion ? TURN_EDGE_MS : 0);
    if (state.motion) {
      // The picture changes at the turn's edge, timed from when the turn actually starts on screen.
      // If the turn never gets going (a hidden tab, say), the picture still changes once the turn would be over.
      const turn = state.motion;
      const atEdge = () => { window.clearTimeout(state.edge); if (!state.live || state.url !== urlOf(next)) return; state.since = performance.now(); setShown(next); };
      state.edge = window.setTimeout(atEdge, TURN_MS);
      void turn.ready.then(() => {
        if (state.motion !== turn) return;
        window.clearTimeout(state.edge);
        state.edge = window.setTimeout(atEdge, Math.max(0, TURN_EDGE_MS - (Number(turn.currentTime) || 0)));
      }, () => undefined);
      return;
    }
    state.pop = how === "pop";
    setShown(next);
  };
  const schedule = () => {
    const state = swap.current;
    window.clearTimeout(state.wait);
    const url = urlOf(target.current);
    if (url === state.url) return;
    const current = () => state.live && urlOf(target.current) === url && url !== state.url;
    // Checked again when the wait is up: a turn under way moves `since` to when its picture actually went up.
    const attempt = () => {
      if (!current()) return;
      const wait = state.since + MIN_POSE_MS - performance.now();
      if (wait > 0) state.wait = window.setTimeout(attempt, wait);
      else change(target.current);
    };
    void decodeSprite(url).then(attempt);
  };
  useEffect(schedule, [urlOf(wanted)]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const state = swap.current;
    state.live = true;
    return () => { state.live = false; window.clearTimeout(state.wait); window.clearTimeout(state.edge); };
  }, []);
  useLayoutEffect(() => {
    const state = swap.current;
    if (!state.pop) return;
    state.pop = false;
    state.motion = animate(POP, POP_MS);
  }, [urlOf(shown)]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { onPose?.({ ...shown, wanted: pose }); }, [shown.url, pose]); // eslint-disable-line react-hooks/exhaustive-deps

  const src = urlOf(shown);
  // Decoded before it goes up, so a synchronous decode costs nothing and the browser never paints an empty standee.
  return <img ref={ref} className={shown.source === "portrait" ? undefined : "fighter-sprite"} src={src} {...facingProps(src)} alt={alt} decoding="sync" data-pose={shown.pose ?? "portrait"} data-wanted={pose} data-sprite={shown.source} />;
}
