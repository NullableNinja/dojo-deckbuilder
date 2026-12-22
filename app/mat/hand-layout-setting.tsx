// The player's hand layout (Settings › Play, behind the Field Agent menu): the spotlight by default, or the wide fan,
// the rail or the classic fan (owner, Dec 12: "maybe those are optional settings ... so that users can choose what works
// for them"). Kept in the user preferences record through `updateUserPreferences`, which merges one field into the
// record as it stands, so it never writes older preferences back. Each choice shows a small preview drawn from the same
// layout maths the mat uses (app/mat/hand-layouts.ts).
import { useSyncExternalStore, type CSSProperties } from "react";
import { fanSlots, HAND_LAYOUT_WORDS, HAND_LAYOUTS, spotlightSlots, wideSlots, type HandLayout, type HandSlot } from "./hand-layouts";
import { readUserPreferences, updateUserPreferences } from "../platform/user-preferences";
import "./hand-layout-setting.css";

const CHANGED = "paper-fu-hand-layout-changed";

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGED, onChange);
  window.addEventListener("storage", onChange);
  return () => { window.removeEventListener(CHANGED, onChange); window.removeEventListener("storage", onChange); };
}
const current = (): HandLayout => readUserPreferences().handLayout;

/** The player's hand layout, kept current when it changes in Settings or in another tab. */
export function useHandLayout(): HandLayout {
  return useSyncExternalStore(subscribe, current, () => "spotlight");
}

const swipeSeen = () => readUserPreferences().handSwipeSeen;
/** Whether the player has ever swiped the phone hand (until then the dock says "Swipe the hand to browse"). */
export function useHandSwipeSeen(): boolean {
  return useSyncExternalStore(subscribe, swipeSeen, () => true);
}
/** Files the player's first swipe along the hand, once; the tip never shows again. */
export function markHandSwipeSeen() {
  if (swipeSeen()) return;
  updateUserPreferences({ handSwipeSeen: true });
  window.dispatchEvent(new Event(CHANGED));
}

/** File a new hand layout and tell every open mat. */
function chooseHandLayout(layout: HandLayout) {
  updateUserPreferences({ handLayout: layout });
  window.dispatchEvent(new Event(CHANGED));
}

/** Where five cards sit in a layout, for the small preview (the rail is a plain row). */
function previewSlots(layout: HandLayout): HandSlot[] {
  const width = 132, card = 30;
  if (layout === "spotlight") return spotlightSlots(5, 2, width, card + 8);
  if (layout === "wide") return wideSlots(5, width, card + 4);
  if (layout === "fan") return fanSlots(5, width, card - 4);
  return Array.from({ length: 5 }, (_, index) => ({ x: (index - 2) * (card + 6), rotate: 0, drop: 0 }));
}

/** A small picture of a layout: five paper cards placed by the mat's own maths. Decorative; the label says it. */
export function HandLayoutPreview({ layout }: { layout: HandLayout }) {
  const size = layout === "spotlight" ? 38 : layout === "wide" ? 34 : layout === "fan" ? 26 : 30;
  return <span className={`hand-preview hand-preview--${layout}`} aria-hidden="true">
    {previewSlots(layout).map((slot, index) => <i key={index} style={{ "--x": `${slot.x}px`, "--r": `${slot.rotate}deg`, "--drop": `${slot.drop * .4}px`, "--s": slot.scale ?? 1, "--w": `${size}px`, zIndex: slot.z ?? index + 1 } as CSSProperties} />)}
  </span>;
}

/** Settings › Play › Hand layout: one choice per layout, each with its preview. */
export function HandLayoutSettings({ onChosen }: { onChosen?: (layout: HandLayout) => void }) {
  const layout = useHandLayout();
  return <section className="settings-section paper-stack" aria-labelledby="hand-layout-title">
    <div className="settings-section-heading"><div><span className="eyebrow">On the mat</span><h2 id="hand-layout-title">Hand layout</h2><p>How your hand sits on a phone. Each one plays the same: tap a card to stand it up, then play it.</p></div></div>
    <div className="settings-choice-grid hand-layout-choices">{HAND_LAYOUTS.map((id) => {
      const on = id === layout;
      return <button key={id} type="button" className={`settings-choice hand-layout-choice${on ? " is-selected" : ""}`} aria-pressed={on} onClick={() => { chooseHandLayout(id); onChosen?.(id); }}>
        <HandLayoutPreview layout={id} />
        <strong>{HAND_LAYOUT_WORDS[id].label}{id === "spotlight" ? " (default)" : ""}</strong>
        <span>{HAND_LAYOUT_WORDS[id].detail}</span>
        {on && <b aria-hidden="true">✓</b>}
      </button>;
    })}</div>
  </section>;
}
