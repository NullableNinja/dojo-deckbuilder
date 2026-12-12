// A page hero's intro (the "how it works" paragraph on the hub pages). On phones it shows its first two lines and a
// "How it works" toggle, so the page's first screen goes to the page itself (mobile audit: every hub opened with a
// full screen of intro); on larger screens it is simply the whole paragraph and the toggle is hidden.
import { useId, useState, type ReactNode } from "react";

export function HeroIntro({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return <>
    <p id={id} className={`page-hero-intro${open ? " is-open" : ""}`}>{children}</p>
    <button type="button" className="page-hero-more" aria-expanded={open} aria-controls={id} onClick={() => setOpen((value) => !value)}>{open ? "Show less" : "How it works"}</button>
  </>;
}
