// A Fundamentals exam's launch and the fighter it is taken as, shared by the case file (app/learn/fundamentals-page.tsx)
// and the Learn hub's training path (app/learn/learn-page.tsx), so "Take the exam" is the same fight from either.
import cardsJson from "../data/cards.json";
import { careerStore } from "../career/career";
import { readCollection } from "../collection/collection";
import { withEdition, type Edition } from "../play/editions";
import { newSeed } from "../mat/engine-session";
import { NEEDS_THE_PLAYER } from "../play/launch-queue";
import { openActivityBout } from "../today/event-handoff.ts";
import { saveKey } from "../platform/save-manifest";
import { tryWrite, visitStorage } from "../platform/save-store";
import { examSetup, type Examiner } from "./fundamentals";

export type ExamFighter = { catalogId: string; name: string; cardType: string; stats?: { DEF?: string; Speed?: string } };
const CARDS = (cardsJson as unknown as { cards: ExamFighter[] }).cards;
// Exams are dealt with Locations off (a plain table for learning), in the printing the edition policy names.
const EXAM_TABLE = { tempo: true, locations: false, balancedMarket: true, houseRules: [] as string[] };
const FIGHTER_KEY = saveKey("fundamentals-exam-fighter");

/** The fighters this career can take an exam as, and the recommended one (the sturdiest: highest DEF). */
export function examRoster() {
  const owns = readCollection("career", careerStore.get()).owns;
  const roster = CARDS.filter((card) => card.cardType === "Character" && owns(card.catalogId));
  const recommended = [...roster].sort((left, right) => (Number(right.stats?.DEF) || 0) - (Number(left.stats?.DEF) || 0))[0];
  return { roster, recommended };
}

/** The fighter the exams are taken as: the one last picked on this visit, else the recommended one. */
export function examFighterId({ roster, recommended }: ReturnType<typeof examRoster>) {
  const saved = visitStorage.getItem(FIGHTER_KEY);
  return roster.find((card) => card.catalogId === saved)?.catalogId ?? recommended?.catalogId ?? "";
}

/** Remember the picked fighter for this visit. The exam stays playable with storage blocked. */
export const rememberExamFighter = (id: string) => { tryWrite(visitStorage, FIGHTER_KEY, id); };

export function launchExam(examiner: Examiner, fighterId: string, edition: Edition) {
  const setup = examSetup(examiner, fighterId, newSeed());
  openActivityBout({ ...setup, table: withEdition(EXAM_TABLE, edition), auto: NEEDS_THE_PLAYER });
}
