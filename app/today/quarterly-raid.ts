// The Quarterly Review as a weekly raid (docs/quarterly-review-v2.md; content/quarterly-raid.json), dealt only while
// content/quarterly-review.json `raidRevision` is 2. Pure: no React, no storage. Only the review page and its bout code
// import this module, so Home's first paint never carries the raid tables.
//
// A raid is a one-stage Boss Blitz under Boss rules revision 2 (engine/bosses/boss-v2-game.mjs): the week's raid Boss is
// a Boss Profile on the raid's stage, its encounter (with its own core HP) carried in the setup so a save replays the
// fight it was played with. Your fighter leads; the week's seed lends the other two. Nothing here names a Boss or card.
import raidJson from "../../content/quarterly-raid.json" with { type: "json" };
import { seedFromText } from "../ladder/run-seeds.ts";
import { Rng } from "../../engine/rng.mjs";
import { validateEncounterV2 } from "../../engine/bosses/boss-v2-encounter.mjs";
import { validateGamePlan } from "../../engine/bots/difficulty.mjs";
import { mechanicsHandled } from "../../engine/bosses/boss-v2-tally.mjs";
import { fightersIn } from "./quarterly-review.ts";

/** A coaching plan: a game plan's habits for coachedPolicy (engine/bots/difficulty.mjs). */
export type RaidPlan = { id: string; name: string; call: string; habits: Record<string, unknown> };
type Step = Record<string, unknown>;
type Phase = { id: string; name: string; trigger?: Record<string, unknown>; attackBonus?: number; defenseBonus?: number; start?: Step[]; turns: Step[][] };
export type RaidEncounter = { id: string; profile: string; stage: string; hp: number; phases: Phase[] };
export type RaidBoss = { id: string; title: string; briefing: string; encounter: RaidEncounter; phasePlans: RaidPlan[] };
type Raid = { bossRevision: 2; stage: string; teamSize: number; coaching: { firstRound: number; every: number; calls: number }; bosses: RaidBoss[] };

export const RAID = raidJson as unknown as Raid;

const DAY_MS = 86_400_000;
/** Monday of ISO week 1970-W02, the first whole ISO week of 1970: week ordinal 0. */
const EPOCH_MONDAY = Date.UTC(1970, 0, 5);
const WEEK = /^(\d{4})-W(\d{2})$/;

/** The Monday of an ISO week ("2026-W49"), as a UTC timestamp; throws on anything else. */
function mondayOf(week: string) {
  const match = WEEK.exec(week);
  const number = match ? Number(match[2]) : 0;
  if (!match || number < 1 || number > 53) throw new Error(`Not an ISO week: ${week}`);
  const jan4 = Date.UTC(Number(match[1]), 0, 4); // ISO week 1 holds 4 January
  const weekday = new Date(jan4).getUTCDay() || 7;
  return jan4 - (weekday - 1) * DAY_MS + (number - 1) * 7 * DAY_MS;
}

/** Whole weeks from the epoch week to an ISO week: consecutive weeks have consecutive ordinals, across years too. */
export const weekOrdinal = (week: string) => Math.round((mondayOf(week) - EPOCH_MONDAY) / (7 * DAY_MS));

/** A cycle's raw order of the raid Bosses (indices), from the cycle's own seed. */
function rawCycleOrder(cycle: number, count: number) {
  const rng = new Rng(seedFromText(`quarterly-raid:cycle:${cycle}`));
  for (let warm = 0; warm < 3; warm += 1) rng.next();
  return rng.shuffle(Array.from({ length: count }, (_, index) => index));
}

/**
 * The raid Bosses of a cycle of weeks, in order: every Boss once per cycle, seeded by the cycle. When the cycle would
 * open with the Boss the last one closed on, its first two swap (that never moves the last, so no week looks back further).
 */
export function cycleOrder(cycle: number, count = RAID.bosses.length) {
  const order = rawCycleOrder(cycle, count);
  if (count > 2 && order[0] === rawCycleOrder(cycle - 1, count).at(-1)) [order[0], order[1]] = [order[1], order[0]];
  return order;
}

/** The week's raid Boss: its place in its cycle's seeded order (the seeded week index). */
export function raidBossFor(week: string): RaidBoss {
  const count = RAID.bosses.length;
  const ordinal = weekOrdinal(week);
  const cycle = Math.floor(ordinal / count);
  return RAID.bosses[cycleOrder(cycle, count)[ordinal - cycle * count]];
}

