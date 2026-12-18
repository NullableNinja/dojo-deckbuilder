// The ownership marks on a Collection or Card Library tile (docs/collection-packs-plan.md, section 4): a red COLLECTED
// rubber stamp on a card you own, a manila "Uncollected" tab on one you do not. Issued and loaned cards carry no mark.
// One word for owning a card everywhere players read it: "Collected" (design study W1-29). The looks keep their ids.
// The tile itself takes `ownershipClass(look)`, which mutes an unfiled card's art (never its text) and drops its shadow.
import type { OwnershipLook } from "./collection";
import "./ownership-look.css";

export const ownershipClass = (look: OwnershipLook) => `ownership is-${look}`;

/** The words a screen reader hears for the look, to add to the tile's label. */
export function ownershipLabel(look: OwnershipLook, seriesName?: string) {
  if (look === "filed") return "Collected.";
  if (look === "unfiled") return seriesName ? `Not collected yet: ${seriesName} series.` : "Not collected yet.";
  return "";
}

export function OwnershipMark({ look, seriesName }: { look: OwnershipLook; seriesName?: string }) {
  if (look === "filed") return <span className="ownership-stamp" aria-hidden="true">Collected</span>;
  if (look === "unfiled") return <span className="ownership-tab" aria-hidden="true" title={seriesName ? `${seriesName} series` : undefined}>Uncollected</span>;
  return null;
}
