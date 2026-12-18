// The notice for an Internal Audit rule (content/audit-notices.json), as a toast. Each rule has three variants; the day
// picks one, so the same day always reads the same and the copy rotates over days. A rule's notice may name a title or
// a stamp (the same one in every variant): filing the notice grants it, once ever, as a look only (the lead's decision
// on SR-22). Its name lives in the catalog (content/cosmetics.json). Loaded only when a notice shows.
import notices from "../../content/audit-notices.json" with { type: "json" };
import catalog from "../../content/cosmetics.json" with { type: "json" };
import { grantCosmetic } from "../collection/granted-cosmetics.ts";
import type { RecordStore } from "./save-record.ts";
import type { ToastInput } from "../ui/paper-toast-context.ts";
import type { AuditRule } from "./internal-audit.ts";
import { localDayNumber } from "../today/local-day.ts";

type Notice = { id: string; variant: number; tone: "commendation" | "memo"; headline: string; body: string; stamp: string; cosmetic?: { kind: "title" | "stamp"; id: string } };
const ALL = (notices as { notices: Notice[] }).notices;
/** Where each kind of granted item shows, for the line that announces it. */
const KEPT_IN = { title: "Filed to your Wardrobe: the title", stamp: "Stamped on your ID card:" } as const;
const NAMES = new Map<string, string>([...catalog.titles, ...((catalog as { stamps?: { id: string; name: string }[] }).stamps ?? [])].map((item) => [item.id, item.name]));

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

/** The title or stamp a rule's notice names (every variant of a rule names the same one), or null. */
export function auditCosmetic(rule: AuditRule): string | null {
  return ALL.find((notice) => notice.id === rule && notice.cosmetic)?.cosmetic?.id ?? null;
}

/**
 * File a rule's notice: grant the title or stamp it names, once ever, and return its toast. The first notice that
 * grants it says where it went; later ones read as before. `store`: the save store (tests pass an in-memory one).
 */
export function fileAuditNotice(rule: AuditRule, day = localDayNumber(), store?: RecordStore | null): ToastInput | null {
  const toast = auditToast(rule, day);
  const cosmetic = ALL.find((notice) => notice.id === rule && notice.cosmetic)?.cosmetic;
  if (!toast || !cosmetic || !grantCosmetic(cosmetic.id, store)) return toast;
  return { ...toast, message: `${toast.message} ${KEPT_IN[cosmetic.kind]} ${NAMES.get(cosmetic.id) ?? cosmetic.id}.` };
}
