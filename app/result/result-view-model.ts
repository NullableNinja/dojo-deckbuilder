// The match result's words, by mode (docs/design/result-page/plan.md §2): the headline and its one sentence, the
// stamp the player's card wears, which two tiles sit under the receipt, and the one primary action with at most one
// quiet secondary. Pure and framework-free, so node tests read it; app/result/match-result.tsx renders it.
//
// Every mode gets exactly one primary. Modes with a home of their own (Story Mode's board, the Corporate Ladder's run)
// lead back there and never offer a Rematch, which would strand the run. Orientation Day leads on to The Fundamentals.

/** A verdict stamp: two or three lines (`bottom` may be left off), a tone and a shape. */
export type ResultStamp = { top: string; mid: string; bottom?: string; tone: "ember" | "ink" | "brass"; shape: "round" | "rect" };
export type ResultTile = "comic" | "sensei" | "replay";
type ResultAction =
  | { id: "rematch"; label: string }
  | { id: "setup"; label: string }
  | { id: "return"; label: string; hash: string }
  | { id: "fundamentals"; label: string }
  | { id: "cards"; label: string }
  | { id: "first-pack"; label: string };
/** What the receipt shows: the payroll, Orientation's filed certificate, a friendly's note, or nothing. */
type ReceiptKind = "pay" | "orientation" | "friendly" | "none";

type ResultInput = {
  /** The match's event kind (app/result/match-events.ts), if it was a special match. */
  kind?: string;
  /** The event's own name ("Story Mode", "Corporate Ladder"), if any. */
  eventName?: string | null;
  /** Where a mode with a home leads back to (app/result/match-events.ts eventReturn). */
  returnTo?: { label: string; hash: string } | null;
  won: boolean;
  friendly?: boolean;
  /** Auto played every one of the player's turns. */
  allAuto?: boolean;
  /** The match ended on a knockout the K.O. Comic can tell. */
  comic?: boolean;
  /** Sensei's Review has something to say (the player played turns by hand, and it found notes). */
  sensei?: boolean;
  /** The bout can be watched back (the bout reel or the Instant Replay). */
  replay?: boolean;
  /** A new career's first pack is on offer (packs.json boosterRules.firstPack): Orientation Day leads to it. */
  firstPack?: boolean;
  round: number;
  opponent: string;
  /** A short id for the case number ("0413"). */
};

type ResultView = {
  modeLine: string;
  h1: string;
  sentence: string;
  stamp: ResultStamp;
  tiles: ResultTile[];
  primary: ResultAction;
  secondary: ResultAction | null;
  receipt: ReceiptKind;
  /** A Rematch would make no sense here (a run, a board, a first day). */
  rematch: boolean;
};

/** Kinds whose result leads back into a run or board, never to a Rematch. */
const RUN_KINDS = new Set(["story", "story-mode", "saga", "field-test", "ladder-grudge", "contract", "daily", "incident", "weekly"]);
/** The Corporate Ladder's bouts, its grudge matches (app/ladder/ladder-run.ts GRUDGE_EVENT_KIND) included. */
const LADDER_KINDS = new Set(["field-test", "ladder-grudge"]);

const tilesFor = (input: ResultInput): ResultTile[] => {
  const order: ResultTile[] = input.kind === "orientation" || input.allAuto
    ? ["comic", "replay"]
    : input.won ? ["comic", "sensei", "replay"] : ["sensei", "comic", "replay"];
  const has = { comic: Boolean(input.comic), sensei: Boolean(input.sensei) && !input.allAuto && input.kind !== "orientation", replay: Boolean(input.replay) };
  return order.filter((tile) => has[tile]).slice(0, 2);
};

