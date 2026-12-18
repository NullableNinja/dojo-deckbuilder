// The notice for an Internal Audit rule (content/audit-notices.json), as a toast. Each rule has three variants; the day
// picks one, so the same day always reads the same and the copy rotates over days. Loaded only when a notice shows.
import notices from "../../content/audit-notices.json" with { type: "json" };
import type { ToastInput } from "../ui/paper-toast-context.ts";
import type { AuditRule } from "./internal-audit.ts";
import { localDayNumber } from "../today/local-day.ts";

type Notice = { id: string; variant: number; tone: "commendation" | "memo"; headline: string; body: string; stamp: string };
const ALL = (notices as { notices: Notice[] }).notices;

/** The variant shown for `rule` on day number `day` (days since 1970), or null for a rule with no copy. */
export function auditNoticeFor(rule: AuditRule, day: number): Notice | null {
  const variants = ALL.filter((notice) => notice.id === rule).sort((a, b) => a.variant - b.variant);
  return variants.length ? variants[((day % variants.length) + variants.length) % variants.length] : null;
}

/**
 * The toast for `rule`: an Internal Audit commendation (or memo), its stamp in the eyebrow. Told like cosmetic news:
 * on a quiet Home, never over a match or a page the player opened for something else, and never pushed out unread.
 */
export function auditToast(rule: AuditRule, day = localDayNumber()): ToastInput | null {
  const notice = auditNoticeFor(rule, day);
  if (!notice) return null;
  return { kind: notice.tone === "memo" ? "note" : "stamp", eyebrow: `Internal Audit · ${notice.stamp}`, title: notice.headline, message: notice.body, duration: 7000, cosmetic: true };
}
