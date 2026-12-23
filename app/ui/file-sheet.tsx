// "Open the file": the one door from a summary to its detail (docs/design/pages/design.md §3). On a phone, a sheet of
// paper that slides up over the page and stops short of the top (86dvh), so the page you came from stays in sight;
// on wider screens, a centred dialog. Built on the native <dialog> through app/ui/modal-dialog.ts, which brings Escape
// and the old-phone fallback; this adds Tab wrapping inside the sheet (a modal dialog alone lets Tab out to the page
// or the browser: app/ui/focus-trap.ts), the scrim tap, the 44px ✕ and focus returned to whatever opened it.
//
// It renders into document.body, outside any paged panel, and is marked data-pager-ignore: a swipe inside a sheet
// scrolls the sheet and never turns the folder behind it (React still bubbles the sheet's pointer events through
// the panel; app/ui/page-tabs.tsx ignores gestures that start outside its own panel). A sheet never opens a sheet.
import { useEffect, useId, useRef, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { useModalDialog } from "./modal-dialog";
import { trapTab } from "./focus-trap";
import { useBackCloses } from "../shell/use-back-closes";
import "./file-sheet.css";

type FileSheetProps = {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  /** The small mono line above the title ("Field Manual · Rewards"). */
  eyebrow?: ReactNode;
  /** The primary action row at the foot ("Play as Auntie Parry", "Copy link"); a Close button is added after it. */
  foot?: ReactNode;
  /** The closing button at the foot: "Done" in ghost ink by default; a sheet whose only job is to be read can make
   *  it the primary action ("Got it"). */
  doneLabel?: string;
  donePrimary?: boolean;
  className?: string;
  /** Back closes the sheet (it holds one history entry while open). False when the address itself opened it. */
  backCloses?: boolean;
  /** The control focus goes back to on close, brought into view, when it is not what had focus when the sheet opened
   *  (a sheet an address opened: nothing on the page opened it). */
  returnFocus?: RefObject<HTMLElement | null>;
  children: ReactNode;
};

export function FileSheet({ open, onClose, title, eyebrow, foot, doneLabel = "Done", donePrimary = false, className = "", backCloses = true, returnFocus, children }: FileSheetProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useBackCloses(`file-sheet:${titleId}`, open && backCloses, onClose);
  const opener = useRef<HTMLElement | null>(null);
  if (open && !opener.current && typeof document !== "undefined") opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  useModalDialog(ref, open);
  // Focus goes back to the control that opened the sheet, however it closed (✕, Escape, the scrim, a link inside).
  const wasOpen = useRef(false);
  useEffect(() => {
    if (open) { wasOpen.current = true; return; }
    if (!wasOpen.current) return; // closed from the start: nothing to give focus back to
    wasOpen.current = false;
    const back = returnFocus?.current ?? opener.current;
    opener.current = null;
    if (!back?.isConnected) return;
    back.focus({ preventScroll: true });
    if (returnFocus?.current) back.scrollIntoView({ block: "center" });
  }, [open, returnFocus]);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const cancel = (event: Event) => { event.preventDefault(); onClose(); };
    dialog.addEventListener("cancel", cancel);
    return () => dialog.removeEventListener("cancel", cancel);
  }, [onClose]);
  if (typeof document === "undefined") return null;
  return createPortal(<dialog ref={ref} className={`file-sheet${className ? ` ${className}` : ""}`} role="dialog" aria-modal={open ? "true" : undefined} aria-labelledby={titleId} data-pager-ignore=""
    onClick={(event) => { if (event.target === event.currentTarget) onClose(); }} onKeyDown={(event) => trapTab(event, ref.current)}>
    {open && <>
      <header className="file-sheet-head">
        <div className="file-sheet-title">{eyebrow && <span className="file-sheet-eyebrow">{eyebrow}</span>}<h2 id={titleId}>{title}</h2></div>
        <button type="button" className="file-sheet-close" onClick={onClose} aria-label="Close"><span aria-hidden="true">✕</span></button>
      </header>
      <div className="file-sheet-body">{children}</div>
      <footer className="file-sheet-foot">{foot}<button type="button" className={`button ${donePrimary ? "primary" : "ghost"}`} onClick={onClose}>{doneLabel}</button></footer>
    </>}
  </dialog>, document.body);
}

/** The dashed "Open the file ›" row that opens a sheet: the summary's one door to its detail. */
export function OpenTheFile({ children, note, onOpen }: { children: ReactNode; note?: ReactNode; onOpen: () => void }) {
  return <button type="button" className="open-the-file" onClick={onOpen} aria-haspopup="dialog"><span><b>{children}</b>{note && <small>{note}</small>}</span><i aria-hidden="true">›</i></button>;
}
