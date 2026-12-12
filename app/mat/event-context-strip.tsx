// A mode's run context on the mat (a Story Mode chapter's run strip): the title, a badge and a few facts, carried as
// plain text on the match's event (app/mat/engine-session.ts EventContext), so the mat shows it without reading the mode
// and a reload mid-bout keeps it. Presentation only.
import type { EventContext } from "./engine-session";
import "./event-context-strip.css";

export function EventContextStrip({ context }: { context: EventContext }) {
  return <aside className="event-context" aria-label={context.title}>
    <p className="event-context-title"><b>{context.title}</b>{context.badge && <span className="event-context-badge">{context.badge}</span>}</p>
    {context.facts.length > 0 && <dl className="event-context-facts">
      {context.facts.map((fact) => <div key={fact.label}><dt>{fact.label}</dt><dd>{fact.value}</dd></div>)}
    </dl>}
  </aside>;
}
