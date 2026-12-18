// Which collection a match uses: My Collection (eligible matches pay) or Open Dojo (every card on loan), with a link to
// change it in Settings. CollectionMode is the line on Learn and the Play desk; CollectionRow is the same choice as the
// phone ticket's fourth row (W2-11), its link named for where it goes.
import { collectionActive } from "../career/career";
import { useCareer } from "../career/use-career";
import { serializeRoute } from "../shell/routing";
import "./collection-mode.css";

export function CollectionMode() {
  const career = useCareer();
  const collection = collectionActive(career);
  return <div className="play-collection-mode">
    <p><b>{collection ? "My Collection" : "Open Dojo"}</b><span>{collection ? "Eligible matches can earn Merit and tickets." : "All cards on loan. Ordinary matches earn nothing."}</span></p>
    {career.status === "career" && <a href={serializeRoute({ page: "settings", tab: "play", setting: "collection" })} aria-label="Change collection rules">Change</a>}
  </div>;
}

/** The phone ticket's Cards row: which collection the match uses and what it earns; "Settings ›" goes to change it. */
export function CollectionRow() {
  const career = useCareer();
  const collection = collectionActive(career);
  const value = collection ? "My Collection (earns Merit)" : "Open Dojo (earns nothing)";
  if (career.status !== "career") return <p className="play-phone-row is-static"><span className="play-phone-label">Cards</span><b>{value}</b></p>;
  return <a className="play-phone-row" href={serializeRoute({ page: "settings", tab: "play", setting: "collection" })} aria-label={`Cards: ${value}. Change in Settings`}>
    <span className="play-phone-label">Cards</span><b>{value}</b><span className="play-phone-row__change" aria-hidden="true">Settings <span aria-hidden="true">›</span></span>
  </a>;
}
