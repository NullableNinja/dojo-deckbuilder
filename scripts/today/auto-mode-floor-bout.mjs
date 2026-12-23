// One bout of the Auto mode floor (scripts/today/auto-mode-floor.mjs), played headless on the real engine as the mode
// deals it: your seat on the mat's own Auto at the job's style, every other seat the mode's computer. Quick Duel, Tag
// Team and Free-for-All deal from Play (the Play table, its printing, random base fighters drawn by the bout's seed);
// the Weekly Incident deals one week's board (app/home/bulletin.ts: its incident's table, its two fighters, its seed).
import { existsSync } from "node:fs";
import { EngineSession } from "../../app/mat/engine-session.ts";
import { matSetup } from "../../app/mat/mat-session.ts";
import { playOut } from "../../app/mat/play-out.ts";
import { AUTO_STYLES } from "../../app/mat/auto-styles.ts";
import { presentationSlug } from "../../app/mat/slug.ts";
import { FIGHTER_CARDS } from "../../app/cards/card-index.ts";
import { bulletinFor, weekStartDay } from "../../app/home/bulletin.ts";
import { withEdition } from "../../app/play/editions.ts";
import { editionFor } from "../../app/play/edition-policy.ts";
import { DEFAULT_SETTINGS } from "../../app/play/play-setup-settings.ts";
import { controllerPolicies } from "../../engine/seat-control.mjs";
import { difficultyPolicy } from "../../engine/bots/difficulty.mjs";
import { seatedPolicy } from "../../engine/bout/policy.mjs";
import { Rng } from "../../engine/rng.mjs";
import { readFloors } from "./auto-mode-floor.mjs";

// Base fighters: no card pool, no career (no upgrades, no Forge Five).
EngineSession.cardPoolSource = () => null;
EngineSession.careerSource = () => false;

const CELLS = new Map(readFloors().cells.map((cell) => [cell.id, cell]));
const autoFor = controllerPolicies({ computer: null, styles: AUTO_STYLES });
const FIGHTERS = FIGHTER_CARDS.map((card) => card.catalogId);
/** Whether a fighter has a portrait, where app/mat/fighter-art.ts finds them (its bundler glob, read from disk here). */
const hasPortrait = (card) => ["app/assets/fighters", "content/additions/fighters"].some((folder) => existsSync(new URL(`../../${folder}/${presentationSlug(card.name)}/portrait.webp`, import.meta.url)));
/** The Weekly Incident's roster: the illustrated fighters (app/home/weekly-activity.ts). */
const INCIDENT_ROSTER = FIGHTER_CARDS.filter(hasPortrait).map((card) => card.catalogId);
/** Play's table as a new player finds it (app/play/play-setup-settings.ts), with no house rules. */
const PLAY_TABLE = { tempo: DEFAULT_SETTINGS.tempo, locations: DEFAULT_SETTINGS.locations, balancedMarket: DEFAULT_SETTINGS.balancedMarket, houseRules: [], cardPool: null };
/** The first week the floor plays; each bout is the next week, so the incidents rotate evenly. */
const FIRST_WEEK = 4;

/** `count` different fighters drawn by `rng`. */
function drawFighters(rng, count) {
  const drawn = [];
  while (drawn.length < count) { const id = rng.pick(FIGHTERS); if (!drawn.includes(id)) drawn.push(id); }
  return drawn;
}

/** A Play launch for bout `index` of `cell`: its fighters and seed, the same for every style. */
function playLaunch(cell, index) {
  const rng = new Rng(1_000_003 * (index + 1) + cell.id.length * 7919);
  const seed = 200_000 + index * 37;
  if (cell.mode === "tag-team") {
    const drawn = drawFighters(rng, cell.teamSize * 2);
    const [team, opponentTeam] = [drawn.slice(0, cell.teamSize), drawn.slice(cell.teamSize)];
    return { launch: { mode: cell.mode, seed, fighterId: team[0], opponentId: opponentTeam[0], team, opponentTeam }, table: PLAY_TABLE };
  }
  const [fighterId, ...opponents] = drawFighters(rng, cell.seats);
  const launch = cell.seats > 2 ? { mode: cell.mode, seed, fighterId, opponentId: opponents[0], opponents } : { mode: cell.mode, seed, fighterId, opponentId: opponents[0] };
  return { launch, table: PLAY_TABLE };
}

/** The Weekly Incident of week `FIRST_WEEK + index`, as the notice launches it (app/home/weekly-incident.tsx). */
function incidentLaunch(index) {
  const board = bulletinFor(weekStartDay(FIRST_WEEK + index), { fighters: INCIDENT_ROSTER.length, problems: 0, rivalries: 0 });
  const launch = { mode: "quick-duel", seed: board.seed, fighterId: INCIDENT_ROSTER[board.fighterIndex], opponentId: INCIDENT_ROSTER[board.opponentIndex] };
  return { launch, table: board.incident.table, tableId: board.incident.id };
}

/** Plays bout `index` of `cellId` with your agent on `style`: whether you won, and the table it was played on. */
export function playFloorBout({ cellId, style, index }) {
  const cell = CELLS.get(cellId);
  const { launch, table, tableId } = cell.weekly ? incidentLaunch(index) : playLaunch(cell, index);
  const setup = matSetup(launch, { rulesVersion: "auto-mode-floor", table: withEdition(table, editionFor(cell.activity)), difficulty: cell.difficulty });
  const agent = autoFor({ kind: "auto", style });
  const computer = difficultyPolicy(cell.difficulty);
  const session = playOut({ ...setup, humanSeats: [], career: false }, { computer: seatedPolicy((seat) => (seat === 0 ? agent : computer)), limit: 12000 });
  return { cellId, style, index, won: session.game.winner === 0, ...(tableId ? { table: tableId } : {}) };
}
