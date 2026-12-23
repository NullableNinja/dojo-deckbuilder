// The Badge Office's steps (app/career/badge-office.ts, docs/design/nav-shell/plan.md M6): the cloud security rules first, then
// every cloud state mapped to a step, the e-mail check, a 60-second resend wait and a guarded Delete.
import assert from "node:assert/strict";
import test from "node:test";
import { OFFICE_STAMP, reopenedAction, STEP_FOR_STATE, deleteEnabled, emailProblem, maskedEmail, officeStep, resendLabel, resendLeft, showsAccountButtons, socialButtons } from "../../app/career/badge-office.ts";
import { shellAppSource } from "../helpers/shell-source.mjs";

const facts = (over = {}) => ({ configured: true, framed: false, state: "signed-out", signedIn: false, action: null, ...over });

test("no cloud settings or a framed page: no sign-in, Sign out or Delete, whatever else is true", () => {
  for (const state of ["off", "signed-out", "synced", "attention"]) assert.equal(officeStep(facts({ configured: false, state, signedIn: true })), "local");
  for (const action of [null, "sent", "delete"]) assert.equal(officeStep(facts({ framed: true, state: "synced", signedIn: true, action })), "framed");
  assert.equal(showsAccountButtons("framed"), false);
  assert.equal(showsAccountButtons("local"), false);
  assert.equal(showsAccountButtons("account"), true);
});

test("every cloud state maps to a step, and the steps follow what the player did", () => {
  for (const [state, step] of Object.entries(STEP_FOR_STATE)) assert.equal(officeStep(facts({ state, signedIn: state !== "signed-out" && state !== "off" })), step, state);
  assert.equal(officeStep(facts({ action: "sent" })), "sent");
  assert.equal(officeStep(facts({ action: "senderror" })), "senderror");
  assert.equal(officeStep(facts({ action: "failed" })), "failed");
  assert.equal(officeStep(facts({ state: "synced", signedIn: true, action: "merged" })), "merged", "after the reload, Welcome back");
  assert.equal(officeStep(facts({ state: "synced", signedIn: true, action: "delete" })), "delete");
  assert.equal(officeStep(facts({ state: "synced", signedIn: true, action: "sent" })), "account", "a stale step never shows once signed in");
  assert.equal(officeStep(facts({ action: "shredded" })), "shredded");
  assert.equal(officeStep(facts({ state: "attention", signedIn: true, offerWaiting: true })), "offer", "the guest offer comes before the account");
  assert.equal(officeStep(facts({ state: "attention", signedIn: true, offerWaiting: true, action: "delete" })), "offer");
  assert.equal(officeStep(facts({ framed: true, state: "attention", signedIn: true, offerWaiting: true })), "framed");
  assert.equal(officeStep(facts({ state: "signed-out", offerWaiting: true })), "pitch", "a signed-out card never asks");
  assert.ok(OFFICE_STAMP.offer);
  for (const step of Object.values(STEP_FOR_STATE)) assert.ok(OFFICE_STAMP[step], step);
});

