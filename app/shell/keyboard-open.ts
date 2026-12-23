// Whether a phone's on-screen keyboard is up (the lead's shell decision, Dec 23): a text field has focus and the visual
// viewport is clearly shorter than the window. The Thumb Tabs bar steps aside while it is, giving the room above the
// keyboard back to what is being typed (search, a forged card's name, notes). A desktop never shrinks its visual
// viewport for a field, and a pinch zoom is not a keyboard (the scale is checked), so neither hides the bar.
import { useEffect, useState } from "react";

/** How much shorter (px) the visual viewport must be than the window: a browser's own bars move less than this. */
export const KEYBOARD_MIN_PX = 150;
const TYPED_INPUTS = new Set(["text", "search", "email", "url", "tel", "password", "number"]);

type Field = { tagName: string; type?: string; readOnly?: boolean; disabled?: boolean; isContentEditable?: boolean };
type ViewWindow = { innerHeight: number; visualViewport?: { height: number; scale: number } | null; document: { activeElement: Field | null } };

/** A field the on-screen keyboard opens for: a typed input, a textarea or editable text, neither read-only nor disabled. */
export function isTextEntry(field: Field | null): boolean {
  if (!field || field.readOnly || field.disabled) return false;
  if (field.tagName === "TEXTAREA") return true;
  if (field.tagName === "INPUT") return TYPED_INPUTS.has(field.type ?? "text");
  return field.isContentEditable === true;
}

export function keyboardOpen(view: ViewWindow): boolean {
  const visual = view.visualViewport;
  if (!visual || Math.abs(visual.scale - 1) > 0.01) return false;
  return isTextEntry(view.document.activeElement) && view.innerHeight - visual.height > KEYBOARD_MIN_PX;
}

/** Live keyboardOpen(window): rechecked when the visual viewport resizes and when focus moves (after it has moved). */
export function useKeyboardOpen(): boolean {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const visual = window.visualViewport;
    if (!visual) return;
    let frame = 0;
    const check = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(() => setOpen(keyboardOpen(window))); };
    visual.addEventListener("resize", check);
    document.addEventListener("focusin", check);
    document.addEventListener("focusout", check);
    return () => { cancelAnimationFrame(frame); visual.removeEventListener("resize", check); document.removeEventListener("focusin", check); document.removeEventListener("focusout", check); };
  }, []);
  return open;
}
