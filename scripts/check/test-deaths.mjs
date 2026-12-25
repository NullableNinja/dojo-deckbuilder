// Test files whose process died before any test in them reported (scripts/check/run-tests.mjs). Node's spec reporter
// shows such a file as one failure saying only "test failed": a crash, a kill or a process.exit, not an assertion. It
// drops the exit code and signal, which the TAP reporter keeps, so the runner keeps a TAP copy and names them.

/** Every top-level file in a TAP report that failed as a whole (its process ended badly): file, exit code, signal. */
export function testFileDeaths(tap) {
  const deaths = [];
  for (const [, file, details] of tap.matchAll(/^not ok \d+ - (.+)\n {2}---\n([\s\S]*?)\n {2}\.\.\./gm)) {
    if (!/^ {2}failureType: 'testCodeFailure'$/m.test(details) || !/^ {2}error: 'test failed'$/m.test(details)) continue;
    const value = (name) => details.match(new RegExp(`^ {2}${name}: (.+)$`, "m"))?.[1].replace(/^'|'$/g, "");
    const exitCode = value("exitCode");
    const signal = value("signal");
    deaths.push({ file, exitCode: exitCode === undefined || exitCode === "~" ? null : Number(exitCode), signal: signal === undefined || signal === "~" ? null : signal });
  }
  return deaths;
}

/** A death in words: how the file's process ended, and what that rules out. */
export function deathNotice({ file, exitCode, signal }) {
  const how = signal ? `was killed by ${signal}` : exitCode === null ? "ended without an exit code" : `exited with code ${exitCode}`;
  const why = signal === "SIGKILL" ? " (on a CI runner, most often the out-of-memory killer)" : signal ? "" : exitCode === 134 ? " (an abort: V8 or a native crash)" : "";
  return `${file}: its process ${how}${why} before any test in it reported a failure. That is a crash, not a failed assertion; the lines it printed, if any, are above.`;
}
