// The v1.7 updates (status effects, Paperwork and Support cards, both retune sets) are standard parts of the game
// (owner decision, Dec 4, 2026), no longer per-match tests. Every table the site starts carries this option, so saves
// and replays record it like any other table option. Kata Problems keep their own curated table.
import registry from "../../content/experimental/experiments.json" with { type: "json" };

export const STANDARD_EXPERIMENTS = { modules: registry.modules.map((module) => module.id) };
