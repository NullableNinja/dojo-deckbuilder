// The Personnel Track's looks (content/fighter-upgrades.json, the cosmetic levels) promise art on a filed look only when
// the look names a request in ChatGPT's queue (GS-14): no request, no "Art on order".
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { trackLevels } from "../../app/forge/workshop.ts";

test("a look promises art only when it names a request in ChatGPT's queue (docs/for-chatgpt/ACTIVE-REQUESTS.md)", () => {
  const queue = readFileSync(new URL("../../docs/for-chatgpt/ACTIVE-REQUESTS.md", import.meta.url), "utf8");
  for (const level of trackLevels().filter((entry) => entry.cosmetic?.artRequest)) {
    assert.match(queue, new RegExp(`^\\| ${level.cosmetic.artRequest} \\|`, "m"), `${level.id} names ${level.cosmetic.artRequest}, which must be a row of the queue`);
  }
  const panel = readFileSync(new URL("../../app/career/fighter-track-panel.tsx", import.meta.url), "utf8");
  assert.match(panel, /level\.cosmetic\?\.artRequest && rung === "filed" \? <span className="track-tag" data-kind="pending">Art on order<\/span>/, "no request, no promise");
});