function stampFor(input: ResultInput, story: boolean, ladder: boolean): ResultStamp {
  if (input.kind === "orientation") return { top: "Form OR-1", mid: "Oriented", bottom: "Day one", tone: "brass", shape: "rect" };
  if (input.friendly) return { top: "Friendly", mid: input.won ? "Won" : "Lost", bottom: "Not filed", tone: "ink", shape: "round" };
  if (ladder) return input.won ? { top: "Corporate Ladder", mid: "Cleared", bottom: `Round ${input.round}`, tone: "brass", shape: "rect" } : { top: "Corporate Ladder", mid: "Down", bottom: `Round ${input.round}`, tone: "ink", shape: "rect" };
  if (story) return input.won ? { top: "Bout", mid: "Cleared", bottom: "Story Mode", tone: "brass", shape: "rect" } : { top: "Bout", mid: "Lost", bottom: "Story Mode", tone: "ink", shape: "rect" };
  if (input.kind === "daily" && !input.won) return { top: "Bout", mid: "Lost", bottom: "Daily Bout", tone: "ink", shape: "round" };
  return input.won ? { top: "Victory", mid: "K.O.", bottom: "Certified", tone: "ember", shape: "round" } : { top: "Case still", mid: "Open", tone: "ink", shape: "round" };
}

export function resultView(input: ResultInput): ResultView {
  const kind = input.kind;
  const story = kind === "story" || kind === "story-mode" || kind === "saga";
  const ladder = Boolean(kind && LADDER_KINDS.has(kind));
  const orientation = kind === "orientation";
  const rematch = !orientation && !(kind && RUN_KINDS.has(kind));
  const modeLine = input.friendly ? "Friendly" : input.eventName ?? "Quick Duel";

  let h1: string;
  let sentence: string;
  if (orientation) { h1 = "You're oriented."; sentence = input.won ? "You knocked out the Crash Test Dummy on your first day." : "The Dummy won, which is what Dummies are for. You know the whole round now."; }
  else if (ladder) { h1 = input.won ? "Bout cleared." : "Knocked down."; sentence = input.won ? `${input.opponent} is down in round ${input.round}.` : `${input.opponent} took this one in round ${input.round}.`; }
  else if (story) { h1 = input.won ? "Bout cleared." : "Bout lost."; sentence = input.won ? `${input.opponent} is down in round ${input.round}. The board is waiting.` : `${input.opponent} took this one in round ${input.round}.`; }
  else if (input.allAuto) { h1 = input.won ? "Auto won it." : "Auto lost it."; sentence = input.won ? `Auto knocked out ${input.opponent} in round ${input.round}.` : `${input.opponent} knocked Auto out in round ${input.round}.`; }
  else { h1 = input.won ? "You won." : "You lost."; sentence = input.won ? `You knocked out ${input.opponent} in round ${input.round}.` : `${input.opponent} knocked you out in round ${input.round}.`; }

  let primary: ResultAction;
  let secondary: ResultAction | null;
  if (orientation && input.firstPack) { primary = { id: "first-pack", label: "Open your pack" }; secondary = { id: "fundamentals", label: "The Fundamentals" }; }
  else if (orientation) { primary = { id: "fundamentals", label: "The Fundamentals" }; secondary = { id: "cards", label: "Browse the cards" }; }
  else if (input.returnTo) { primary = { id: "return", label: input.returnTo.label, hash: input.returnTo.hash }; secondary = null; }
  else if (ladder) { primary = { id: "return", label: "Back to the run", hash: "#fieldtest" }; secondary = null; }
  else { primary = { id: "rematch", label: "Rematch" }; secondary = { id: "setup", label: "Back to setup" }; }

  const receipt: ReceiptKind = orientation ? "orientation" : input.friendly ? "friendly" : "pay";
  return { modeLine, h1, sentence, stamp: stampFor(input, story, ladder), tiles: tilesFor(input), primary, secondary, receipt, rematch };
}

/**
 * A verdict that leads somewhere of its own (the Job Board, the Fundamentals, a Story Mode hearing) claims the primary:
 * the result keeps one primary, and a Rematch drops to the secondary only where a Rematch makes sense.
 */
export function withClaimedPrimary(view: ResultView, claimed: { label: string } | null): { primary: ResultAction | { id: "claimed"; label: string }; secondary: ResultAction | null } {
  if (!claimed) return { primary: view.primary, secondary: view.secondary };
  return { primary: { id: "claimed", label: claimed.label }, secondary: view.rematch ? { id: "rematch", label: "Rematch" } : null };
}

/** A short case number for the result's header, stable for one match id. */
export function caseNumber(matchId: string) {
  let hash = 7;
  for (const char of matchId) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return String(hash % 10000).padStart(4, "0");
}
