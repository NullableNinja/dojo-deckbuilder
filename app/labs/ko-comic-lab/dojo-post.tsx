// Concept C, "The Paper-Fu Post": the Paper-Fu world reports the fight. A front page with a headline the match earned,
// a press photo of the finishing blow on the fight's own Location, a pull quote in the winner's own voice, a short
// report written from the match's moments and a box score (a real table). By day it is newsprint; by night it is the
// late edition. Nothing moves on it but the photo developing once, so reduced motion loses nothing.
import { CharacterCard } from "../../cards/character-card";
import type { CharacterCardData } from "../../cards/character-card-model.ts";
import { Standee, SheetActions, summaryOf, youWord } from "./parts";
import type { LabMatch } from "./lab-matches.ts";
import "./dojo-post.css";

function report(match: LabMatch): string[] {
  const { hl, fighters } = match;
  const w = hl.winner ?? 0;
  const l = (1 - w) as 0 | 1;
  const W = fighters[w].short;
  const L = fighters[l].short;
  const fin = hl.finisher!;
  const where = match.location ? ` at ${match.location}` : "";
  const lead = `${W} knocked out ${L}${where} in round ${hl.rounds}, finishing with ${match.cardName(fin.card)} for ${fin.damage}. ${W} walked out on ${hl.finish.hp[w]} of ${fighters[w].maxHp} HP.`;
  const middle = hl.moments.filter((moment) => moment.kind !== "finisher").map((moment) => `In round ${moment.round}, ${moment.text}`).join(" ");
  const s = hl.stats;
  const close = `${W} landed ${s.hits[w]} hits for ${s.damage[w]} damage${s.blocks[w] ? ` and blocked ${s.blocks[w]}` : ""}; ${L} landed ${s.hits[l]} for ${s.damage[l]}${s.reversals[l] ? ` with ${s.reversals[l]} reversal${s.reversals[l] > 1 ? "s" : ""}` : ""}.`;
  return [lead, middle, close].filter(Boolean);
}

export function DojoPost({ match, still }: { match: LabMatch; still: boolean }) {
  const { hl, fighters } = match;
  const w = hl.winner ?? 0;
  const fin = hl.finisher!;
  const a = fin.attacker;
  const d = (1 - a) as 0 | 1;
  const strike = fin.zone === "High" ? "strike-high" : fin.zone === "Low" ? "strike-low" : "strike-mid";
  const s = hl.stats;
  const rows = [
    ["Damage dealt", s.damage], ["Hits landed", s.hits], ["Blocks", s.blocks], ["Reversals", s.reversals], ["Biggest hit", s.biggest],
  ] as const;
  return <section className={`dp${still ? " is-still" : ""}`} aria-labelledby="dp-headline">
    <p className="sr-only">{summaryOf(match)}</p>
    <article className="dp-page">
      <header className="dp-mast">
        <span className="dp-mast-side">{match.mode} edition</span>
        <b className="dp-mast-name">The Paper-Fu Post</b>
        <span className="dp-mast-side dp-mast-side--end">Round {hl.rounds} · Final</span>
      </header>
      <p className={`dp-kicker${hl.winner === match.you ? " is-win" : ""}`}>{youWord(match)} · {match.location ?? "The dojo"}</p>
      <h2 id="dp-headline" className="dp-headline">{hl.headline}</h2>
      <p className="dp-deck">{hl.deck}</p>
      <div className="dp-cols">
        <figure className="dp-photo">
          <div className={`dp-photo-frame${match.backdrop ? " has-backdrop" : ""}`} style={match.backdrop ? { ["--dp-backdrop" as string]: `url("${match.backdrop}")` } : undefined}>
            <Standee fighter={fighters[0]} pose={a === 0 ? strike : fin.damage >= 7 ? "heavy-hit" : "hit-reel"} facing="right" className="dp-fig dp-fig--left" />
            <Standee fighter={fighters[1]} pose={a === 1 ? strike : fin.damage >= 7 ? "heavy-hit" : "hit-reel"} facing="left" className="dp-fig dp-fig--right" />
            <span className="dp-photo-stamp" aria-hidden="true">Filed</span>
          </div>
          <figcaption><b>{match.cardName(fin.card)}, −{fin.damage}.</b> {fighters[a].short} catches {fighters[d].short} {fin.zone ? `${fin.zone.toLowerCase()} ` : ""}in round {fin.round}. <i>Photo: Department Film Room.</i></figcaption>
        </figure>
        <aside className="dp-side">
          {match.quotes.winner && <blockquote className="dp-quote"><p>{match.quotes.winner}</p><footer>{fighters[w].short}, after the bout</footer></blockquote>}
          <div className="dp-clip" aria-hidden="true"><CharacterCard fighter={fighters[w].card as unknown as CharacterCardData} stamps={["Winner"]} decorative lazy={false} /></div>
        </aside>
        <div className="dp-body">{report(match).map((text, index) => <p key={index}>{text}</p>)}</div>
        <table className="dp-box">
          <caption>Box score</caption>
          <thead><tr><th scope="col"><span className="sr-only">Stat</span></th><th scope="col">{fighters[0].short}{match.you === 0 ? " (you)" : ""}</th><th scope="col">{fighters[1].short}</th></tr></thead>
          <tbody>
            {rows.map(([label, pair]) => <tr key={label}><th scope="row">{label}</th><td className={pair[0] > pair[1] ? "is-more" : ""}>{pair[0]}</td><td className={pair[1] > pair[0] ? "is-more" : ""}>{pair[1]}</td></tr>)}
            <tr><th scope="row">HP left</th><td>{hl.finish.hp[0]}</td><td>{hl.finish.hp[1]}</td></tr>
            {(s.belts[0] || s.belts[1]) && <tr><th scope="row">Belt</th><td>{s.belts[0] ?? "—"}</td><td>{s.belts[1] ?? "—"}</td></tr>}
          </tbody>
        </table>
      </div>
    </article>
    <SheetActions match={match} shareLabel="Share the front page" />
  </section>;
}
