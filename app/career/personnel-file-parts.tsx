// Personnel Files: the parts of a file and the cabinet that need nothing else from the page (app/career/personnel-page.tsx):
// the seal rings, one hanging folder, the Files tab's link to the nearest seal, the file's previous/next strip, and the
// file dialog's keyboard handling.
import { useEffect, useMemo, type CSSProperties, type KeyboardEvent } from "react";
import { fighterIllustrationUrl } from "../cards/card-art";
import { replaceRoute } from "../shell/routing";
import { prefersReducedMotion } from "../ui/paper-toast-context";
import { closestToSeal, sealsFor, type FighterRecord, type Personnel } from "./personnel.ts";
import { campaignDone, type LivingSave } from "./living-dojo";

type Fighter = { catalogId: string; name: string };

/** The three mastery seals as rings; a filled ring is earned. */
export function SealRow({ record }: { record: FighterRecord | undefined }) {
  return <ul className="personnel-seals" aria-label="Mastery seals">{sealsFor(record).map((seal) => <li key={seal.id} className={`is-${seal.id}${seal.earned ? " is-earned" : ""}`} title={`${seal.name}: ${seal.need}`}><span aria-hidden="true">{seal.earned ? "★" : ""}</span><span className="sr-only">{seal.name} {seal.earned ? "earned" : `${Math.round(seal.progress * 100)}%`}</span></li>)}</ul>;
}

/** One hanging folder in the cabinet. */
export function PersonnelFolder({ fighter, slot, record, save, lifted, onOpen }: { fighter: Fighter; slot: number; record: FighterRecord | undefined; save: LivingSave; lifted: boolean; onOpen: (id: string, from: HTMLElement) => void }) {
  const won = save.campaigns[fighter.catalogId]?.nodes.length ?? 0;
  const done = campaignDone(save, fighter.catalogId);
  // A hanging folder: the back panel with its tab (tabs staggered left, middle, right like a real drawer), the
  // record sheet with the clipped photo peeking out, and the front panel with its typed label.
  return <button type="button" className={`personnel-folder${record?.matches ? "" : " is-empty"}${lifted ? " is-lifted" : ""}`} style={{ "--tab-slot": slot } as CSSProperties} onClick={(event) => onOpen(fighter.catalogId, event.currentTarget)} aria-haspopup="dialog" aria-label={`${fighter.name}: ${record?.matches ? `${record.wins} wins in ${record.matches} matches` : "no record on file"}. Chapters ${done ? "all won" : `${won} of 3 won`}.`}>
    <span className="personnel-folder-back" aria-hidden="true"><span className="personnel-folder-tab">{fighter.name.split(",")[0]}</span></span>
    <span className="personnel-folder-sheet" aria-hidden="true"><i className="pf-clip" /><img src={fighterIllustrationUrl(fighter)} alt="" loading="lazy" decoding="async" /></span>
    <span className="personnel-folder-front" aria-hidden="true">
      <span className="personnel-folder-label">File {fighter.catalogId.slice(-3)}<span className="personnel-folder-record"> · {record?.matches ? `${record.wins}–${record.matches - record.wins}` : "no record"}</span></span>
      <span className="personnel-folder-foot">{record?.matches ? <SealRow record={record} /> : null}<span className={`personnel-folder-chapters${done ? " is-done" : ""}`}>{done ? "Chapters ✓" : won ? `Chapters ${won}/3` : "No chapters filed"}</span><span className={`personnel-folder-pip${done ? " is-done" : won ? "" : " is-none"}`}>{done ? 3 : won}/3</span></span>
    </span>
  </button>;
}

/**
 * The Files tab's way to the Seals tab's "Closest to the next seal" list (W2-21): the nearest seal, one tap from the
 * drawer instead of a hunt through 41 folders. It turns to Seals, brings the list into view and focuses its heading.
 * Nothing shows while no seal is in progress.
 */
export function ClosestSealLink({ fighters, personnel, onShow }: { fighters: readonly Fighter[]; personnel: Personnel; onShow: () => void }) {
  const nearest = useMemo(() => closestToSeal(personnel, fighters.map((fighter) => fighter.catalogId), 1)[0], [fighters, personnel]);
  if (!nearest) return null;
  const name = fighters.find((fighter) => fighter.catalogId === nearest.id)?.name.split(",")[0];
  const show = () => {
    onShow();
    replaceRoute({ page: "personnel", tab: "seals" });
    window.requestAnimationFrame(() => {
      const heading = document.getElementById("seals-next-title");
      heading?.scrollIntoView({ block: "start", behavior: prefersReducedMotion() ? "auto" : "smooth" });
      heading?.focus({ preventScroll: true });
    });
  };
  return <p className="personnel-seal-link"><button type="button" className="text-link" onClick={show}>Closest to a seal: {name} · {nearest.next.name}<span aria-hidden="true"> ›</span></button></p>;
}

/** Previous and next file in the drawer, the count and the close button. */
export function FileNav({ prev, next, position, total, onOpen, onClose }: { prev: Fighter | null; next: Fighter | null; position: number; total: number; onOpen: (id: string) => void; onClose: () => void }) {
  return <nav className="pf-open-nav" aria-label="Personnel files">
    <button type="button" className="pf-open-step" disabled={!prev} onClick={() => prev && onOpen(prev.catalogId)} aria-label={prev ? `Previous file: ${prev.name}` : "No previous file"}><span aria-hidden="true">←</span><span><small>Previous file</small><b>{prev?.name ?? "First in the drawer"}</b></span></button>
    <span className="pf-open-count">File {position} of {total}</span>
    <button type="button" className="pf-open-step is-next" disabled={!next} onClick={() => next && onOpen(next.catalogId)} aria-label={next ? `Next file: ${next.name}` : "No next file"}><span><small>Next file</small><b>{next?.name ?? "Last in the drawer"}</b></span><span aria-hidden="true">→</span></button>
    <button type="button" className="pf-open-close" onClick={onClose} aria-label="Close the file">×</button>
  </nav>;
}

/** Tab and Shift+Tab stay inside the dialog (a story scene on top keeps its own focus). */
export function trapTab(event: KeyboardEvent, dialog: HTMLDivElement | null) {
  if (event.key !== "Tab" || !dialog) return;
  const focusable = [...dialog.querySelectorAll<HTMLElement>("button:not([disabled]), [href], [tabindex='0']")].filter((element) => element.offsetParent !== null && !element.closest(".story-scene"));
  if (!focusable.length) return;
  const first = focusable[0], last = focusable[focusable.length - 1];
  if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog)) { event.preventDefault(); last.focus(); }
  else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
}

/** Escape works wherever focus is, unless a story scene is playing on top (it handles its own Escape). */
export function useEscapeUnlessScene(close: () => void) {
  useEffect(() => {
    const onEscape = (event: globalThis.KeyboardEvent) => { if (event.key === "Escape" && !document.querySelector(".story-scene") && !event.defaultPrevented) { event.preventDefault(); close(); } };
    window.addEventListener("keydown", onEscape);
    return () => window.removeEventListener("keydown", onEscape);
  }); // eslint-disable-line react-hooks/exhaustive-deps
}
