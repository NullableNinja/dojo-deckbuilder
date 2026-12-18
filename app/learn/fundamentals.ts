// The Fundamentals (owner decision 158; content/fundamentals.json): the Dummy prologue, then Alice, Bob and Formless as
// examiners. Each exam is a Quick Duel against an exam-only fighter: plain stats, no powers, never in the catalog
// (it rides in the session setup as `characterCards`, so saves and replays rebuild it). Exams open in order; the
// linked Kata Problems are recommended practice, never gates, from the set of the printing the exam is dealt in.
// Pure bookkeeping plus a small local store.
import config from "../../content/fundamentals.json" with { type: "json" };
// The collectible list's names only (a generated slice, scripts/lib/shell-slices.mjs): this module rides with the mat.
import secondPrintingCollectible from "../data/collectible-names.json" with { type: "json" };
import type { EngineCard } from "../mat/clash-engine.ts";
import { plainFighterCard } from "../mat/plain-fighter.ts";
import type { Edition } from "../play/editions.ts";
import { kataProblemById, type KataProblem } from "./kata-catalog.ts";

export type Examiner = (typeof config.examiners)[number];
export const FUNDAMENTALS = config;
export const EXAMINERS = config.examiners as Examiner[];

const examinerCardId = (examiner: Examiner) => `EXAM-${examiner.actor.toUpperCase()}`;
/** The exam-only fighter for an examiner: their name, the exam's stats, and no rules text, so no powers. */
export function examinerCard(examiner: Examiner): EngineCard {
  return plainFighterCard({ catalogId: examinerCardId(examiner), name: examiner.name, flavor: examiner.bio, hp: examiner.hp, stats: examiner.stats, lineage: "The Fundamentals" });
}

// ---------- Practice: the Kata Problems an examiner recommends, in the printing the exam is dealt in ----------

/** A card to study in the Card Library, by catalog ID and its name there. */
export type Technique = { catalogId: string; name: string };
/** The Card Library's names by catalog ID (exams are dealt in the cards the Library shows). */
const CARD_NAMES = new Map((secondPrintingCollectible as unknown as { cards: { sourceCatalogId: string; name: string }[] }).cards.map((card) => [card.sourceCatalogId, card.name]));
const isStarter = (catalogId: string) => catalogId.startsWith("DDB-STA-");

/** The Kata Problems an examiner recommends from the set of this printing (practice, never a gate). */
export function practiceFor(examiner: Examiner, edition: Edition): KataProblem[] {
  return examiner.kataIds[edition].map(kataProblemById).filter((problem): problem is KataProblem => problem?.edition === edition);
}

/** The distinct cards (no starters) your side holds in the examiner's practice positions, to study in the Card Library. */
export function techniquesFor(examiner: Examiner, edition: Edition): Technique[] {
  const ids = practiceFor(examiner, edition).flatMap((problem) => {
    const seat = problem.position.seats?.[0];
    return seat ? [...(seat.hand ?? []), ...(seat.deckTop ?? []), ...(seat.equipment ?? [])] : [];
  });
  return [...new Set(ids)].filter((id) => !isStarter(id) && CARD_NAMES.has(id)).map((catalogId) => ({ catalogId, name: CARD_NAMES.get(catalogId)! }));
}

/** The exam's Quick Duel: your fighter against the examiner at the exam's difficulty and HP. */
export function examSetup(examiner: Examiner, fighterId: string, seed: number) {
  const card = examinerCard(examiner);
  return {
    mode: "quick-duel" as const, fighterId, opponentId: card.catalogId, seed, difficulty: examiner.difficulty,
    characterCards: [card], position: { seats: [{}, { maxHp: examiner.hp, hp: examiner.hp }] },
    event: { kind: "exam", id: examiner.id, context: { title: `Exam · ${examiner.name}`, facts: [{ label: "Lesson", value: examiner.lesson }] } },
  };
}

// ---------- Progress (app/learn/fundamentals-progress.ts) ----------
export { emptyFundamentals, fileExam, readFundamentals, type FundamentalsProgress } from "./fundamentals-progress.ts";
import type { FundamentalsProgress } from "./fundamentals-progress.ts";

/** An exam opens once the one before it is passed. */
export const examOpen = (progress: FundamentalsProgress, index: number) => index === 0 || Boolean(progress.passed[EXAMINERS[index - 1].id]);
export const passedCount = (progress: FundamentalsProgress) => EXAMINERS.filter((examiner) => progress.passed[examiner.id]).length;
export const certified = (progress: FundamentalsProgress) => passedCount(progress) === EXAMINERS.length;
export const examinerById = (id: string) => EXAMINERS.find((examiner) => examiner.id === id) ?? null;
