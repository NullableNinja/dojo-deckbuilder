// Internal Audit (content/audit-notices.json): when a guard sets something right that a save edit, a clock change or a
// hand-made link tried, it reports the rule here and the shell shows that rule's humorous notice through the page's
// toast event (app/platform/paper-fu-events.ts). A report changes no play: the guard has already refused or corrected
// the attempt; the only thing a notice grants is the title or stamp its copy names, once ever, as a look
// (app/platform/audit-notice.ts fileAuditNotice). Tiny on purpose (Home's first paint): the copy loads only when shown.
import { PAPER_FU_TOAST_EVENT } from "./paper-fu-events.ts";
import { softFailure } from "./soft-failure.ts";

export const AUDIT_RULES = [
  "audit-clock-rollback", "audit-away-clock", "audit-contract-calendar", "audit-launch-paperwork", "audit-ledger-mismatch",
  "audit-hiring-tally", "audit-unfiled-bout", "audit-receipt-replay", "audit-overtime", "audit-seed-rebind", "audit-postcard-forgery",
] as const;
export type AuditRule = (typeof AUDIT_RULES)[number];

/** Shows a rule's notice: in the browser, its toast on the page's toast event once the copy has loaded. */
function showNotice(rule: AuditRule) {
  if (typeof window === "undefined") return;
  void import("./audit-notice.ts").then(({ fileAuditNotice }) => {
    const toast = fileAuditNotice(rule);
    if (toast) window.dispatchEvent(new CustomEvent(PAPER_FU_TOAST_EVENT, { detail: toast }));
  }).catch((error) => softFailure("audit-notice-load", error));
}

let show: (rule: AuditRule) => void = showNotice;
const reported = new Set<AuditRule>();

/** A guard caught `rule`. Each rule shows once a visit. */
export function reportAudit(rule: AuditRule) {
  if (reported.has(rule)) return;
  reported.add(rule);
  show(rule);
}

/** Tests only: forget this visit's reports and see what would be shown. */
export function watchAudit(watcher: (rule: AuditRule) => void) { reported.clear(); show = watcher; }
