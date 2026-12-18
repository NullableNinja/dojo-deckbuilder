// Directed Ladder progress (content/ladder-objectives.json): Merit for a floor cleared on the player's own choices, a
// bonus for a fully directed pass, and a tapered repeat award once the day's Timesheet is used up.
import config from "../../content/ladder-objectives.json" with { type: "json" };
import { currentStop, FLOORS, rngAt, stopsFor } from "./walk.mjs";
import { floorsCleared } from "./run.mjs";

// Stop kinds share a choice type (boon, supply and vending are all "kit"), so two finds on one floor count as one kind
// of decision (tests/ladder/directed-progress.test.mjs).
const choiceType = (stop) => config.choiceTypes[stop?.kind];
// First-clear grant IDs carry no run or fighter ID: each floor's first clear and the full pass pay once per career,
// and a reopened or replayed run cannot pay them again.
const floorAwardId = (index) => `${config.revision}:floor:${FLOORS[index].id}`;
const passAwardId = `${config.revision}:first-pass`;
const directedStops = (run) => Array.isArray(run.directedStops) ? run.directedStops.filter((index) => Number.isSafeInteger(index) && index >= 0) : [];
const repeatPair = (endFloor) => [endFloor - 2, endFloor - 1];
const inRepeatWindow = (stop, endFloor) => stop && stop.floor + 1 >= endFloor - 1 && stop.floor + 1 <= endFloor;

/** Called for committed player choices, never for a Standing Orders transition. */
export function fileDirectedChoice(before, after, at) {
  const stop = currentStop(before);
  if (before === after || before.status !== "active" || before.id !== after.id || after.stop < before.stop || !choiceType(stop)) return after;
  const choices = new Set(directedStops(after));
  // A stop can commit more than once (several purchases at the merchant, a two-beat incident): one decision, timed at
  // its first commit.
  if (choices.has(before.stop)) return after;
  return {
    ...after,
    directedStops: [...choices, before.stop],
    ...(Number.isFinite(at) ? { directedChoiceTimes: { ...after.directedChoiceTimes, [before.stop]: at } } : {}),
  };
}

function progressByFloor(run) {
  const stops = stopsFor(run);
  const choices = new Map();
  for (const index of directedStops(run)) {
    const stop = stops[index];
    const type = choiceType(stop);
    if (!type) continue;
    const types = choices.get(stop.floor) ?? new Set();
    types.add(type);
    choices.set(stop.floor, types);
  }
  const wins = new Set(run.bouts.filter((bout) => bout.won && stops[bout.stop]?.segment === "floor").map((bout) => stops[bout.stop].floor));
  return { choices, wins };
}

// A floor qualifies only with a won floor bout and decisions of distinctChoiceTypes kinds; a floor passed on Standing
// Orders files no choices (fileDirectedChoice), so it never pays.
export function directedFloors(run) {
  const { choices, wins } = progressByFloor(run);
  return Array.from({ length: floorsCleared(run) }, (_, index) => index).filter((floor) => wins.has(floor) && (choices.get(floor)?.size ?? 0) >= config.firstClear.distinctChoiceTypes);
}

export function directedFirstAwards(run, claimedGrants = []) {
  const claimed = new Set(claimedGrants);
  const floors = directedFloors(run);
  const awards = floors.map((floor) => ({ id: floorAwardId(floor), kind: "floor", floor: floor + 1, merit: config.firstClear.merit }));
  if (run.status === "won" && floors.length === FLOORS.length) awards.push({ id: passAwardId, kind: "pass", merit: config.firstPass.merit });
  return awards.filter((award) => !claimed.has(award.id));
}

export function currentDirectedFloor(run, claimedGrants = []) {
  const stop = currentStop(run);
  if (!stop) return null;
  const { choices, wins } = progressByFloor(run);
  const window = config.repeat.windows.find(({ endFloor }) => endFloor - 1 === stop.floor || endFloor - 2 === stop.floor);
  return {
    floor: stop.floor + 1,
    choices: choices.get(stop.floor)?.size ?? 0,
    requiredChoices: config.firstClear.distinctChoiceTypes,
    wonBout: wins.has(stop.floor),
    claimed: claimedGrants.includes(floorAwardId(stop.floor)),
    merit: config.firstClear.merit,
    passMerit: config.firstPass.merit,
    passClaimed: claimedGrants.includes(passAwardId),
    qualified: directedFloors(run).length,
    totalFloors: FLOORS.length,
    repeat: window ? {
      firstFloor: window.endFloor - 1,
      lastFloor: window.endFloor,
      merit: config.repeat.merit,
      choices: config.repeat.minimumDecisions,
      types: config.repeat.distinctChoiceTypes,
      firstClearsReady: repeatPair(window.endFloor).every((floor) => claimedGrants.includes(floorAwardId(floor))),
      minimumSeconds: config.repeat.minimumSeconds,
      maximumGap: config.repeat.maxSecondsBetweenChoices,
      ...repeatActivity(run, stopsFor(run), window.endFloor),
    } : undefined,
  };
}

