// Build and prove the Daily Bout rotation (docs/design/daily-bout-v2.md) into content/daily-bout-rotation.json.
//
//   node --experimental-strip-types scripts/build/build-daily-rotation.mjs           build (all cores) and write
//   node --experimental-strip-types scripts/build/build-daily-rotation.mjs --check   replay every entry; exit 1 if any fails
//   node --experimental-strip-types scripts/build/build-daily-rotation.mjs --rates   each type's clear rate at Certified:
//     a spread of up to RATE_SAMPLE fitting cards, the first four seeds each, cycle 0 (how often one try meets it), with
//     its 95% interval clustered by card (a card's tries share its deck, so cards, not tries, are the samples)
//     [--type=<id>] one type only   [--sample=<n>] up to n cards per type (--sample=all: every fitting card)
//     [--attempts=<n>] seeds per card (default RATE_ATTEMPTS)
//
// The pool is every collectible Second Printing card the browser deals. Each cycle is a seeded shuffle of the pool.
// For each card, the challenge types that fit it are tried in a rotating order (so the mix stays even) and each type
// with up to `attemptsPerType` seeds; the first bout the challenge-seeking side wins at Certified, meeting the
// challenge, is the card's entry. A card no type passes in some cycle is left out of every cycle and listed. Every
// bout is the one the browser deals (scripts/lib/daily-proof.ts), so the proof is of the real daily.
import { fork } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { fileURLToPath } from "node:url";
import { cycleOrder, typeFits } from "../../engine/daily/challenge.mjs";
import { clusteredInterval } from "../lib/clustered-interval.mjs";

const ROOT = new URL("../../", import.meta.url);
const read = (path) => JSON.parse(readFileSync(new URL(path, ROOT), "utf8"));
const OUT = new URL("content/daily-bout-rotation.json", ROOT);
const config = read("content/daily-bout.json");
const index = read("app/data/card-index.json");
const collectible = read("content/editions/second-printing/collectible.json");
const dealt = new Map(index.secondPrinting.runtime.map((card) => [card.catalogId, card]));

/** The pool: collectible cards ("SP:" keys) the browser deals, by catalog ID, in collectible order. */
function poolOf() {
  const ids = collectible.cards.map((card) => card.catalogId.slice(collectible.keyPrefix.length));
  return { pool: ids.filter((id) => dealt.has(id)), undealt: ids.filter((id) => !dealt.has(id)) };
}

/** The types to try for a card, fitting ones only, starting at a place that turns with the card's slot. */
function typeOrder(card, cycle, slot) {
  const fitting = config.types.filter((type) => typeFits(type, card));
  const start = fitting.length ? (slot + cycle * 3) % fitting.length : 0;
  return [...fitting.slice(start), ...fitting.slice(0, start)];
}

/** Every job: one card in one cycle, with the types to try in order. */
function jobsOf(pool) {
  return Array.from({ length: config.rotation.cycles }, (_, cycle) => cycleOrder(pool, cycle).map((catalogId, slot) => ({ cycle, slot, catalogId, types: typeOrder(dealt.get(catalogId), cycle, slot).map((type) => type.id) }))).flat();
}

// ---------- Worker: prove a share of the jobs ----------

async function work(jobs) {
  const { challengeAt } = await import("../../app/today/daily-challenge.ts");
  const { proveChallenge } = await import("../lib/daily-proof.ts");
  const found = [];
  for (const job of jobs) {
    let entry = null;
    for (const typeId of job.types) {
      for (let attempt = 0; attempt < config.rotation.attemptsPerType && !entry; attempt += 1) {
        if (proveChallenge(challengeAt(job.cycle, 0, job.catalogId, typeId, attempt)).met) entry = { typeId, attempt };
      }
      if (entry) break;
    }
    found.push({ ...job, entry });
  }
  return found;
}

/** Replay entries ({ cycle, entry: [catalogId, typeId, attempt] }); the ones that no longer meet their challenge. */
async function check(items) {
  const { challengeAt } = await import("../../app/today/daily-challenge.ts");
  const { proveChallenge } = await import("../lib/daily-proof.ts");
  return items.filter(({ cycle, entry: [catalogId, typeId, attempt] }) => !proveChallenge(challengeAt(cycle, 0, catalogId, typeId, attempt)).met)
    .map(({ cycle, entry }) => `${cycle}:${entry.join(":")}`);
}

/** The rotation file: one line per entry, so a rebuild's diff reads card by card. */
function formatRotation({ cycles, ...head }) {
  const body = cycles.map((cycle) => `[\n${cycle.map((entry) => `  ${JSON.stringify(entry)}`).join(",\n")}\n]`).join(",\n");
  return `${JSON.stringify(head, null, 1).slice(0, -2)},\n "cycles": [\n${body}\n]}\n`;
}

/** Try each { typeId, catalogId, attempt } once; whether each met its challenge. */
async function attempt(items) {
  const { challengeAt } = await import("../../app/today/daily-challenge.ts");
  const { proveChallenge } = await import("../lib/daily-proof.ts");
  return items.map((item) => ({ typeId: item.typeId, catalogId: item.catalogId, met: proveChallenge(challengeAt(0, 0, item.catalogId, item.typeId, item.attempt)).met }));
}

