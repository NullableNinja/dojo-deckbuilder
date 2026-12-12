// Equivalence digests: the engine itself, under every runner. A seeded Second Printing Quick Duel played to the end by
// the engine's own bots (tests/fixtures/game.mjs), in each bot strategy.
import "./base-roster-pin.mjs"; // first: pins the roster before any app module copies it
import { STRATEGIES } from "../../engine/bots/bots.mjs";
import { boutSummary, playOut, quickDuel } from "../fixtures/game.mjs";
import { SEEDS, digestRunner } from "./harness.mjs";

const cases = {};
for (const strategy of STRATEGIES) for (const seed of SEEDS) cases[`${strategy}/seed-${seed}`] = () => boutSummary(playOut(quickDuel({ seed, strategies: [strategy, "balanced"] })));
digestRunner("engine-quick-duel", "a seeded Second Printing Quick Duel played out by the engine's bots, in each strategy", cases);
