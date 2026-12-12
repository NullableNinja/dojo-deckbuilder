// The ownership marks on a Collection or Card Library tile (docs/collection-packs-plan.md, section 4): a red FILED
// rubber stamp on a card you own, a manila "Unfiled" tab on one you do not. Issued and loaned cards carry no mark.
// The tile itself takes `ownershipClass(look)`, which mutes an unfiled card's art (never its text) and drops its shadow.
import type { OwnershipLook } from "./collection";
import "./ownership-look.css";

export const ownershipClass = (look: OwnershipLook) => `ownership is-${look}`;

/** The words a screen reader hears for the look, to add to the tile's label. */
export function ownershipLabel(look: OwnershipLook, seriesName?: string) {
  if (look === "filed") return "Filed.";
  if (look === "unfiled") return seriesName ? `Not filed yet: ${seriesName} series.` : "Not filed yet.";
  return "";
}

export function OwnershipMark({ look, seriesName }: { look: OwnershipLook; seriesName?: string }) {
  if (look === "filed") return <span className="ownership-stamp" aria-hidden="true">Filed</span>;
  if (look === "unfiled") return <span className="ownership-tab" aria-hidden="true" title={seriesName ? `${seriesName} series` : undefined}>Unfiled</span>;
  return null;
}
