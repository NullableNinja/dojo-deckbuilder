// Folding the reel's bookkeeping into its strikes (lead, Dec 22: "every beat a hit"). A watched bout spent half its time on
// beats where nothing moved: a status landing, stacking or wearing off, a Belt promotion. Here each of those rides on the
// strike nearest it in the same round, as a note the stage shows as a chip on that fighter; a beat stays its own only when
// it is a strike, changes HP or ends the reel. Pure and presentation only: the event log, the fight log and the Incident
// Report still list everything, and the reel keeps every note in order.
import type { ArenaMoment } from "./arena-moment.ts";
import type { ReelBeat } from "./bout-reel.ts";

type Folded = Extract<ReelBeat, { kind: "status" } | { kind: "promotion" }>;
type Host = Extract<ReelBeat, { kind: "attack" }> | Extract<ReelBeat, { kind: "finish" } | { kind: "break" }>;

const sameHp = (left: readonly number[], right: readonly number[]) => left[0] === right[0] && left[1] === right[1];

/** Whether a beat is bookkeeping: a promotion, or a status moment that leaves both fighters' HP as it was. */
function foldable(beat: ReelBeat, hpBefore: readonly number[]): beat is Folded {
  if (beat.kind === "promotion") return true;
  return beat.kind === "status" && sameHp(beat.hp, hpBefore);
}

/** Event indices a note never rides across (a reel's pause, as the Ladder's Finish it offer): which side `at` is on. */
const sideOf = (at: number, barriers: readonly number[]) => barriers.filter((barrier) => at > barrier).length;

/**
 * Where a folded beat rides: the strike in its round nearest it in the log, else the next strike, else the closing beat;
 * never a strike across a barrier from it, so a pause never shows a moment from after it.
 */
function hostFor(folded: Folded, hosts: Host[], barriers: readonly number[]): Host {
  const side = sideOf(folded.at, barriers);
  const strikes = hosts.filter((host): host is Extract<Host, { kind: "attack" }> => host.kind === "attack" && sideOf(host.at, barriers) === side);
  const inRound = strikes.filter((strike) => strike.round === folded.round);
  const distance = (strike: { at: number }) => Math.abs(strike.at - folded.at);
  const nearest = inRound.sort((a, b) => distance(a) - distance(b) || a.at - b.at)[0];
  return nearest ?? strikes.find((strike) => strike.at > folded.at) ?? hosts.at(-1)!;
}

/** The reel with its bookkeeping folded into strikes: each host beat carries `folded`, in the order they happened. */
export function foldReelBeats(beats: ReelBeat[], start: readonly [number, number], barriers: readonly number[] = []): ReelBeat[] {
  const kept: ReelBeat[] = [];
  const folded: Folded[] = [];
  let hp: readonly number[] = start;
  for (const beat of beats) {
    if (foldable(beat, hp)) { folded.push(beat); continue; }
    kept.push(beat);
    hp = beat.hp;
  }
  const hosts = kept.filter((beat): beat is Host => beat.kind === "attack" || beat.kind === "finish" || beat.kind === "break");
  if (!hosts.length) return beats;
  const riders = new Map<Host, Folded[]>();
  for (const beat of folded) {
    const host = hostFor(beat, hosts, barriers);
    riders.set(host, [...(riders.get(host) ?? []), beat]);
  }
  return kept.map((beat) => {
    const riding = riders.get(beat as Host)?.sort((a, b) => a.at - b.at);
    if (!riding) return beat;
    // The status strip agrees with the chips: it shows the bout as of the latest moment on this beat.
    const latest = [beat, ...riding].reduce((last, next) => ("at" in next && (!("at" in last) || next.at > last.at) ? next : last));
    return { ...beat, folded: riding, ...(latest.status && { status: latest.status }) };
  });
}

/** A beat's notes for one fighter, Belt promotions first (never counted into "+N"): their words and whether each is a Belt. */
export function notesFor(beat: ReelBeat | null, side: 0 | 1): { words: string; belt: boolean }[] {
  const riders = (beat?.folded ?? []).filter((rider): rider is Folded => (rider.kind === "status" || rider.kind === "promotion") && rider.player === side);
  return [...riders.filter((rider) => rider.kind === "promotion"), ...riders.filter((rider) => rider.kind !== "promotion")]
    .map((rider) => ({ words: noteWords(rider), belt: rider.kind === "promotion" }));
}

/** A folded beat as a chip's few words: "+Rush Order", "Barrier −1", "Gold Belt". */
export function noteWords(beat: Folded): string {
  if (beat.kind === "promotion") return `${beat.belt} Belt`;
  return momentWords(beat.moment);
}

function momentWords({ kind, effectName, effect, amount, stacks }: ArenaMoment): string {
  const name = effectName ?? effect ?? "Status";
  switch (kind) {
    case "applied": return `+${name}`;
    case "stacked": return stacks ? `${name} ×${stacks}` : `${name} builds`;
    case "rush-draw": return "+1 card";
    case "absorbed": return `Barrier −${amount ?? 0}`;
    case "prevented": return `Avoids ${amount ?? 0}`;
    case "tear": return `${name} tears`;
    case "resisted": return `Resists ${name}`;
    case "zone-locked": return "Zone pinned";
    case "denied": return "Denied";
    case "crease": return "Creased";
    case "ended": return `${name} off`;
    default: return name;
  }
}
