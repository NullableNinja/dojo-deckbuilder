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

/** Where a folded beat rides: the strike in its round nearest it in the log, else the next strike, else the closing beat. */
function hostFor(folded: Folded, hosts: Host[]): Host {
  const strikes = hosts.filter((host): host is Extract<Host, { kind: "attack" }> => host.kind === "attack");
  const inRound = strikes.filter((strike) => strike.round === folded.round);
  const distance = (strike: { at: number }) => Math.abs(strike.at - folded.at);
  const nearest = inRound.sort((a, b) => distance(a) - distance(b) || a.at - b.at)[0];
  return nearest ?? strikes.find((strike) => strike.at > folded.at) ?? hosts.at(-1)!;
}

/** The reel with its bookkeeping folded into strikes: each host beat carries `folded`, in the order they happened. */
export function foldReelBeats(beats: ReelBeat[], start: readonly [number, number]): ReelBeat[] {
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
    const host = hostFor(beat, hosts);
    riders.set(host, [...(riders.get(host) ?? []), beat]);
  }
  return kept.map((beat) => {
    const riding = riders.get(beat as Host);
    return riding ? { ...beat, folded: riding.sort((a, b) => a.at - b.at) } : beat;
  });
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
