// A downloaded Ladder ghost's nameplate is checked again by this build's screen-name rules and word lists: one that
// fails (a blocked or reserved word, symbols, invisible characters that would survive as a name, an over-long name)
// shows as the fallback handle; one that passes shows in its cleaned form.
import assert from "node:assert/strict";
import test from "node:test";
import { FALLBACK_HANDLE, ghostHandle } from "../../app/platform/cloud-community.ts";
import { MODERATION } from "../../app/platform/screen-name.ts";

test("a nameplate that passes the screen-name check is kept, cleaned", () => {
  assert.equal(ghostHandle("Laminated Tiger"), "Laminated Tiger");
  assert.equal(ghostHandle("Laminated​ Tiger"), "Laminated Tiger", "invisible characters are cleaned off");
});

test("a nameplate that fails the check shows the fallback handle", () => {
  const blocked = MODERATION.blockedWords[0];
  const reserved = MODERATION.reservedNames[0];
  for (const bad of [blocked, `Agent ${blocked}`, reserved, "<script>", "x", "A".repeat(40), "Name #1234", "", null, 42, {}]) {
    assert.equal(ghostHandle(bad), FALLBACK_HANDLE, JSON.stringify(bad));
  }
});
