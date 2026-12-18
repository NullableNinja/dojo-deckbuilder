// engine/index.mjs is the app's one door into the engine. It may only be that if it is free to walk through: a page that
// imports one name through it must not carry the rest of the engine (Home's first paint sits at its bundle budget,
// scripts/check/check-bundle-budget.mjs). That holds because the engine runs no top-level work and package.json
// `sideEffects` says so. These tests bundle real imports with the same bundler the app builds with (Vite's rolldown) and
// compare the output, so they fail if a module starts doing work at load or the `sideEffects` list stops covering it.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { rolldown } from "rolldown";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const ENTRY_ID = "\0engine-entry-probe";

/** The minified bundle of a one-line entry module, built the way Vite builds the app (browser platform). */
async function bundle(source, { moduleSideEffects } = {}) {
  const build = await rolldown({
    cwd: ROOT,
    input: ENTRY_ID,
    platform: "browser",
    logLevel: "silent",
    ...(moduleSideEffects === undefined ? {} : { treeshake: { moduleSideEffects } }),
    plugins: [{
      name: "engine-entry-probe",
      resolveId: (id) => (id === ENTRY_ID ? ENTRY_ID : null),
      load: (id) => (id === ENTRY_ID ? source : null),
    }],
  });
  try {
    const { output } = await build.generate({ format: "es", minify: true });
    return output.filter((chunk) => chunk.type === "chunk").map((chunk) => chunk.code).join("\n");
  } finally {
    await build.close();
  }
}

const through = (name) => `export { ${name} } from ${JSON.stringify(`${ROOT}engine/index.mjs`)};`;
const direct = (name, file) => `export { ${name} } from ${JSON.stringify(`${ROOT}engine/${file}`)};`;

test("package.json declares the engine side-effect free (only the files that really run code at load are listed)", () => {
  const { sideEffects } = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8"));
  assert.ok(Array.isArray(sideEffects), "sideEffects is a list of the files that do have side effects");
  assert.deepEqual(sideEffects.filter((pattern) => pattern.startsWith("./engine/")), ["./engine/story/spaces.mjs"]);
});

for (const [name, file] of [["Rng", "rng.mjs"], ["worldAllows", "world-flags.mjs"], ["stampOf", "economy/card-stamps.mjs"]]) {
  test(`importing ${name} through engine/index.mjs costs the same as importing engine/${file} directly`, async () => {
    const [viaEntry, viaModule] = await Promise.all([bundle(through(name)), bundle(direct(name, file))]);
    assert.equal(viaEntry.length, viaModule.length, `the entry dragged ${viaEntry.length - viaModule.length} more bytes along`);
  });
}

test("without the sideEffects promise the same one-name import would carry the whole engine", async () => {
  const [shaken, unshaken] = await Promise.all([bundle(through("Rng")), bundle(through("Rng"), { moduleSideEffects: () => true })]);
  assert.ok(unshaken.length > 100 * shaken.length, `expected a large gap, got ${shaken.length} vs ${unshaken.length} bytes`);
});

test("a module's data tables are built only when a page uses them (QUOTA_RULE_ID alone carries no scoring file)", async () => {
  const code = await bundle(direct("QUOTA_RULE_ID", "table-rules/quota.mjs"));
  assert.ok(code.length < 100, `expected just the constant, got ${code.length} bytes`);
});