test("the e-mail check, the resend wait and the delete guard", () => {
  assert.equal(emailProblem("agent@example.com"), null);
  assert.match(emailProblem("") ?? "", /Type the e-mail/);
  assert.match(emailProblem("agent@") ?? "", /doesn't look like/);
  assert.equal(resendLeft(null, 5_000), 0);
  assert.equal(resendLeft(0, 1_000), 59);
  assert.equal(resendLeft(0, 59_500), 1);
  assert.equal(resendLeft(0, 60_000), 0);
  assert.equal(resendLabel(9), "Send it again in 0:09");
  assert.equal(resendLabel(0), "Send it again");
  assert.equal(deleteEnabled(false, false), false, "Delete stays disabled until the box is ticked");
  assert.equal(deleteEnabled(true, true), false);
  assert.equal(deleteEnabled(true, false), true);
});

test("social buttons follow VITE_AUTH_PROVIDERS only; addresses are masked", () => {
  assert.deepEqual(socialButtons([]), []);
  assert.deepEqual(socialButtons(["discord"]), ["discord"]);
  assert.deepEqual(socialButtons(["discord", "google", "github"]), ["google", "discord"]);
  assert.equal(maskedEmail("falcon.6611@example.com"), "f•••••@example.com");
  assert.equal(maskedEmail(null), "");
});

import { readFileSync } from "node:fs";
const source = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("the Badge Office keeps the cloud security rules on screen", () => {
  const view = source("app/career/badge-office-view.tsx");
  const framed = view.match(/case "framed": return (.*);/)[1];
  assert.doesNotMatch(framed, /<button/, "a framed page shows no sign-in, Sign out or Delete button");
  const local = view.match(/case "local": return (.*);/)[1];
  assert.doesNotMatch(local, /signIn|emailSignInLink|signOut|deleteCloudAccount/, "no cloud action without cloud settings");
  assert.match(view, /socialButtons\(cloudConfig\?\.providers \?\? \[\]\)/, "social buttons only for the listed providers");
  assert.doesNotMatch(view, /anonKey|VITE_SUPABASE/, "nothing on screen reads a key");
  const panel = source("app/platform/cloud-account.tsx");
  assert.match(panel, /if \(!cloudEnabled\) return null;/, "Your saves shows no account card without cloud settings");
  assert.match(panel, /account !== "framed" && account !== "local" && <div className="save-actions">/, "and no account button inside a frame");
  assert.match(panel, /openIdCard\(\{ face: "back" \}\)/, "one sign-in experience: the back of the ID card");
});

test("Your saves keeps the save file and transfer code behind one small link when sign-in is on offer", () => {
  const saves = source("app/platform/profile-save.tsx");
  assert.match(saves, /<summary hidden=\{!accountOnOffer\}>Back up without an account<\/summary>/);
  assert.match(saves, /open=\{!accountOnOffer \|\| Boolean\(initialCode\) \|\| undefined\}/, "always open without sign-in, or with a save link to load");
});

test("a merged sign-in opens the card on Welcome back after the reload, once", () => {
  const runtime = source("app/platform/cloud-runtime.ts");
  assert.match(runtime, /reloadAfter\(arrival === "merged" \? "merged" : null\);/);
  assert.match(runtime, /function reloadAfter\(arrival: CloudArrival \| null\) \{\n\s+if \(arrival\) try \{ visitStorage\.setItem\(ARRIVAL_KEY, arrival\); \} catch[^\n]*\n\s*window\.location\.reload\(\);/);
  assert.match(runtime, /if \(saved && CARRIED_ARRIVALS\.includes\(saved\)\) \{ carried = saved; visitStorage\.removeItem\(ARRIVAL_KEY\); \}/, "a one-shot flag");
  assert.match(runtime, /const CARRIED_ARRIVALS: readonly CloudArrival\[\] = \["merged", "welcome", "shredded"\];/, "only arrivals that follow a reload are carried");
  assert.match(shellAppSource(), /onCloudArrival\(\(arrival\) => openCard\("back", arrival\)\)/);
  assert.match(source("app/platform/save-manifest.ts"), /"cloud-arrival"/);
});

test("'Load this save?' takes focus within the same save sheet and hands it back on Cancel", () => {
  const saves = source("app/platform/profile-save.tsx");
  assert.equal(saves.match(/<FileSheet /g)?.length, 1, "only one save dialog can be open");
  assert.match(saves, /title=\{pending \? <span ref=\{confirmTitle\} className="save-confirm-title" tabIndex=\{-1\}>Load this save\?/);
  assert.match(saves, /if \(pending\) confirmTitle\.current\?\.focus\(\);/, "focused when a save is waiting");
  assert.match(saves, /\(sheet === "file" \? fileInput\.current : checkCode\.current\)\?\.focus\(\);/, "the originating field regains focus");
  assert.match(saves, /doneLabel=\{pending \? "Cancel" : "Done"\}/);
  assert.match(source("app/platform/profile-save.css"), /\.save-confirm-title:focus-visible/);
});

test("a link waiting in the inbox survives the card closing: reopening shows Check your inbox, not a fresh send form", () => {
  const reopened = reopenedAction("sent", undefined);
  assert.equal(reopened, "sent");
  assert.equal(officeStep(facts({ action: reopened })), "sent", "the resend wait still applies");
  for (const done of ["senderror", "failed", "merged", "welcome", "delete", "shredded", null]) assert.equal(reopenedAction(done, undefined), null, `${done} starts fresh`);
  assert.equal(reopenedAction("sent", "merged"), "merged", "what the opener asks for comes first");
  assert.equal(reopenedAction("sent", null), null);
});
