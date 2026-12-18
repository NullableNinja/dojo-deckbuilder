// Hit Your Numbers on Today (docs/cleanup/plan.md §2.7 idea 3): Quota as a Job Board contract kind. (Its weekly Contract
// of the Day format is now the Daily Bout's "hit-your-numbers" challenge, content/daily-bout.json.) It only chooses the
// table: the bout is played at a Quota table (the house rule quota, engine/table-rules/quota.mjs) on the same quota
// tables (content/scoring.json quota), and its
// quarters are paid by the bout's own payroll line (content/packs.json earnRules.ideas quota). The settings live in
// content/job-board.json `quota`. Framework-free, so Node tests read it.
import config from "../../content/job-board.json" with { type: "json" };
import { QUOTA_RULE_ID } from "../../engine/table-rules/quota.mjs";

type QuotaConfig = { label: string; houseRules: string[] };
const QUOTA = config.quota as QuotaConfig;

const QUOTA_KIND = QUOTA_RULE_ID;
export const QUOTA_LABEL = QUOTA.label;

/** A Job Board contract's kind ("quota"), or undefined for an ordinary one. */
type Kinded = { kind?: string };
export const isQuotaContract = (contract: Kinded) => contract.kind === QUOTA_KIND;

/** The house rules a contract's table plays: a quota contract's are the Quota table's, any other's none. */
export const contractHouseRules = (contract: Kinded): string[] => (isQuotaContract(contract) ? [...QUOTA.houseRules] : []);

/** One line on how a Quota table plays; a contract's terms add QUOTA_JOB. */
const QUOTA_TERMS = "Every two rounds is a quarter: hit your numbers each quarter and pick a Perk between them.";
export const QUOTA_JOB = `${QUOTA_TERMS} Win to finish the job.`;
