// The shared paper modal: focus trap, Escape, scroll lock and focus restoration. The "sheet" variant rises from the
// bottom edge on phones (a bottom sheet) and stays a centred modal on wider screens.
import { useEffect, useRef, type ReactNode } from "react";
import { useShellHold } from "../shell/shell-busy-hooks";
import { LAYER, TopLayer } from "../shell/top-layer";

export function DetailModal({ eyebrow, title, children, onClose, accent = "red", variant, closeLabel = "Close details" }: { eyebrow: string; title: string; children: ReactNode; onClose: () => void; accent?: "red" | "green" | "gold"; variant?: "sheet"; closeLabel?: string }) {
  useShellHold("modal");
  const modalRef = useRef<HTMLElement>(null);
  const onCloseRef = useRef(onClose);
  // Where focus was before the modal, read while rendering: by the time an effect runs, the close button's autoFocus
  // has already taken focus, and returning focus there (a removed button) would drop it on the page body.
  const opener = useRef<HTMLElement | null | undefined>(undefined);
  if (opener.current === undefined && typeof document !== "undefined") opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  useEffect(() => { onCloseRef.current = onClose; }, [onClose]);
  useEffect(() => {
    const previouslyFocused = opener.current ?? null;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") { event.preventDefault(); onCloseRef.current(); return; }
      if (event.key !== "Tab") return;
      const focusable = Array.from(modalRef.current?.querySelectorAll<HTMLElement>("button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])") ?? []);
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", close);
    return () => { document.body.style.overflow = previous; window.removeEventListener("keydown", close); previouslyFocused?.focus({ preventScroll: true }); };
  }, []);
  return <TopLayer rank={LAYER.page}><div className={`modal-backdrop${variant ? ` modal-backdrop--${variant}` : ""}`} role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}><article ref={modalRef} className={`detail-modal paper-stack accent-${accent}${variant ? ` detail-modal--${variant}` : ""}`} role="dialog" aria-modal="true" aria-labelledby="detail-modal-title"><i className="modal-burst" aria-hidden="true" /><button autoFocus className="modal-close" onClick={onClose} aria-label={closeLabel}>×</button><span className="eyebrow">{eyebrow}</span><h2 id="detail-modal-title">{title}</h2>{children}</article></div></TopLayer>;
}
