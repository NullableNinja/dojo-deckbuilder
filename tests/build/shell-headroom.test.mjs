// The shell's headroom under its first-paint budget (scripts/check/shell-headroom.mjs) shows in the bundle check and the
// health report, and warns under 5 KB, when the parked lazy old-save migration (decision B38) is due.
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { HEADROOM_WARNING, headroomAnnotation, headroomSentence, recordShellSize, shellHeadroomLine } from "../../scripts/check/shell-headroom.mjs";

const budget = 250 * 1024;

test("the headroom reads as what is left under the budget, with the B38 warning only under the margin", () => {
  assert.equal(headroomSentence({ jsGzip: budget - 10 * 1024, budget }), "Shell headroom: 10.0 KB under the 250.0 KB first-paint budget.");
  assert.doesNotMatch(headroomSentence({ jsGzip: budget - HEADROOM_WARNING, budget }), /B38/);
  assert.match(headroomSentence({ jsGzip: budget - HEADROOM_WARNING + 1, budget }), /Under 5\.0 KB: time for B38/);
});

test("CI gets a warning annotation only under the margin", () => {
  assert.equal(headroomAnnotation({ jsGzip: budget - 6 * 1024, budget }), null);
  assert.match(headroomAnnotation({ jsGzip: budget - 4 * 1024, budget }), /^::warning title=Shell headroom::Shell headroom: 4\.0 KB/);
});

test("the health report reads the last measured build, and says how to get one when there is none", () => {
  const record = join(mkdtempSync(join(tmpdir(), "shell-headroom-")), "cache", "shell-size.json");
  assert.match(shellHeadroomLine(record), /no build measured yet/);
  const sentence = recordShellSize({ jsGzip: budget - 3 * 1024, budget }, record);
  assert.equal(shellHeadroomLine(record), sentence);
});
