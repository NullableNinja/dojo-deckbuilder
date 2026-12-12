// Dev-only harness (ideas-lab.html; never in a build): ten clickable prototypes for backlog item 2, one per idea in
// app/ideas-lab/ideas.ts. Each prototype plays real seeded engine bouts through app/ideas-lab/engine-bouts.ts and only
// reads what the engine did. ?idea=<id> ?theme=light|dark ?still=1
import { StrictMode, lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { IDEAS, ideaById, type IdeaId } from "./ideas-lab/ideas.ts";
import "./globals.css";
import "./ideas-lab/lab.css";

const params = new URLSearchParams(location.search);
const theme = params.get("theme") === "dark" ? "dark" : "light";
document.documentElement.dataset.theme = theme;
document.documentElement.style.colorScheme = theme;
const still = params.get("still") === "1" || matchMedia("(prefers-reduced-motion: reduce)").matches;
document.documentElement.dataset.still = still ? "1" : "0";
const idea = ideaById(params.get("idea"));

const PROTOTYPES: Record<IdeaId, ReturnType<typeof lazy>> = {
  hiring: lazy(() => import("./ideas-lab/hiring-round.tsx")),
  redo: lazy(() => import("./ideas-lab/redo-meeting.tsx")),
  numbers: lazy(() => import("./ideas-lab/hit-numbers.tsx")),
  pool: lazy(() => import("./ideas-lab/office-pool.tsx")),
  escalate: lazy(() => import("./ideas-lab/escalate.tsx")),
  "lost-found": lazy(() => import("./ideas-lab/lost-found.tsx")),
  "temp-agency": lazy(() => import("./ideas-lab/temp-agency.tsx")),
  "exit-interview": lazy(() => import("./ideas-lab/exit-interview.tsx")),
  rivalry: lazy(() => import("./ideas-lab/rivalry.tsx")),
  "pay-grades": lazy(() => import("./ideas-lab/pay-grades.tsx")),
};

function link(next: Record<string, string>) {
  const query = new URLSearchParams(location.search);
  for (const [key, value] of Object.entries(next)) query.set(key, value);
  return `?${query}`;
}

function Lab() {
  const Prototype = PROTOTYPES[idea.id];
  return <div className="il-root">
    <nav className="il-bar" aria-label="Ideas">
      <ol className="il-ideas">
        {IDEAS.map((entry) => <li key={entry.id}><a href={link({ idea: entry.id })} aria-current={entry.id === idea.id ? "page" : undefined}><b>{entry.n}</b> {entry.name}</a></li>)}
      </ol>
      <div className="il-toggles">
        <a href={link({ theme: theme === "dark" ? "light" : "dark" })}>{theme === "dark" ? "Light" : "Dark"}</a>
        <a href={link({ still: still ? "0" : "1" })}>{still ? "Motion" : "Still"}</a>
      </div>
    </nav>
    <header className="il-pitch">
      <p className="il-kicker">Idea {idea.n} of 10 · {idea.category} · size {idea.size}</p>
      <h1>{idea.name}</h1>
      <p className="il-line">{idea.pitch}</p>
      <details className="il-more">
        <summary>Where it comes from</summary>
        <p><b>Inspiration.</b> {idea.inspiration}</p>
        <p><b>Why it works.</b> {idea.mechanism}</p>
        <p><b>Our systems.</b> {idea.systems}</p>
        <p><b>This prototype.</b> {idea.prototype}</p>
      </details>
    </header>
    <main className="il-phone" data-idea={idea.id}>
      <Suspense fallback={<p className="il-wait">Dealing…</p>}><Prototype /></Suspense>
    </main>
  </div>;
}

// A2 (judge review): when the control that was clicked unmounts, focus would fall to the page. Move it to the newest
// thing to read instead: an element marked data-focus (an offer), else the last sheet's heading.
document.addEventListener("click", () => setTimeout(() => {
  if (document.activeElement && document.activeElement !== document.body) return;
  const target = document.querySelector<HTMLElement>(".il-phone [data-focus]") ?? [...document.querySelectorAll<HTMLElement>(".il-phone .il-sheet h2")].at(-1);
  if (!target) return;
  if (!target.hasAttribute("tabindex")) target.tabIndex = -1;
  target.focus();
}, 60));

createRoot(document.getElementById("ideas-lab")!).render(<StrictMode><Lab /></StrictMode>);
