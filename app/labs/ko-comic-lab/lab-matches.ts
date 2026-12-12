// Real matches for the K.O. comic lab (ko-comic-lab.html, dev only): each scenario is a seeded match the engine plays
// to the end in the browser, replayed into the Instant Replay reel and read by matchHighlights. Nothing is mocked:
// the fighters, cards, Location and every number come from the engine's own log.
import { EngineSession } from "../../mat/engine-session.ts";
import { withEdition } from "../../play/editions.ts";
import { buildReel, type Reel } from "../../replay/replay-reel.ts";
import { sessionCard, type CardNameSource } from "../../mat/session-card-name.ts";
import { artistUrl, hasLocationBackdrop, locationBackdropUrl, type ArtCard } from "../../cards/card-art";
import { voiceLine } from "../../mat/fighter-voices";
import { matchHighlights, type Highlights } from "../../replay/match-highlights.ts";

export type ScenarioId = "win" | "loss" | "auto" | "story" | "ladder";
type Scenario = { id: ScenarioId; mode: string; edition: "second-printing"; fighters: [string, string]; want: 0 | 1; prefer?: (h: Highlights) => number; auto?: boolean };

const SCENARIOS: Scenario[] = [
  { id: "win", mode: "Quick Duel", edition: "second-printing", fighters: ["DDB-CHR-CORE-001", "DDB-CHR-CORE-016"], want: 0, prefer: (h) => (h.low?.comeback ? 2 : 0) },
  { id: "loss", mode: "Quick Duel", edition: "second-printing", fighters: ["DDB-CHR-CORE-001", "DDB-CHR-CORE-027"], want: 1 },
  { id: "auto", mode: "Quick Duel", edition: "second-printing", fighters: ["DDB-CHR-CORE-030", "DDB-CHR-CORE-019"], want: 0, auto: true, prefer: (h) => (h.turn ? 1 : 0) },
  { id: "story", mode: "Story Mode", edition: "second-printing", fighters: ["DDB-CHR-CORE-001", "DDB-CHR-CORE-014"], want: 0, prefer: (h) => (h.rounds >= 7 ? 1 : 0) },
  { id: "ladder", mode: "Corporate Ladder", edition: "second-printing", fighters: ["DDB-CHR-CORE-008", "DDB-CHR-CORE-031"], want: 0 },
];

export type LabFighter = { card: ArtCard & Record<string, unknown>; name: string; short: string; maxHp: number; catalogId: string };
export type LabMatch = {
  id: ScenarioId; mode: string; auto: boolean; seed: number; edition: string;
  /** The person's seat: always the left one, as on the mat. */
  you: 0;
  reel: Reel; hl: Highlights; fighters: [LabFighter, LabFighter];
  location: string | null; backdrop: string | null;
  cardName: (id: string) => string; cardArt: (id: string) => string | undefined; cardType: (id: string) => string;
  quotes: { winner: string | null; loser: string | null };
};

function play(scenario: Scenario, seed: number) {
  const table = withEdition({ tempo: true, locations: true, balancedMarket: true, houseRules: [] }, scenario.edition);
  const session = new EngineSession({ mode: "quick-duel", seed, fighters: scenario.fighters, humanSeats: [], rulesVersion: "lab", table, difficulty: "certified" });
  for (let guard = 0; guard < 3000 && session.game.winner === null; guard += 1) session.stepBots(200);
  return session;
}

export function labMatch(id: ScenarioId): LabMatch {
  const scenario = SCENARIOS.find((entry) => entry.id === id) ?? SCENARIOS[0];
  let best: { seed: number; score: number; session: EngineSession; reel: Reel; hl: Highlights } | null = null;
  for (let seed = 11; seed < 41; seed += 1) {
    const session = play(scenario, seed);
    const reel = session.game.winner === scenario.want ? buildReel(session.save()) : null;
    const hl = reel ? matchHighlights(reel, 0) : null;
    if (!reel || !hl || !hl.finisher) continue;
    const score = scenario.prefer?.(hl) ?? 0;
    if (!best || score > best.score) best = { seed, score, session, reel, hl };
    if (score >= 2) break;
  }
  if (!best) throw new Error(`no match for ${id}`);
  const { session, reel, hl, seed } = best;
  const game = session.game;
  const fighters = game.players.map((seat) => ({ card: seat.character as unknown as LabFighter["card"], name: seat.character.name, short: seat.character.name.split(",")[0], maxHp: seat.maxHp, catalogId: seat.character.catalogId })) as [LabFighter, LabFighter];
  const location = game.currentLocation as ArtCard | null;
  const backdrop = hasLocationBackdrop(location) ? locationBackdropUrl(location) ?? null : null;
  const card = (catalogId: string) => sessionCard(game as unknown as CardNameSource, catalogId);
  const winner = hl.winner ?? 0;
  return {
    id, mode: scenario.mode, auto: Boolean(scenario.auto), seed, edition: scenario.edition, you: 0, reel, hl, fighters,
    location: location?.name ?? null, backdrop,
    cardName: reel.cardName,
    cardArt: (catalogId) => { const found = card(catalogId); return found ? artistUrl(found as unknown as ArtCard) : undefined; },
    cardType: (catalogId) => String((card(catalogId) as unknown as { cardType?: string } | null)?.cardType ?? "Attack"),
    quotes: { winner: reel.closing[winner] ?? voiceLine(fighters[winner].catalogId, "win", seed), loser: reel.closing[1 - winner] ?? null },
  };
}

export const SCENARIO_IDS = SCENARIOS.map((scenario) => scenario.id);
