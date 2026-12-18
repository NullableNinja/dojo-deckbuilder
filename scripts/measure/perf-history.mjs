#!/usr/bin/env node
// Keep comparable medians for recent Pages builds. Scheduled rebuilds can refresh the raw probe without replacing a
// measurement from the actual deploy artifact of the same release.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const KEEP = 12;
const VIEWS = ["home", "play", "story", "ladder"];
const SHA = /^[a-f0-9]{40}$/;
const read = (path) => JSON.parse(readFileSync(path, "utf8"));
const milliseconds = (value) => Number.isFinite(value) ? `${Math.round(value).toLocaleString("en-US")} ms` : "—";
const kilobytes = (value) => Number.isFinite(value) ? `${(value / 1024).toFixed(1)} KiB` : "—";

const [out, previousPath, build, basis] = process.argv.slice(2);
if (!out || !previousPath || !SHA.test(build ?? "") || !["source-rebuild", "pages-artifact"].includes(basis)) {
  throw new Error("Use perf-history.mjs <output directory> <previous history> <full build SHA> <measurement basis>");
}

const probe = read(join(out, "mobile-perf-raw.json"));
const sample = {
  build,
  when: probe.when,
  basis,
  profile: probe.profile,
  routes: VIEWS.map((key) => {
    const result = probe.results.find((route) => route.key === key);
    if (!result || result.runs.length !== 3) throw new Error(`Expected three cold samples for ${key}`);
    return {
      key,
      samples: result.runs.length,
      firstActionMs: result.summary.firstAction,
      fcpMs: result.summary.fcp,
      bytesToAction: result.summary.firstActionBytes,
      runsWithErrors: result.runs.filter((run) => run.errors.length).length,
    };
  }),
};

const previous = existsSync(previousPath) ? read(previousPath) : { version: 1, measurements: [] };
if (previous.version !== 1 || !Array.isArray(previous.measurements)) throw new Error("Unrecognized mobile performance history format");

const sameProfile = previous.measurements.filter((entry) => JSON.stringify(entry.profile) === JSON.stringify(sample.profile));
const sameBuild = sameProfile.find((entry) => entry.build === build);
const preferred = sameBuild?.basis === "pages-artifact" && basis === "source-rebuild" ? sameBuild : sample;
const measurements = [preferred, ...sameProfile.filter((entry) => entry.build !== build)]
  .sort((left, right) => right.when.localeCompare(left.when)).slice(0, KEEP);
writeFileSync(join(out, "mobile-perf-history.json"), `${JSON.stringify({ version: 1, measurements }, null, 2)}\n`);

const { viewport, cpu, network, protocol } = sample.profile;
const lines = [
  "# Cold mobile performance",
  "",
  `Build \`${build.slice(0, 12)}\` · ${basis === "pages-artifact" ? "Pages artifact" : "Rebuilt deployed source"} · ${viewport}, ${cpu} CPU slowdown, ${network}, ${protocol}. Three independent cold sessions per route.`,
  "",
  "| Route | First action | First contentful paint | Bytes through first action | Samples with errors |",
  "| --- | ---: | ---: | ---: | ---: |",
  ...sample.routes.map((route) => `| ${route.key} | ${milliseconds(route.firstActionMs)} | ${milliseconds(route.fcpMs)} | ${kilobytes(route.bytesToAction)} | ${route.runsWithErrors} / ${route.samples} |`),
  "",
  "## Home medians by release",
  "",
  "| Build | Measured UTC | Source | First action | First contentful paint | Bytes through first action |",
  "| --- | --- | --- | ---: | ---: | ---: |",
];
for (const entry of measurements) {
  const home = entry.routes.find((route) => route.key === "home");
  lines.push(`| \`${entry.build.slice(0, 12)}\` | ${entry.when.slice(0, 10)} | ${entry.basis === "pages-artifact" ? "Pages artifact" : "Rebuilt source"} | ${milliseconds(home.firstActionMs)} | ${milliseconds(home.fcpMs)} | ${kilobytes(home.bytesToAction)} |`);
}
writeFileSync(join(out, "mobile-perf-summary.md"), `${lines.join("\n")}\n`);
