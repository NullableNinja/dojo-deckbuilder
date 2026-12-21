// Home's one lead (W2-04): what the hero card says and does, the same at every width. The phone card
// (app/home/mobile-dojo-home.tsx) and the wide stage (app/shell/companion-app.tsx) both draw this. Pure, for tests.
import type { SiteRoute } from "../shell/routing.ts";
import type { HomeHero } from "./home-hero.ts";
import type { fieldTestStatus } from "../ladder/ladder-status.ts";
import { sagaRunLine } from "../story/story-status.ts";
import { fighterName } from "../today/daily-roster.ts";

/** The backdrop behind the lead; the drawing component maps it to its art. */
export type LeadVenue = "mailroom" | "office" | "story";

/** A fighter who is not in the catalog (Orientation's tutorial Dummy): its own name and stats, and its picture folder in app/assets/fighters/. */
export type GuestFighter = { name: string; stats: Record<string, string>; cutout: string };

export type HomeLead = {
  route: SiteRoute;
  title: string;
  detail: string;
  action: string;
  venue: LeadVenue;
  fighterId: string;
  /** Who stands opposite: only a kept match and Orientation Day have a real opponent. */
  opponentId: string | null;
  /** Stands opposite instead of a catalog fighter: the opponent Orientation Day's own content names. */
  guest?: GuestFighter;
  /** The stamp on the art while something is in progress ("Run in progress", "Match on hold"). */
  stamp?: string;
  /** A lead that is an action, not a page (Orientation Day): its button runs this instead of following `route`. */
  onAct?: () => void;
  /** A quiet second choice beside the action ("I know the drill"). */
  secondary?: { label: string; onAct: () => void };
  /** A first-visit introduction: the shell holds its notes while it is on screen. */
  intro?: boolean;
};

/**
 * Orientation Day's invitation, when Home makes it (app/shell/companion-app.tsx decides, through needsOrientation), with the
 * fighters the guided fight puts on the mat (app/learn/orientation.ts, orientationCast).
 */
export type OrientationOffer = { onStart: () => void; onSkip: () => void; cast: { fighterId: string; guest?: GuestFighter } };

type LadderStatus = Pick<ReturnType<typeof fieldTestStatus>, "active" | "floors">;

export function homeLead(hero: HomeHero, ladder: LadderStatus, orientation?: OrientationOffer): HomeLead {
  // A match left on the mat and kept leads: it is what the player walked away from last.
  if (hero.kind === "match") {
    const { match, faceOff } = hero;
    return {
      route: { page: "playtest", resume: true }, title: "Your match is waiting", detail: `${match.label} · ${match.fighterName ?? fighterName(match.fighterId)}${match.opponentId ? ` vs ${match.opponentName ?? fighterName(match.opponentId)}` : ""}`,
      action: "Resume the match", venue: "office", fighterId: faceOff.fighterId, opponentId: faceOff.opponentId, stamp: "Match on hold",
    };
  }
  if (ladder.active) {
    const { fighterId, floor, floorName } = ladder.active;
    return {
      route: { page: "fieldtest" }, title: floorName, detail: `Corporate Ladder · Floor ${floor} of ${ladder.floors}`,
      action: "Continue run", venue: floor === 1 ? "mailroom" : "office", fighterId, opponentId: null, stamp: "Run in progress",
    };
  }
  const { fighterId } = hero.faceOff;
  // A new player's one first step (W1-06): the guided fight, in the thumb slot. The Ladder stays in "More ways to play".
  if (orientation && hero.kind === "play") return {
    route: { page: "learn" }, title: "Orientation Day", detail: "One guided fight with the Crash Test Dummy · 2 min",
    action: "Fight the Dummy", venue: "office", fighterId: orientation.cast.fighterId, opponentId: null, guest: orientation.cast.guest, stamp: "New agent", onAct: orientation.onStart,
    secondary: { label: "I know the drill", onAct: orientation.onSkip }, intro: true,
  };
  if (hero.kind === "story") return {
    route: { page: "campaigns", story: { view: "board" } }, title: "Story Mode", detail: sagaRunLine(hero.run),
    action: "Continue Story Mode", venue: "story", fighterId, opponentId: null, stamp: "Run in progress",
  };
  return {
    route: { page: "fieldtest" }, title: "The Corporate Ladder", detail: `Pick a fighter · ${ladder.floors} floors`,
    action: "Start a run", venue: "mailroom", fighterId, opponentId: null,
  };
}
