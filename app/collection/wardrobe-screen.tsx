// The Collection's Wardrobe tab. On a phone held upright it is one screen (app/ui/pf-screen.tsx, app-feel A): the title
// and how much of the Wardrobe you have earned head it; what you wear, the four rows and the Diploma file scroll in the
// body; there is no action row (an item is the action). An item's preview opens as a sheet over the screen, so closing
// it finds the rows where they were. Wider screens keep the tab's flow.
import { useEntitlements } from "../career/use-entitlements";
import { PfScreen, usePfScreen } from "../ui/pf-screen";
import { COSMETICS, isUnlocked, listedFor, type Slot } from "./cosmetics";
import { DiplomaWall, Wardrobe, WardrobeHeading } from "./wardrobe";
import "./wardrobe-screen.css";

/** How many of the items the Wardrobe lists for you are earned. */
export function wardrobeCount(level: number) {
  const listed = (Object.keys(COSMETICS) as Slot[]).flatMap((slot) => COSMETICS[slot].filter((item) => listedFor(item, level)));
  return { earned: listed.filter((item) => isUnlocked(item, level)).length, total: listed.length };
}

export function WardrobeTab({ level, diplomaLevel }: { level: number; diplomaLevel: number }) {
  useEntitlements(); // the count reads entitlements: a signed-in Founder's arrive after the first render
  const screen = usePfScreen();
  const { earned, total } = wardrobeCount(level);
  // One tree in both layouts (PfScreen passes through off a screen), so turning the phone keeps an open preview or the
  // Diploma sheet, and its opener; only where the title is drawn changes.
  const head = screen ? <div className="wardrobe-screen-head"><WardrobeHeading /><p><b>{earned} of {total}</b> earned</p></div> : undefined;
  return <PfScreen className="wardrobe-screen" head={head}>
    <Wardrobe level={level} headless={screen} />
    <DiplomaWall level={diplomaLevel} inSheet />
  </PfScreen>;
}
