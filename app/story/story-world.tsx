// World Changes on screen (framework §1.3, SM2-219, SM2-220): the Bulletin a World Change prints when it fires, with
// the exact list of what changed and where, on the receipt; and the Saga's "World changes so far". Words only: what
// each change does is the engine's (engine/story/world.mjs) and each mode's own data. A line about a mode the player has
// not opened yet says when it opens (app/play/mode-link.tsx).
import { sagaPlaceName } from "./story-assets";
import { useModeAccess } from "../play/mode-gate";
import { opensAt, opensAtWords } from "../play/mode-locks.ts";
import type { SiteRoute } from "../shell/routing";

export type Bulletin = { id: string; headline: string; body: string; effects: { kind: string; [key: string]: unknown }[] };

const count = (value: unknown) => (Array.isArray(value) ? value.length : value ? 1 : 0);
const plural = (amount: number, word: string) => `${amount} ${word}${amount === 1 ? "" : "s"}`;

/** Where each kind of change shows up, so its line can say when a mode the player has not opened opens. */
const EFFECT_PLACE: Partial<Record<string, SiteRoute>> = {
  "location.variant": { page: "playtest" }, "jobBoard.add": { page: "jobs" }, "ladder.eventAdd": { page: "fieldtest" },
  "home.pin": { page: "bulletin" }, "bulletin.post": { page: "bulletin" },
};

/** What one effect changed, in a line a player can check ("Job Board: 1 new contract"), or null for a silent flag. */
function changeLine(effect: Bulletin["effects"][number]): string | null {
  switch (effect.kind) {
    case "location.variant": return `Quick Duel and the mat: ${sagaPlaceName(String(effect.location))} looks different now`;
    case "jobBoard.add": return `Job Board: ${plural(count(effect.contracts), "new contract")}`;
    case "ladder.eventAdd": return `Corporate Ladder: ${plural(count(effect.events), "new event stop")}`;
    case "banter.add": return `Fighters mention it in their banter (${plural(count(effect.lines), "line")})`;
    // Pinned on the Department Bulletin in the Desk (app/home/bulletin-board.tsx), not on Home.
    case "home.pin": return "The Department Bulletin: pinned until you read it";
    case "eventPool.add": return `Story boards: ${plural(count(effect.events), "new event")}`;
    case "bulletin.post": return "The Department Bulletin has it";
    case "careerReward": return "A career reward";
    default: return null;
  }
}

/** One Bulletin: the headline, its text, and the list of what changed. */
export function WorldBulletin({ bulletin }: { bulletin: Bulletin }) {
  const access = useModeAccess();
  const lines = bulletin.effects.map((effect) => {
    const line = changeLine(effect);
    const place = EFFECT_PLACE[effect.kind];
    const level = line && place ? opensAt(access, place) : null;
    return level === null ? line : `${line} (${opensAtWords(level)})`;
  }).filter(Boolean) as string[];
  return <article className="saga-bulletin">
    <span className="saga-eyebrow">Department Bulletin · World change</span>
    <h3>{bulletin.headline}</h3>
    {bulletin.body && <p>{bulletin.body}</p>}
    {lines.length > 0 && <ul aria-label="What changed">{lines.map((line) => <li key={line}>{line}</li>)}</ul>}
  </article>;
}

/** The World Changes a run fired, on its receipt. */
export function WorldBulletins({ bulletins }: { bulletins: Bulletin[] }) {
  if (!bulletins.length) return null;
  return <section className="saga-bulletins" aria-label="The world changed">{bulletins.map((bulletin) => <WorldBulletin key={bulletin.id} bulletin={bulletin} />)}</section>;
}

/** The Saga's "World changes so far": every Bulletin filed, newest first, folded under one line. */
export function WorldSoFar({ bulletins }: { bulletins: Bulletin[] }) {
  if (!bulletins.length) return null;
  return <details className="saga-world-so-far">
    <summary><b>World changes so far</b> <span>{plural(bulletins.length, "change")}</span></summary>
    {[...bulletins].reverse().map((bulletin) => <WorldBulletin key={bulletin.id} bulletin={bulletin} />)}
  </details>;
}
