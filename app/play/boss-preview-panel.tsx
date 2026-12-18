// "Try the new Bosses (preview)": Boss Blitz's Preview tab (app/play/play-setup-series.tsx), the way to play Bosses V3
// (docs/bosses-v3.md) before it is live. It deals a seeded random V3 ladder (app/play/boss-rules.ts), at Standard or
// Master, for the player's chosen team. The match is the `boss-preview` event (app/result/match-events.ts): off the
// clock, no Merit, no Case progress. Lazy-loaded.
import { useState } from "react";
import cardsJson from "../data/cards.json";
import runtime from "../../content/editions/second-printing/runtime.json";
import { rosterSummaryV3 } from "../../engine/bosses/v3/content.mjs";
import { CASE_FILES } from "./case-files.ts";
import { BossRunBrief } from "./boss-run-brief";
import { previewBossRules, redrawPreviewSeed } from "./boss-rules.ts";
import { OFFERS_AUTO } from "./launch-queue.ts";
import { matchTable } from "../result/match-edition";
import { newSeed } from "../mat/engine-session.ts";
import { useDrawnOnce } from "../platform/use-drawn-once.ts";
import { openActivityBout } from "../today/event-handoff.ts";
import "./cases.css";

type Card = { catalogId: string; name: string; cardType: string };
const FIGHTERS = (cardsJson as unknown as { cards: Card[] }).cards.filter((card) => card.cardType === "Character").sort((a, b) => a.name.localeCompare(b.name));
const NAMES = new Map((runtime.cards as { catalogId: string; name: string }[]).map((card) => [card.catalogId, card.name]));
const STAGES = ["Rival", "Mini-Boss", "Final Boss"];
const TIERS = [{ id: "standard", label: "Standard" }, { id: "master", label: "Master" }] as const;
type Tier = (typeof TIERS)[number]["id"];
const shortName = (name = "") => name.split(/[,:]/)[0];
const profilesOf = (seed: number) => (previewBossRules(seed).bossEncounters as { profile: string }[]).map((encounter) => encounter.profile);

function launchPreview(seed: number, tier: Tier, team: string[]) {
  openActivityBout({ mode: "dojo-drama", fighterId: team[0], opponentId: team[0], team, table: matchTable("case", { tempo: true, locations: false, balancedMarket: true }, "dojo-drama"), difficulty: "certified", event: { kind: "boss-preview", id: `v3-${tier}` }, ...previewBossRules(seed, tier), seed, auto: OFFERS_AUTO });
}

/** The preview's first ladder is drawn once the panel is on the page, never while it renders (app/platform/use-drawn-once.ts). */
export default function BossPreviewPanel() {
  const firstSeed = useDrawnOnce(newSeed);
  return firstSeed === null ? null : <PreviewLadder firstSeed={firstSeed} />;
}

function PreviewLadder({ firstSeed }: { firstSeed: number }) {
  const [team, setTeam] = useState<string[]>([...CASE_FILES[0].team]);
  const [seed, setSeed] = useState(firstSeed);
  const [tier, setTier] = useState<Tier>("standard");
  const [drawn, setDrawn] = useState("");
  const profiles = profilesOf(seed);
  const redraw = () => {
    const next = redrawPreviewSeed(seed);
    setSeed(next);
    setDrawn(`New ladder: ${profilesOf(next).map((id) => shortName(NAMES.get(id))).join(", ")}.`);
  };
  return <section className="case-briefing boss-preview" aria-labelledby="boss-preview-title">
    <span className="case-stamp" aria-hidden="true">PREVIEW</span>
    <span className="eyebrow">Boss Blitz · Boss rules preview</span>
    <h3 id="boss-preview-title" className="case-title">Try the new Bosses (preview)</h3>
    <p>Each Boss posts its whole next turn on a memo, with the answer beside it. Answer enough and it gets Flustered and loses a turn. This ladder is a preview: it plays off the clock (no Merit, no Case progress), and your own Boss Blitz is unchanged.</p>
    <fieldset className="boss-preview-ladders"><legend>Tier</legend>{TIERS.map((entry) => <label key={entry.id}><input type="radio" name="boss-preview-tier" value={entry.id} checked={entry.id === tier} onChange={() => setTier(entry.id)} /><span>{entry.label}</span></label>)}</fieldset>
    <BossRunBrief style="preview" names={profiles.map((id) => shortName(NAMES.get(id)))} />
    <ol className="boss-preview-lineup">
      {profiles.map((id, index) => <li key={`${index}:${id}`}><small>{STAGES[index]}</small><b>{shortName(NAMES.get(id))}</b><span>{rosterSummaryV3(id)}</span></li>)}
    </ol>
    <button type="button" className="button ghost boss-preview-redraw" onClick={redraw}>Draw another ladder</button>
    <p className="sr-only" role="status" aria-live="polite">{drawn}</p>
    <fieldset className="case-team"><legend>Your team</legend>{team.map((id, index) => <label key={index}><span>Fighter {index + 1}</span><select value={id} onChange={(event) => setTeam(team.map((entry, at) => at === index ? event.target.value : entry))}>{FIGHTERS.map((fighter) => <option key={fighter.catalogId} value={fighter.catalogId} disabled={team.includes(fighter.catalogId) && fighter.catalogId !== id}>{fighter.name}</option>)}</select></label>)}</fieldset>
    <button type="button" className="bout-fight pf-pinned-cta" onClick={() => launchPreview(seed, tier, team)}>Try the new Bosses (preview) <span aria-hidden="true">→</span></button>
  </section>;
}
