// The mat's Fight log (the "Department receipt"). It opens only when asked (outside UX review, point 11: it must never
// cover the primary action by itself), takes focus when it opens, closes on Escape or a tap outside, keeps Tab inside,
// and hands focus back to the control that opened it.
import { useEffect, useRef, type ReactNode } from "react";
import { trapTab } from "../ui/focus-trap";
import { useShellHold } from "../shell/shell-busy-hooks";
import { useBackCloses } from "../shell/use-back-closes";

/** `children` are the log's list items (plain lines, or Auto's marked plays). */
type Props = { children: ReactNode; transcript?: ReactNode; onClose: () => void };

export function FightLogDialog({ children, transcript, onClose }: Props) {
  useShellHold("modal");
  useBackCloses("mat-log", true, onClose);
  const sheet = useRef<HTMLElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    close.current?.focus({ preventScroll: true });
    return () => { if (opener?.isConnected) opener.focus({ preventScroll: true }); };
  }, []);
  return <div className="playtest-inspector-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
    <section ref={sheet} className="fight-log-dialog paper-stack" role="dialog" aria-modal="true" aria-labelledby="fight-log-title" tabIndex={-1}
      onKeyDown={(event) => { if (event.key === "Escape") { event.stopPropagation(); onClose(); } else trapTab(event, sheet.current); }}>
      <button ref={close} type="button" className="modal-close" onClick={onClose} aria-label="Close fight log">×</button>
      <span className="eyebrow">Department receipt</span>
      <h2 id="fight-log-title">Fight log</h2>
      <ol>{children}</ol>
      {transcript}
    </section>
  </div>;
}
