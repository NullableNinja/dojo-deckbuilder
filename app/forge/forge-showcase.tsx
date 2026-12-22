// Where the Card Forge is found outside it: the "Your Forge Five" block on Home (after Orientation Day or a first
// match) and the "Forged cards" tile on the Collection page. Both show a small gallery of the player's forged cards
// (the Forge Five first) and lead into the Forge; #forge/binder opens the binder itself. Neither adds a navigation item.
import { useModeAccess } from "../play/mode-gate";
import type { CSSProperties } from "react";
import { CardFace } from "../cards/card-face";
import { faceFor } from "./card-forge";
import { fiveEntries, type BinderEntry } from "./forge-binder";
import { useForgeBinder } from "./forge-binder-store";
import { forgeSlots, nextSlotLine, slotsLine } from "./forge-five";
import { allEditions, fieldStrip } from "./forge-ledger";
import { useForgeLedger } from "./forge-ledger-store";
import { navigate, type SiteRoute } from "../shell/routing";
import { ModeButton } from "../play/mode-link";
import { useCareer } from "../career/use-career";
import "./forge-showcase.css";

const GALLERY_SIZE = 5;
const NO_PICTURES: Record<string, string> = {};
const BINDER_ROUTE: SiteRoute = { page: "forge", screen: "binder" };
const FORGE_ROUTE: SiteRoute = { page: "forge" };
const openBinder = () => navigate(BINDER_ROUTE);
const makeCard = () => navigate(FORGE_ROUTE);

/** The player's forged cards to show off: the Forge Five in slot order, then the newest designs. */
function useShowcase() {
  const binder = useForgeBinder();
  const slots = forgeSlots(useCareer().state);
  const five = fiveEntries(binder, slots.open);
  const others = binder.designs.filter((entry) => !five.includes(entry));
  return { binder, slots, five, shown: [...five, ...others].slice(0, GALLERY_SIZE) };
}

/** A fanned row of forged cards; each opens the binder. Decorative copies of what the text beside it says. */
function ForgeGallery({ entries }: { entries: BinderEntry[] }) {
  if (!entries.length) return <div className="forge-gallery is-empty" aria-hidden="true"><span>Your card here</span></div>;
  return <ul className="forge-gallery" style={{ "--fan": entries.length } as CSSProperties} aria-label="Your forged cards">
    {entries.map((entry, index) => <li key={entry.uid} style={{ "--at": index } as CSSProperties}>
      <button type="button" onClick={openBinder} aria-label={`${entry.design.name}: open your binder`}><CardFace card={faceFor(entry.design, NO_PICTURES)} finish={entry.design.foil ? "foil" : "plain"} size="sm" /></button>
    </li>)}
  </ul>;
}

/** True once Home shows the Forge Five: after Orientation Day, a finished match or a first card. */
export function useForgeFiveShown(oriented: boolean) {
  const { binder } = useShowcase();
  const career = useCareer().state;
  const forgeClosed = useModeAccess().forMode("forge")?.open === false;
  const played = (career?.stats.wins ?? 0) + (career?.stats.losses ?? 0) > 0;
  // The Forge is a mode of its own: while it is closed Home says nothing of it (it arrives with the unlock reveal).
  return !forgeClosed && (oriented || played || binder.designs.length > 0);
}

/** The Forge Five's folder-tab note on a phone's Home: slots filled of slots open. */
export function useForgeFiveHint() {
  const { binder, slots, five } = useShowcase();
  return binder.designs.length ? `${five.length} of ${slots.open} filled` : "Make your first";
}

/** Home: "Your Forge Five". Shown once the player has done Orientation Day, finished a match or made a card. */
export function HomeForgeFive({ oriented, inFolder = false }: { oriented: boolean; inFolder?: boolean }) {
  const { binder, slots, five, shown } = useShowcase();
  const ledger = useForgeLedger();
  if (!useForgeFiveShown(oriented)) return null;
  const empty = binder.designs.length === 0;
  const next = nextSlotLine(slots);
  const Heading = inFolder ? "h3" : "h2";
  return <section className={inFolder ? "home-forge is-in-folder" : "shell home-block home-forge"} aria-labelledby="home-forge-title">
    <ForgeGallery entries={shown} />
    <div className="home-forge-copy">
      {!inFolder && <span className="home-block-tab" aria-hidden="true" />}
      <Heading id="home-forge-title">Your Forge Five{empty ? <em>Make your own card</em> : null}</Heading>
      {empty
        ? <p>Forge your own card. It takes about 30 seconds and it can join your matches.</p>
        : <p>{slotsLine(five.length, slots)}{next ? ` · ${next}` : ""}. Starred cards join the Market in your own matches, for either side to buy.</p>}
      {five.length > 0 && <ul className="home-forge-list">{five.map((entry) => <li key={entry.uid}><b>{entry.design.name}</b><small>{fieldStrip(allEditions(ledger, entry.uid))}</small></li>)}</ul>}
      <div className="cotd-actions">
        {empty ? <button type="button" className="button primary" onClick={makeCard}>Make a card <span aria-hidden="true">→</span></button>
          : <><button type="button" className="button primary" onClick={openBinder}>Open your binder <span aria-hidden="true">→</span></button><button type="button" className="button ghost" onClick={makeCard}>Make another card</button></>}
      </div>
    </div>
  </section>;
}

/** Collection: the "Forged cards" tile, leading to the binder. */
export function CollectionForgeTile() {
  const { binder, slots, five, shown } = useShowcase();
  const count = binder.designs.length;
  return <section className="collection-block forge-tile" aria-labelledby="forge-tile-title">
    <header>
      <span className="eyebrow">Card Forge · {count === 1 ? "1 design" : `${count} designs`} · {slotsLine(five.length, slots)}</span>
      <h2 id="forge-tile-title">Forged cards</h2>
      <p>{count ? "Your own cards, kept in your binder on this device. Starred ones join the Market in your own matches." : "Make your own card from the Forge's menu: it gets a fair price, real rules, and it can join your matches."}</p>
    </header>
    <ForgeGallery entries={shown} />
    <div className="collection-actions">
      <ModeButton route={count ? BINDER_ROUTE : FORGE_ROUTE} className="button ghost">{count ? "Open your binder" : "Make a card"} <span aria-hidden="true">→</span></ModeButton>
    </div>
  </section>;
}
