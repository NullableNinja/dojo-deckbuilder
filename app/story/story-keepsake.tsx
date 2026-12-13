// The Keepsake pick on a won chapter's receipt (framework §6.3, SM2-154): of the run's last Desk Items and the cards it
// added, the arc offers a few (engine/story/saga.mjs keepsakeOffer); one Desk Item becomes the Keepsake and one card is
// kept, and the arc's next chapter starts with both. Each pick is saved on the Saga at once (chooseKeepsake); none is a
// choice too.
import { useId } from "react";
import { sagaNames } from "./story-assets";
import { deskItemView, type RunEnv } from "./story-view.ts";

type KeepsakeOffer = { deskItems: string[]; cards: string[] };
type KeepsakePick = { keepsake: string | null; card: string | null };

function PickGroup({ legend, ids, name, description, picked, onPick }: { legend: string; ids: string[]; name: (id: string) => string; description?: (id: string) => string; picked: string | null; onPick: (id: string | null) => void }) {
  const group = useId();
  return <fieldset className="saga-keep-group">
    <legend>{legend}</legend>
    {[...ids, null].map((id) => <label key={id ?? "none"} className={`saga-keep-option${picked === id ? " is-picked" : ""}`}>
      <input type="radio" name={group} checked={picked === id} onChange={() => onPick(id)} />
      <span>{id ? name(id) : "None"}{id && description && <small> · {description(id)}</small>}</span>
    </label>)}
  </fieldset>;
}

export function KeepsakePicker({ env, offer, chosen, nextChapter, onChoose }: { env: RunEnv; offer: KeepsakeOffer; chosen: KeepsakePick; nextChapter: string; onChoose: (pick: KeepsakePick) => void }) {
  if (!offer.deskItems.length && !offer.cards.length) return null;
  const deskItemName = (id: string) => env.pkg.deskItems.get(id)?.name ?? id;
  const carried = [chosen.keepsake ? deskItemName(chosen.keepsake) : "", chosen.card ? sagaNames.card(chosen.card) : ""].filter(Boolean);
  return <section className="saga-keepsake" aria-label={`Carry into ${nextChapter}`}>
    <span className="saga-eyebrow">Carry into {nextChapter}</span>
    {offer.deskItems.length > 0 && <PickGroup legend="Keepsake (a Desk Item)" ids={offer.deskItems} name={deskItemName} description={(id) => deskItemView(env, id, sagaNames).effects.join(" · ")} picked={chosen.keepsake} onPick={(keepsake) => onChoose({ ...chosen, keepsake })} />}
    {offer.cards.length > 0 && <PickGroup legend="One card to keep" ids={offer.cards} name={sagaNames.card} picked={chosen.card} onPick={(card) => onChoose({ ...chosen, card })} />}
    <p className="saga-keep-saved" role="status">{carried.length ? `Saved: ${carried.join(" and ")} carr${carried.length === 1 ? "ies" : "y"} into ${nextChapter}.` : `Nothing carries into ${nextChapter} yet.`}</p>
  </section>;
}
