// The #play desk as three steps: 1. how to fight (a board of formats and special matches), 2. who fights,
// 3. match settings. Each step is a section that opens and closes; a sticky ready bar can launch at any time once
// the choices are complete. Presentation only: SetupView (playtest.tsx) owns the choices and starts the match.
import { useEffect, useRef, type ReactNode } from "react";
import { useModeAccess } from "./mode-gate";
import { ModeButton } from "./mode-link";
import { TaskDot } from "../ui/task-dot";
import { useTaskDots } from "../today/use-open-tasks";
import "./play-stepper.css";

/** One step of the desk: a header that names the step and what was chosen, and its body when open. */
export function SetupStep({ number, title, summary, open, onOpen, children, id, optional = false }: { number: number; title: string; summary: string; open: boolean; onOpen: () => void; children: ReactNode; id: string; optional?: boolean }) {
  const ref = useRef<HTMLElement>(null);
  // Scroll only when the step goes from closed to open (never on load, even when effects run twice in development).
  const wasOpen = useRef(open);
  useEffect(() => {
    const opened = open && !wasOpen.current;
    wasOpen.current = open;
    if (!opened) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.motion === "reduced";
    ref.current?.scrollIntoView({ block: "start", behavior: reduce ? "auto" : "smooth" });
  }, [open]);
  return <section ref={ref} className={`play-step${open ? " is-open" : ""}`} aria-labelledby={`${id}-title`}>
    <h2 className="play-step__head" id={`${id}-title`}>
      <button type="button" aria-expanded={open} aria-controls={`${id}-body`} onClick={onOpen}>
        <span className="play-step__number" aria-hidden="true">{number}</span>
        <span className="play-step__title"><small>Step {number} of 3{optional ? " · optional" : ""}</small><b>{title}</b></span>
        <span className="play-step__summary">{summary}</span>
        <span className="play-step__chevron" aria-hidden="true">{open ? "▴" : "Change ▾"}</span>
      </button>
    </h2>
    <div className="play-step__body" id={`${id}-body`} hidden={!open}>{children}</div>
  </section>;
}

export type FormatCard = { id: string; number: string; title: string; players: string; fighters: string; hook: string; art?: string };
export type SpecialCard = { id: string; title: string; kicker: string; hook: string; action: string; onSelect: () => void; badge?: string; group?: "today" | "practice"; place?: string };

/**
 * The four formats in plain words for someone who has never played: what you do, who is on the mat, and the
 * format's own name as a subtitle so the flavour is not lost. Quick Duel comes first and says "Start here".
 */
export const PLAIN: Record<string, { name: string; line: string; who: string; order: number; badge?: string }> = {
  "quick-duel": { name: "Quick Duel", line: "You against the computer, one fighter each. The best place to start.", who: "You vs. 1 computer", order: 0, badge: "Start here" },
  "tag-team": { name: "Tag Team", line: "Bring three fighters and swap between them mid-fight.", who: "Teams of 3", order: 1 },
  "standard-clash": { name: "Free-for-All", line: "Up to six fighters on one mat, everyone for themselves.", who: "You vs. 2 to 5 computers", order: 2 },
  "boss-blitz": { name: "Boss Blitz", line: "Your team of three climbs a ladder of Bosses: Rival, Mini-Boss, Final Boss.", who: "Your team vs. Bosses", order: 3 },
};
export const plainModeName = (id: string, fallback: string) => PLAIN[id]?.name ?? fallback;

/** Step 1: pick a game: the four match formats (Quick Duel marked "Start here"), and a row of links to the other ways to play. */
export function ModeBoard({ formats, value, onChoose, specials }: { formats: FormatCard[]; value: string; onChoose: (id: string) => void; specials: SpecialCard[] }) {
  // A format still closed by Clearance Level arrives with its unlock reveal.
  const access = useModeAccess();
  const closed = (id: string) => access.forPlayCard(id)?.open === false;
  const ordered = formats.filter((format) => !closed(format.id)).sort((a, b) => (PLAIN[a.id]?.order ?? 9) - (PLAIN[b.id]?.order ?? 9));
  const openSpecials = specials.filter((special) => !closed(special.id)), dots = useTaskDots();
  return <div className="play-modes">
    <h3 className="play-modes__group-title" id="play-modes-match">Play a match</h3>
    <div className="play-modes__formats" role="radiogroup" aria-labelledby="play-modes-match">
      {ordered.map((format) => {
        const on = format.id === value;
        const plain = PLAIN[format.id];
        return <button type="button" role="radio" aria-checked={on} key={format.id} className={`play-format-card${on ? " is-on" : ""}`} data-mode={format.id} onClick={() => onChoose(format.id)}>
          <span className="play-format-card__check" aria-hidden="true">{on ? "✓" : ""}</span>
          <span className="play-format-card__text">
            <b>{plain?.name ?? format.title}{plain?.badge && <em className="play-format-card__badge">{plain.badge}</em>}</b>
            <span className="play-format-card__hook">{plain?.line ?? format.hook}</span>
            <span className="play-format-card__facts">{plain?.who ?? format.players}</span>
          </span>
        </button>;
      })}
    </div>
    {/* Everything else lives on its own page: one quiet row of links, so this step is four choices, not eleven. */}
    {openSpecials.length > 0 && <nav className="play-modes__elsewhere" aria-label="Other ways to play">
      <span>Or jump to</span>
      <ul>{openSpecials.map((special) => <li key={special.id}><button type="button" className="text-link" onClick={special.onSelect}>{special.title}{special.badge ? ` · ${special.badge}` : ""}{special.place && <TaskDot className="task-dot--inline" tasks={dots(special.place)} />}</button></li>)}</ul>
    </nav>}
  </div>;
}

/** The sticky bar along the bottom of the desk: what is chosen, and the button that starts the match. */
/** `note`: a line under the summary, such as what a win pays (app/result/win-pay.ts). `teamNote`: a note above the
 * row, such as Boss Blitz's folds-under-pressure line, so it is on screen before the tap. */
export function ReadyBar({ summary, label, disabled, onLaunch, note = null, teamNote }: { summary: string; label: string; disabled: boolean; onLaunch: () => void; note?: string | null; teamNote?: ReactNode }) {
  return <div className="play-ready" role="region" aria-label="Ready to fight">
    {teamNote}
    <p className="play-ready__summary"><span>Ready</span><b>{summary}</b>{note && <small className="play-ready__note">{note}</small>}</p>
    <ModeButton route={{ page: "replay" }} className="text-link play-ready__replays" lockedClassName="play-ready__replays">Your replays</ModeButton>
    <button type="button" className="button primary play-ready__go" disabled={disabled} onClick={onLaunch}>{label} <span aria-hidden="true">→</span></button>
  </div>;
}
