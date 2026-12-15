// "Try the new Bosses (preview)": Boss Blitz's Preview tab (app/play/play-setup-series.tsx), a dev/QA ladder for Boss
// rules revision 2 (docs/boss-encounter-v2.md). It deals the pilot ladder from content/bosses/roster.json with the
// session stamped `bossRevision: 2`; the player's own Boss Blitz and the Case Files are unchanged. The match is the
// `boss-preview` event (app/result/match-events.ts): off the clock, no Merit, no Case progress. Lazy-loaded.
import { useState } from "react";
import cardsJson from "../data/cards.json";
import bossCopy from "../../content/bosses/boss-v2-copy.json";
import { BOSS_LADDERS } from "../../engine/bosses/boss-v2-content.mjs";
import { CASE_FILES } from "./case-files.ts";
import { BossRunBrief } from "./boss-run-brief";
import { OFFERS_AUTO, queueLaunch } from "./launch-queue.ts";
import { matchTable } from "../result/match-edition";
import { newSeed } from "../mat/engine-session.ts";
import { navigate } from "../shell/routing";
import "./cases.css";

type Card = { catalogId: string; name: string; cardType: string };
const FIGHTERS = (cardsJson as unknown as { cards: Card[] }).cards.filter((card) => card.cardType === "Character").sort((a, b) => a.name.localeCompare(b.name));
const COPY = bossCopy as unknown as Record<string, { name: string; signature: string }>;
const STAGES = ["Rival", "Mini-Boss", "Final Boss"];
type Ladder = { id: string; title: string; profiles: string[] };
/** The named preview ladders (content/bosses/roster.json `ladders`): the pilots, then the new Bosses. */
const LADDERS = BOSS_LADDERS as readonly Ladder[];
const shortName = (name = "") => name.split(/[,:]/)[0];

function launchPreview(ladder: Ladder, team: string[]) {
  queueLaunch({ mode: "dojo-drama", fighterId: team[0], opponentId: team[0], team, seed: newSeed(), table: matchTable("case", { tempo: true, locations: false, balancedMarket: true }, "dojo-drama"), difficulty: "certified", event: { kind: "boss-preview", id: ladder.id }, bossProfiles: [...ladder.profiles], bossRevision: 2, auto: OFFERS_AUTO });
  navigate({ page: "playtest" });
}

export default function BossPreviewPanel() {
  const [team, setTeam] = useState<string[]>([...CASE_FILES[0].team]);
  const [ladderId, setLadderId] = useState(LADDERS[0].id);
  const ladder = LADDERS.find((entry) => entry.id === ladderId) ?? LADDERS[0];
  return <section className="case-briefing boss-preview" aria-labelledby="boss-preview-title">
    <span className="case-stamp" aria-hidden="true">PREVIEW</span>
    <span className="eyebrow">Boss Blitz · Boss rules preview</span>
    <h3 id="boss-preview-title" className="case-title">Try the new Bosses (preview)</h3>
    <p>Every Boss turn is announced in full on an Intent memo: the card, its zone, its Power and who it targets. What the memo says is exactly what happens. Some Bosses carry a deadline clock or armor you can target. This ladder is a preview for testing: it plays off the clock (no Merit, no Case progress), and your own Boss Blitz is unchanged.</p>
    {LADDERS.length > 1 && <fieldset className="boss-preview-ladders"><legend>Ladder</legend>{LADDERS.map((entry) => <label key={entry.id}><input type="radio" name="boss-preview-ladder" value={entry.id} checked={entry.id === ladder.id} onChange={() => setLadderId(entry.id)} /><span>{entry.title}</span></label>)}</fieldset>}
    <BossRunBrief style="preview" names={ladder.profiles.map((id) => shortName(COPY[id]?.name))} />
    <ol className="boss-preview-lineup">
      {ladder.profiles.map((id, index) => <li key={id}><small>{STAGES[index]}</small><b>{shortName(COPY[id]?.name)}</b><span>{COPY[id]?.signature}</span></li>)}
    </ol>
    <fieldset className="case-team"><legend>Your team</legend>{team.map((id, index) => <label key={index}><span>Fighter {index + 1}</span><select value={id} onChange={(event) => setTeam(team.map((entry, at) => at === index ? event.target.value : entry))}>{FIGHTERS.map((fighter) => <option key={fighter.catalogId} value={fighter.catalogId} disabled={team.includes(fighter.catalogId) && fighter.catalogId !== id}>{fighter.name}</option>)}</select></label>)}</fieldset>
    <button type="button" className="bout-fight pf-pinned-cta" onClick={() => launchPreview(ladder, team)}>Try the new Bosses (preview) <span aria-hidden="true">→</span></button>
  </section>;
}
