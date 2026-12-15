// The Fundamentals: four examiners in order, each an exam-only fighter with plain stats that plays to a finish.
import test from "node:test";
import assert from "node:assert/strict";
import { EXAMINERS, examinerCard, examOpen, examSetup, practiceFor, techniquesFor } from "../../app/learn/fundamentals.ts";
import { emptyFundamentals } from "../../app/learn/fundamentals-progress.ts";
import { CERTIFICATE, CERTIFICATE_PAGE, exhibitLetter, exhibitState, FILE_PAGES, fileShift, openingPage, sealedUntil, shiftAnnouncement } from "../../app/learn/fundamentals-file.ts";
import { EngineSession } from "../../app/mat/engine-session.ts";
import { ACTOR_POSES, EXAMINER_ACTORS } from "../../app/mat/examiner-actors.ts";
import { existsSync } from "node:fs";
import { KATA_SETS } from "../../app/learn/kata-catalog.ts";
import { editionFor, withSwitch } from "../../app/play/edition-policy.ts";
import { examFeedback } from "../../app/learn/exam-feedback.ts";
import { parseRoute, serializeRoute } from "../../app/shell/routing.ts";

test("a practice return names the exhibit and its recommended Kata", () => {
  const examiner = EXAMINERS[1];
  const problem = practiceFor(examiner, editionFor("exam"))[0];
  const study = { examinerId: examiner.id, problemId: problem.id };
  const route = { page: "fundamentals", study };
  assert.equal(serializeRoute(route), `#fundamentals/${examiner.id}/study/${problem.id}`);
  assert.deepEqual(parseRoute(serializeRoute(route)), route);
  assert.deepEqual(parseRoute(`#fundamentals/${examiner.id}/study`), { page: "fundamentals" });
});

test("training links round-trip to one exercise, its setting sheet, and its briefing topic", () => {
  for (const hash of ["#learn/training-dummy/sp-kata-01", "#settings/play/collection", "#quickstart/combat"]) {
    assert.equal(serializeRoute(parseRoute(hash)), hash);
  }
  assert.deepEqual(parseRoute("#settings/look/collection"), { page: "settings", tab: "look" });
});

test("exam feedback credits the learner's events and resets same-Yell checks when they Hide", () => {
  const bob = EXAMINERS[2];
  const blocked = { type: "attack", attacker: 0, defender: 1, defense: "test-guard", damage: 0 };
  const hit = { type: "attack", attacker: 0, defender: 1, defense: "test-guard", damage: 2 };
  const feedback = (events) => examFeedback(bob, events, 0).map((goal) => [goal.id, goal.demonstrated]);
  assert.deepEqual(feedback([blocked, hit]), [["hit-through-defense", true], ["hit-after-block", true]]);
  assert.deepEqual(feedback([blocked, { type: "hide", player: 0 }, hit]), [["hit-through-defense", true], ["hit-after-block", false]]);
  assert.deepEqual(feedback([{ ...hit, attacker: 1, defender: 0 }]), [["hit-through-defense", false], ["hit-after-block", false]]);
});

test("optional exam objectives link to practice in the examiner's own file", () => {
  for (const examiner of EXAMINERS) {
    const ids = practiceFor(examiner, "second-printing").map((problem) => problem.id);
    assert.ok(examiner.objectives.length > 0);
    for (const goal of examiner.objectives) assert.ok(ids.includes(goal.practice), `${examiner.id}: ${goal.id}`);
  }
});

test("four examiners, in order, each linking existing Kata Problems in each set, and techniques to study", () => {
  assert.deepEqual(EXAMINERS.map((examiner) => examiner.name), ["The Dummy", "Alice", "Bob", "Formless"]);
  for (const set of KATA_SETS) {
    const linked = EXAMINERS.flatMap((examiner) => practiceFor(examiner, set.edition).map((problem) => problem.id));
    assert.deepEqual([...linked].sort(), set.problems.map((problem) => problem.id).sort(), `every ${set.edition} problem is linked once`);
    for (const examiner of EXAMINERS) {
      assert.ok(practiceFor(examiner, set.edition).every((problem) => problem.edition === set.edition), `${examiner.name} links ${set.edition} practice`);
    }
  }
  // Exams are dealt in the cards the Card Library shows, so only that set names techniques to study.
  for (const examiner of EXAMINERS) {
    const techniques = techniquesFor(examiner, "second-printing");
    assert.ok(techniques.length > 0, `${examiner.name} names techniques to study`);
    assert.ok(techniques.every((card) => !card.catalogId.startsWith("DDB-STA-")));
  }
});

test("a Second Printing exam recommends Second Printing practice and links the Second Printing Card Library", () => {
  const examEdition = editionFor("exam", undefined, withSwitch(true));
  assert.equal(examEdition, "second-printing", "with the switch on, exams are dealt in the Second Printing");
  assert.equal(editionFor("exam", undefined, withSwitch(false)), "first-printing", "until then, the First Printing and today's links");
  const formless = EXAMINERS.find((examiner) => examiner.name === "Formless");
  const [technique] = techniquesFor(formless, examEdition);
  assert.equal(serializeRoute({ page: "cards", cardId: technique.catalogId }), `#cards/${technique.catalogId}`, "a technique opens the Card Library's card of that ID");
  assert.ok(practiceFor(formless, examEdition).every((problem) => problem.id.startsWith("sp-kata-")));
});

