// Dev-only harness (ko-comic-lab.html; never in a build): the three K.O. comic replacements, each driven by a real
// seeded match the engine plays to the end in the browser (app/labs/ko-comic-lab/lab-matches.ts). The sheet stands in for
// the new result page's "K.O. comic" slot. ?concept=card|reel|post ?match=win|loss|auto|story|ladder ?theme ?still=1
import { StrictMode, useMemo } from "react";
import { createRoot } from "react-dom/client";
import { labMatch, SCENARIO_IDS, type ScenarioId } from "./ko-comic-lab/lab-matches.ts";
import { FightCard } from "./ko-comic-lab/fight-card";
import { HighlightReel } from "./ko-comic-lab/highlight-reel";
import { DojoPost } from "./ko-comic-lab/dojo-post";
import "../ui/globals.css";
import "./ko-comic-lab/lab.css";

const params = new URLSearchParams(location.search);
const theme = params.get("theme") === "dark" ? "dark" : "light";
document.documentElement.dataset.theme = theme;
document.documentElement.style.colorScheme = theme;
const concept = (["card", "reel", "post"].includes(params.get("concept") ?? "") ? params.get("concept") : "card") as "card" | "reel" | "post";
const matchId = (SCENARIO_IDS.includes(params.get("match") as ScenarioId) ? params.get("match") : "win") as ScenarioId;
const still = params.get("still") === "1" || matchMedia("(prefers-reduced-motion: reduce)").matches;
const chrome = params.get("chrome") !== "0";
const TITLES = { card: "Fight Card", reel: "Highlight Reel", post: "The Paper-Fu Post" };

function link(next: Record<string, string>) {
  const query = new URLSearchParams(location.search);
  for (const [key, value] of Object.entries(next)) query.set(key, value);
  return `?${query}`;
}

function Lab() {
  const match = useMemo(() => labMatch(matchId), []);
  return <main className="kl-root" data-concept={concept} data-match={matchId} data-seed={match.seed}>
    {chrome && <nav className="kl-bar" aria-label="Lab">
      {(["card", "reel", "post"] as const).map((id) => <a key={id} href={link({ concept: id })} aria-current={id === concept}>{TITLES[id]}</a>)}
      <span>·</span>
      {SCENARIO_IDS.map((id) => <a key={id} href={link({ match: id })} aria-current={id === matchId}>{id}</a>)}
      <span>·</span>
      <a href={link({ theme: theme === "dark" ? "light" : "dark" })}>{theme === "dark" ? "Light" : "Dark"}</a>
      <a href={link({ still: still ? "0" : "1" })}>{still ? "Motion" : "Still"}</a>
    </nav>}
    <div className="kl-sheet" role="dialog" aria-modal="true" aria-labelledby="kl-title">
      <header className="kl-sheet-head"><h1 id="kl-title">{concept === "post" ? "Match report" : concept === "reel" ? "Highlights" : "The K.O."}</h1><button type="button" className="kl-close" aria-label="Back to the result">×</button></header>
      {concept === "card" && <FightCard match={match} still={still} />}
      {concept === "reel" && <HighlightReel match={match} still={still} startBeat={Number(params.get("beat") ?? -1)} />}
      {concept === "post" && <DojoPost match={match} still={still} />}
    </div>
  </main>;
}

createRoot(document.getElementById("ko-comic-lab")!).render(<StrictMode><Lab /></StrictMode>);
