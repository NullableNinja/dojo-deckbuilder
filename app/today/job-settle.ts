// Settles a won Job Board contract, fought or dispatched: files the completion, pays the fee (once per contract per
// day; part of it when dispatched), and a punch card's prize when this contract fills one. Framework-free.
import { careerStore, type Payroll } from "../career/career.ts";
import { fileCompletion, type Contract } from "./job-board.ts";
import { jobsForClient, tallyJobs, TRUST_JOBS } from "./job-progress.ts";

export type Settled = { payroll: Payroll | null; punch: Payroll | null; punches: number; filledCard: number; trustedNow: boolean };
export const unsettled = (): Settled => ({ payroll: null, punch: null, punches: 0, filledCard: 0, trustedNow: false });

export function settleContract(day: string, contract: Contract, fighters: string[], dispatched = false): Settled {
  const { before, after } = fileCompletion(day, contract, fighters, dispatched);
  const [was, now] = [tallyJobs(before), tallyJobs(after)];
  const career = careerStore.get().status === "career";
  const settled = unsettled();
  if (career) settled.payroll = careerStore.recordContract({ day, contractId: contract.id, tier: contract.tier, ...(dispatched ? { dispatched } : {}) });
  settled.punches = now.punches;
  if (now.cardsFilled > was.cardsFilled) { settled.filledCard = now.cardsFilled; if (career) settled.punch = careerStore.recordPunchCard(now.cardsFilled); }
  settled.trustedNow = jobsForClient(before, contract.client) < TRUST_JOBS && jobsForClient(after, contract.client) >= TRUST_JOBS;
  return settled;
}