test("an examiner is a plain fighter: no rules text, its exam's stats", () => {
  const card = examinerCard(EXAMINERS[1]);
  assert.equal(card.name, "Alice");
  assert.equal(card.rulesText, "");
  assert.equal(card.catalogId, "EXAM-ALICE");
});

test("every exam plays to a finish on the engine with the examiner's HP", () => {
  for (const examiner of EXAMINERS) {
    const setup = examSetup(examiner, "DDB-CHR-CORE-001", 7);
    const session = new EngineSession({ mode: "quick-duel", seed: setup.seed, fighters: [setup.fighterId, setup.opponentId], humanSeats: [], rulesVersion: "test", table: { tempo: true, locations: false, balancedMarket: true, houseRules: [] }, difficulty: setup.difficulty, characterCards: setup.characterCards, position: setup.position, event: setup.event });
    assert.equal(session.game.players[1].maxHp, examiner.hp);
    for (let guard = 0; guard < 3000 && session.game.winner === null; guard += 1) session.stepBots(200);
    assert.notEqual(session.game.winner, null, `${examiner.name}'s exam finishes`);
  }
});

test("exams open in order", () => {
  const progress = emptyFundamentals();
  assert.equal(examOpen(progress, 0), true);
  assert.equal(examOpen(progress, 1), false);
  progress.passed[EXAMINERS[0].id] = "2026-12-05";
  assert.equal(examOpen(progress, 1), true);
});

test("each examiner's actor pack has the essential poses the mat maps", () => {
  for (const [, actor] of EXAMINER_ACTORS) {
    for (const file of ["ready", "hit-mid", "fallen", "block-mid"]) {
      assert.ok(ACTOR_POSES[file], `${file} is mapped`);
      assert.ok(existsSync(new URL(`../../app/assets/forge/actors-runtime/${actor}/${file}.webp`, import.meta.url)), `${actor}/${file}`);
    }
  }
});

// ---------- The case file (app/learn/fundamentals-file.ts): which page opens, and the turn after a pass ----------

const passing = (count) => {
  const progress = emptyFundamentals();
  for (const examiner of EXAMINERS.slice(0, count)) progress.passed[examiner.id] = "2026-12-05T10:00:00.000Z";
  return progress;
};
const passedIds = (count) => EXAMINERS.slice(0, count).map((examiner) => examiner.id);

test("the case file has one exhibit per examiner, A to D, then the certificate", () => {
  assert.deepEqual(FILE_PAGES, [...EXAMINERS.map((examiner) => examiner.id), CERTIFICATE]);
  assert.equal(CERTIFICATE_PAGE, 4);
  assert.deepEqual(EXAMINERS.map((_, index) => exhibitLetter(index)), ["A", "B", "C", "D"]);
});

test("the file opens on the first exam not yet passed, and on the certificate once all four are", () => {
  assert.equal(openingPage(passing(0)), 0, "a new recruit opens on The Dummy");
  assert.equal(openingPage(passing(1)), 1, "Alice next");
  assert.equal(openingPage(passing(2)), 2, "Bob next");
  assert.equal(openingPage(passing(3)), 3, "Formless next");
  assert.equal(openingPage(passing(4)), CERTIFICATE_PAGE, "certified: the certificate");
});

test("passed exhibits stay open to review; the next is open; the rest are sealed, not hidden", () => {
  const progress = passing(1);
  assert.deepEqual(FILE_PAGES.map((_, index) => exhibitState(progress, index)), ["passed", "open", "sealed", "sealed", "sealed"]);
  assert.equal(sealedUntil(2), "Sealed until Alice signs off");
  assert.equal(sealedUntil(CERTIFICATE_PAGE), "Sealed until Formless signs off");
  assert.deepEqual(FILE_PAGES.map((_, index) => exhibitState(passing(4), index)), ["passed", "passed", "passed", "passed", "passed"]);
});

test("coming back from a pass, the file turns from that exhibit to the next exam", () => {
  assert.deepEqual(fileShift(passing(2), passedIds(1)), { from: 1, to: 2 }, "passed Alice: turn to Bob");
  assert.equal(shiftAnnouncement(2), "Exhibit C, Bob: next exam");
  assert.deepEqual(fileShift(passing(1), passedIds(0)), { from: 0, to: 1 }, "passed The Dummy: turn to Alice");
});

test("after the last exam, the file turns to the certificate", () => {
  assert.deepEqual(fileShift(passing(4), passedIds(3)), { from: 3, to: CERTIFICATE_PAGE });
  assert.equal(shiftAnnouncement(CERTIFICATE_PAGE), "Certificate: all four exams passed");
});

test("no turn without a new pass, or when the file was not open earlier this visit", () => {
  assert.equal(fileShift(passing(2), passedIds(2)), null, "a retry or a loss: the file stays where it opens");
  assert.equal(fileShift(passing(2), null), null, "first look this visit: it simply opens on the next exam");
  assert.equal(fileShift(passing(0), []), null);
});
