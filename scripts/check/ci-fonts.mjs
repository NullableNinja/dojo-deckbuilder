// Local browser checks see CI's fonts (decision B43). The app's font stacks (app/ui/globals.css --pf-*) name web fonts
// it ships, then system fonts, then a generic family. On CI's Ubuntu runner the generics are DejaVu, wider than what a
// lane's machine may give them (Inter here), so a layout could pass locally and fail in CI (#624's reel). On Linux,
// Chromium asks fontconfig; this module writes a fontconfig file that resolves every generic the way CI does and hides
// the named fonts CI lacks, and the shell check launches Chromium with it. On CI it changes nothing and reports drift.
//
//   node scripts/check/ci-fonts.mjs        this machine's resolution against CI's (scripts/check/ci-fonts.json)
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../../", import.meta.url);
export const CI_FONTS = JSON.parse(readFileSync(new URL("scripts/check/ci-fonts.json", ROOT), "utf8"));
const GENERICS = new Set(["system-ui", "sans-serif", "serif", "monospace", "cursive", "fantasy", "ui-sans-serif", "ui-monospace"]);

/** Every family the app's font stacks name, but its own web fonts (@font-face loads those from the site everywhere). */
export function stackFamilies(css = readFileSync(new URL("app/ui/globals.css", ROOT), "utf8")) {
  const webFonts = new Set([...css.matchAll(/@font-face\s*\{[^}]*font-family:\s*"([^"]+)"/g)].map((match) => match[1]));
  const stacks = [...css.matchAll(/--pf-[\w-]+:\s*([^;]*"[^;]*);/g)].map((match) => match[1]);
  const families = stacks.flatMap((stack) => stack.split(",").map((name) => name.trim().replace(/^"|"$/g, "")));
  return [...new Set(families)].filter((name) => name && !webFonts.has(name));
}

/** What fontconfig gives for `family` on this machine, or null without fontconfig (macOS, Windows: Chromium does not ask it). */
function resolve(family, env = process.env) {
  const run = spawnSync("fc-match", ["-f", "%{family[0]}", family], { encoding: "utf8", env });
  return run.status === 0 ? run.stdout.trim() : null;
}

/** This machine's answer for every family: generics to the font they become, named families to whether they are installed. */
export function fontReport(families = stackFamilies(), env = process.env) {
  const generic = {};
  const installed = [];
  for (const family of families) {
    const found = resolve(family, env);
    if (GENERICS.has(family)) generic[family] = found;
    else if (found === family) installed.push(family);
  }
  return { generic, installed };
}

/** Where this machine differs from CI, as sentences (empty: the same fonts). */
export function fontDrift(report, ci = CI_FONTS) {
  const drift = Object.entries(ci.generic).filter(([family, font]) => report.generic[family] !== undefined && report.generic[family] !== font)
    .map(([family, font]) => `${family} is ${report.generic[family] ?? "unresolved"} (CI: ${font})`);
  drift.push(...report.installed.filter((family) => !ci.installed.includes(family)).map((family) => `${family} is installed (not on CI)`));
  drift.push(...ci.installed.filter((family) => !report.installed.includes(family)).map((family) => `${family} is missing (installed on CI)`));
  return drift;
}

/** A fontconfig file on top of the system's: each generic resolves to CI's font, and the named fonts CI lacks are hidden. */
export function ciFontsConfig(report, ci = CI_FONTS) {
  const string = (text) => `<string>${text.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</string>`;
  const generics = Object.entries(ci.generic).map(([family, font]) => `  <match target="pattern"><test qual="any" name="family">${string(family)}</test><edit name="family" mode="prepend" binding="strong">${string(font)}</edit></match>`);
  const hidden = report.installed.filter((family) => !ci.installed.includes(family)).map((family) => `      <pattern><patelt name="family">${string(family)}</patelt></pattern>`);
  return ["<?xml version=\"1.0\"?>", "<!DOCTYPE fontconfig SYSTEM \"urn:fontconfig:fonts.dtd\">", "<fontconfig>", "  <include ignore_missing=\"yes\">/etc/fonts/fonts.conf</include>",
    ...(hidden.length ? ["  <selectfont>", "    <rejectfont>", ...hidden, "    </rejectfont>", "  </selectfont>"] : []), ...generics, "</fontconfig>", ""].join("\n");
}

/**
 * How the shell check says which fonts its browser has: a plain line, or on GitHub Actions, when the runner drifted
 * from the table, a warning annotation, so it shows on the pull request without failing it (a runner image update
 * must not redden every pull request, and must not go unseen).
 */
export function fontNotice({ note, drifted = false }, env = process.env) {
  return drifted && env.GITHUB_ACTIONS ? `::warning title=CI fonts::${note}` : note;
}

/**
 * The environment to launch Chromium with so it sees CI's fonts, and a line saying what was done. On CI (or with
 * PAPER_FU_LOCAL_FONTS=1, to see this machine's own fonts) the environment is unchanged.
 */
export function ciFontEnv(env = process.env) {
  const report = fontReport(stackFamilies(), env);
  const drift = fontDrift(report);
  if (env.CI) return { env, note: drift.length ? `CI fonts drifted from scripts/check/ci-fonts.json: ${drift.join("; ")}. Update the file: ${JSON.stringify(report)}` : "fonts: CI's own", drifted: drift.length > 0 };
  if (env.PAPER_FU_LOCAL_FONTS === "1") return { env, note: `fonts: this machine's own (PAPER_FU_LOCAL_FONTS=1)${drift.length ? `, unlike CI: ${drift.join("; ")}` : ""}` };
  if (!Object.values(report.generic).some(Boolean)) return { env, note: "fonts: no fontconfig here, so Chromium uses this system's fonts; CI's layout is not reproduced" };
  if (!drift.length) return { env, note: "fonts: the same as CI's" };
  const file = join(mkdtempSync(join(tmpdir(), "ci-fonts-")), "fonts.conf");
  writeFileSync(file, ciFontsConfig(report));
  const matched = { ...env, FONTCONFIG_FILE: file };
  const left = fontDrift(fontReport(stackFamilies(), matched));
  return { env: matched, note: `fonts: matched to CI's (${drift.join("; ")})${left.length ? `; still unlike CI: ${left.join("; ")} (install the fonts named)` : ""}` };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const report = fontReport();
  console.log(JSON.stringify({ thisMachine: report, ci: CI_FONTS, drift: fontDrift(report) }, null, 2));
  console.log(ciFontEnv().note);
}
