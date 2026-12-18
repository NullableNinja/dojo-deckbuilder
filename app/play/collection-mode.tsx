// The line on Play and Learn that says which collection a match uses: My Collection (eligible matches pay) or Open
// Dojo (every card on loan), with a link to change it in Settings.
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