/** Gaps between separate decisions are capped so a long idle pause cannot fill the activity budget. */
function activitySeconds(times, endedAt) {
  const turns = [...times, endedAt];
  return turns.slice(1).reduce((seconds, at, index) => (
    seconds + Math.min(config.repeat.maxSecondsBetweenChoices, Math.max(0, (at - turns[index]) / 1000))
  ), 0);
}

// The preview (currentDirectedFloor) has no clock, so it counts up to the last decision; the checkpoint counts to now.
function repeatActivity(run, stops, endFloor, endedAt) {
  const choices = directedStops(run).filter((index) => inRepeatWindow(stops[index], endFloor) && Number.isFinite(run.directedChoiceTimes?.[index]));
  const times = choices.map((index) => run.directedChoiceTimes[index]);
  return {
    decisionsMade: choices.length,
    typesUsed: new Set(choices.map((index) => choiceType(stops[index]))).size,
    seconds: times.length ? activitySeconds(times, endedAt ?? times.at(-1)) : 0,
  };
}

// Rebuilds the bout's Quick Duel receipt ID from the seed engine/ladder/run.mjs boutSetup gives it (salt 3 plus the try
// number), so a repeat can read what that bout already paid.
function receiptFor(run, stop, bout) {
  const seed = (rngAt(run, stop, 3 + (bout.attempt ?? 0)).next() * 2 ** 31) >>> 0 || 1;
  return `quick-duel:${seed}:${run.fighterId}+${bout.opponentId}`;
}

/** A repeat is fixed at the floor checkpoint, when both the daily allowance and the bank are empty. */
export function prepareDirectedRepeat(before, after, { timesheet, claimedGrants = [], receipts = [], now, ticketMerit = 0 }) {
  if (!before || before.id !== after.id || !timesheet?.full || !timesheet.day || !Number.isFinite(now)) return after;
  const endFloor = floorsCleared(after);
  const window = config.repeat.windows.find((entry) => entry.endFloor === endFloor);
  // Only the stop that closes the window counts: a floor cleared earlier can never become eligible later.
  if (!window || floorsCleared(before) >= endFloor) return after;
  const pair = repeatPair(endFloor);
  // The window's first clears must already be filed, so a first clear and a repeat never stack at one checkpoint.
  if (!pair.every((floor) => claimedGrants.includes(floorAwardId(floor)))) return after;
  // The day-and-window prefix counts today's repeats of this window for the taper; the run ID allows one per run.
  const prefix = `${config.revision}:repeat:${timesheet.day}:${endFloor}:`;
  const id = `${prefix}${after.id}`;
  const pending = after.directedRepeatAwards ?? [];
  if (claimedGrants.includes(id) || pending.some((award) => award.id === id)) return after;
  const stops = stopsFor(after);
  const activity = repeatActivity(after, stops, endFloor, now);
  const missed = (reason) => ({ ...after, directedRepeatMiss: { atStop: after.stop, endFloor, reason, ...activity } });
  const floors = directedFloors(after);
  if (!pair.every((floor) => floors.includes(floor))) return missed("directed-floors");
  if (activity.decisionsMade < config.repeat.minimumDecisions || activity.typesUsed < config.repeat.distinctChoiceTypes) return missed("choices");
  if (activity.seconds < config.repeat.minimumSeconds) return missed("time");

  const receiptById = new Map(receipts.map((receipt) => [receipt.matchId, receipt]));
  const boutReceipts = after.bouts
    .filter((bout) => inRepeatWindow(stops[bout.stop], endFloor) && stops[bout.stop].segment === "floor")
    .map((bout) => receiptById.get(receiptFor(after, stops[bout.stop], bout)));
  // Missing or older rolls cannot establish the total. Count each ticket or stub at its full possible Merit value.
  if (boutReceipts.some((receipt) => !receipt)) return missed("receipts");
  const paid = boutReceipts.reduce((total, receipt) => total + receipt.merit + (receipt.tickets + receipt.stubs) * ticketMerit, 0);
  // Pay stays under hand play: targetShare of Quick Duel played yourself (handReferencePerHour, docs/progression.md)
  // over the active seconds, less what the window's bouts already paid.
  const ceiling = Math.floor(config.repeat.handReferencePerHour * config.repeat.targetShare * activity.seconds / 3600);
  const repeated = claimedGrants.filter((key) => key.startsWith(prefix)).length;
  // Repeating a window the same day tapers by its retention instead of hitting a hard cap, and never below 1 Merit.
  const taper = Math.max(1, Math.round(config.repeat.merit * window.retention ** repeated));
  const merit = Math.min(taper, ceiling - paid);
  return merit > 0 ? { ...after, directedRepeatAwards: [...pending, { id, floor: endFloor, merit }] } : missed("bout-pay");
}

export function directedRepeatAwards(run, claimedGrants = []) {
  return (run.directedRepeatAwards ?? []).filter((award) => !claimedGrants.includes(award.id));
}
