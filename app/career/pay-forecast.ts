// Pay forecasts: what the reward door's own economy would pay, written nowhere (the Ladder's bout-button pay chips and
// the Job Board's contract fees). They are previews, never grants: only careerStore files pay. A forecast that must
// equal one exact filing (the Ladder reel's "+N Merit" stamp) uses careerStore.forecastResult instead, which runs the
// door's own gates (no career, off the clock, already paid, the filing day).
import { economy, type CareerState, type MatchReceipt, type Payroll } from "./career.ts";

export const forecastMatchPay = (state: CareerState, receipt: MatchReceipt): Payroll => economy.applyMatchResult(state, receipt).payroll;
export const forecastContractPay = (state: CareerState, request: Parameters<typeof economy.applyJobBoard>[1]): Payroll => economy.applyJobBoard(state, request).payroll;