const RATE_SAMPLE = 40;
const RATE_ATTEMPTS = 4;
/** Each type's tries: a spread of up to `sample` fitting dealt cards (every one when Infinity), the first `attempts` seeds each. */
function rateJobs(pool, types = config.types, sample = RATE_SAMPLE, attempts = RATE_ATTEMPTS) {
  return types.flatMap((type) => {
    const fitting = pool.filter((id) => typeFits(type, dealt.get(id)));
    const step = Math.max(1, Math.floor(fitting.length / Math.min(sample, fitting.length)));
    return fitting.filter((_, at) => at % step === 0).slice(0, sample)
      .flatMap((catalogId) => Array.from({ length: attempts }, (_, attempt) => ({ typeId: type.id, catalogId, attempt })));
  });
}

/** A type's clear rate over its tries, and its 95% interval clustered by card (a card's tries share its deck). */
function cardClusteredRate(tries) {
  const { mean, halfWidth, clusters } = clusteredInterval(tries, { keyOf: (entry) => entry.catalogId, valueOf: (entry) => (entry.met ? 1 : 0) });
  return { rate: tries.filter((entry) => entry.met).length / Math.max(1, tries.length), low: Math.max(0, mean - halfWidth), high: Math.min(1, mean + halfWidth), cards: clusters };
}

const option = (name) => process.argv.find((arg) => arg.startsWith(`--${name}=`))?.split("=")[1];

/** Split jobs over every core; each child process proves its share and sends it back. */
function inParallel(task, items) {
  const shares = Math.max(1, Math.min(availableParallelism(), items.length));
  const parts = Array.from({ length: shares }, (_, share) => items.filter((_, at) => at % shares === share));
  return Promise.all(parts.map((part) => new Promise((resolve, reject) => {
    const child = fork(fileURLToPath(import.meta.url), ["--child", task], { execArgv: ["--experimental-strip-types", "--no-warnings"] });
    child.on("message", resolve);
    child.on("error", reject);
    child.on("exit", (code) => { if (code) reject(new Error(`daily rotation worker exited with ${code}`)); });
    child.send(part);
  }))).then((results) => results.flat());
}

if (process.argv[2] === "--child") {
  const task = process.argv[3];
  process.once("message", async (items) => {
    const result = task === "check" ? await check(items) : task === "rates" ? await attempt(items) : await work(items);
    process.send(result, () => process.exit(0));
  });
} else if (process.argv.includes("--rates")) {
  const types = config.types.filter((type) => !option("type") || type.id === option("type"));
  const sample = option("sample") === "all" ? Infinity : Number(option("sample") ?? RATE_SAMPLE);
  const tries = await inParallel("rates", rateJobs(poolOf().pool, types, sample, Number(option("attempts") ?? RATE_ATTEMPTS)));
  const pct = (share) => `${(100 * share).toFixed(1)}%`;
  for (const type of types) {
    const mine = tries.filter((entry) => entry.typeId === type.id);
    const { rate, low, high, cards } = cardClusteredRate(mine);
    console.log(`${type.id.padEnd(18)} ${pct(rate).padStart(6)}  (${mine.filter((entry) => entry.met).length}/${mine.length} tries, ${cards} cards; 95% by card ${pct(low)}–${pct(high)})`);
  }
} else if (process.argv.includes("--check")) {
  const rotation = read("content/daily-bout-rotation.json");
  const started = Date.now();
  const entries = rotation.cycles.flatMap((cycle, at) => cycle.map((entry) => ({ cycle: at, entry })));
  const bad = await inParallel("check", entries);
  console.log(`Daily Bout rotation: ${entries.length - bad.length}/${entries.length} entries meet their challenge at ${config.rotation.difficulty} (${((Date.now() - started) / 1000).toFixed(0)}s).`);
  if (bad.length) { console.error(`Failing entries (cycle:card:type:attempt):\n${bad.join("\n")}\nRebuild with node --experimental-strip-types scripts/build/build-daily-rotation.mjs`); process.exit(1); }
} else {
  const started = Date.now();
  const { pool, undealt } = poolOf();
  const proven = await inParallel("build", jobsOf(pool));
  const failing = new Set(proven.filter((job) => !job.entry).map((job) => job.catalogId));
  const kept = pool.filter((id) => !failing.has(id));
  const byJob = new Map(proven.map((job) => [`${job.cycle}:${job.catalogId}`, job.entry]));
  const cycles = Array.from({ length: config.rotation.cycles }, (_, cycle) => cycleOrder(pool, cycle).filter((id) => !failing.has(id)).map((id) => { const entry = byJob.get(`${cycle}:${id}`); return [id, entry.typeId, entry.attempt]; }));
  const mix = Object.fromEntries(config.types.map((type) => [type.id, cycles.flat().filter((entry) => entry[1] === type.id).length]));
  const rotation = {
    $comment: "Generated by scripts/build/build-daily-rotation.mjs (docs/design/daily-bout-v2.md). Do not edit by hand. Each entry is [catalogId, challenge type, proof attempt]: the attempt picks the bout's seed and fighters (engine/daily/challenge.mjs challengeSeed), and that exact bout was won at Certified meeting the challenge. npm run daily:check replays them all.",
    schemaVersion: 1,
    poolSize: collectible.cards.length,
    cycleLength: kept.length,
    mix,
    excluded: [...undealt.map((catalogId) => ({ catalogId, reason: "not dealt by the browser (its program is not wired)" })), ...[...failing].map((catalogId) => ({ catalogId, reason: "no challenge type was met in a proof attempt" }))],
    cycles,
  };
  writeFileSync(OUT, formatRotation(rotation));
  console.log(`Daily Bout rotation: ${kept.length} cards a cycle, ${cycles.length} cycles (${kept.length * cycles.length} days); ${rotation.excluded.length} left out. Mix ${JSON.stringify(mix)} (${((Date.now() - started) / 1000).toFixed(0)}s).`);
}