/** The week's raid: its Boss, the fight's seed and the loaned crew's draw order, the same for everyone that week. */
export function raidFor(week: string, roster?: Parameters<typeof fightersIn>[1]) {
  const rng = new Rng(seedFromText(`quarterly-raid:${week}`));
  for (let warm = 0; warm < 3; warm += 1) rng.next();
  const crewOrder: string[] = rng.shuffle(fightersIn(week, roster));
  return { week, boss: raidBossFor(week), crewOrder, seed: (rng.next() * 2 ** 31) >>> 0 || 1 };
}

/** Your team for the week: your fighter, then the first fighters of the week's crew order that are not you. */
export const raidTeam = (week: string, fighterId: string, roster?: Parameters<typeof fightersIn>[1]) =>
  [fighterId, ...raidFor(week, roster).crewOrder.filter((id) => id !== fighterId).slice(0, RAID.teamSize - 1)];

/** The Boss Blitz an attempt plays: one stage, the week's Boss Profile and its raid encounter, revision 2. */
export function raidSetup(week: string, fighterId: string) {
  const raid = raidFor(week);
  const team = raidTeam(week, fighterId);
  return {
    mode: "dojo-drama" as const, seed: raid.seed, fighters: [fighterId], rosters: [team], fighterId, team,
    opponentId: raid.boss.encounter.profile, bossProfiles: [raid.boss.encounter.profile], bossStages: [RAID.stage],
    bossRevision: RAID.bossRevision, bossEncounters: [structuredClone(raid.boss.encounter) as unknown as Record<string, unknown>],
    difficulty: "certified", event: { kind: "weekly", id: week }, boss: raid.boss,
  };
}

/** The phase's own coaching plan (one per phase, in phase order). */
export const phasePlan = (boss: RaidBoss, phaseIndex: number): RaidPlan | null => boss.phasePlans[phaseIndex] ?? null;

/** The mechanics handled (parts broken, deadlines pushed back) in a raid's events: the second score. */
export const raidMechanics = (events: { type: string; [key: string]: unknown }[]) => mechanicsHandled(events) as { partsBroken: number; deadlinesPushedBack: number; handled: number; deepestPhase: number };

/**
 * Every reason the raid content cannot be dealt (empty when it can): each encounter valid for revision 2 on the raid's
 * stage with its own HP, one coaching plan per phase with usable habits, plan ids unique (also against `takenPlanIds`,
 * the standing plans), and every Boss a different Profile. `statusRules` is the dealt game's (the status verb reads it).
 */
export function raidProblems(raid: Raid, { statusRules, takenPlanIds = [] }: { statusRules: unknown; takenPlanIds?: string[] }) {
  const problems: string[] = [];
  if (raid.bossRevision !== 2) problems.push("bossRevision must be 2");
  if (!raid.bosses.length) problems.push("at least one raid Boss is required");
  const planIds = new Set(takenPlanIds);
  const profiles = new Set<string>();
  for (const boss of raid.bosses) {
    const { encounter } = boss;
    problems.push(...(validateEncounterV2(encounter, { statusRules }) as string[]).map((error) => `${boss.id}: ${error}`));
    if (encounter.stage !== raid.stage) problems.push(`${boss.id}: its encounter is for ${encounter.stage}, the raid plays ${raid.stage}`);
    if (!Number.isInteger(encounter.hp)) problems.push(`${boss.id}: a raid encounter states its own hp`);
    if (profiles.has(encounter.profile)) problems.push(`${boss.id}: ${encounter.profile} is already a raid Boss`);
    profiles.add(encounter.profile);
    if (boss.phasePlans.length !== encounter.phases.length) problems.push(`${boss.id}: ${boss.phasePlans.length} phase plans for ${encounter.phases.length} phases (one each)`);
    for (const plan of boss.phasePlans) {
      if (planIds.has(plan.id)) problems.push(`${boss.id}: plan id ${plan.id} is taken`);
      planIds.add(plan.id);
      problems.push(...(validateGamePlan(plan.habits) as string[]).map((error) => `${boss.id} ${plan.id}: ${error}`));
    }
  }
  return problems;
}
