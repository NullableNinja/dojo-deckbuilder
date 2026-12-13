// A row of `role="radio"` buttons inside a `role="radiogroup"` behaves like native radios from the keyboard: the
// arrow keys move to the previous or next choice and pick it (wrapping at the ends), and Tab enters the group on the
// picked choice only (the caller gives it tabIndex 0 and the rest -1). Space and Enter press the focused button as usual.
import type { KeyboardEvent } from "react";

const STEP: Record<string, number> = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 };

export function radioArrowKeys(event: KeyboardEvent<HTMLElement>) {
  const step = STEP[event.key];
  if (!step) return;
  const radios = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]:not(:disabled)'));
  const at = radios.indexOf(event.target as HTMLElement);
  if (at < 0) return;
  event.preventDefault();
  event.stopPropagation();
  const next = radios[(at + step + radios.length) % radios.length];
  next.focus();
  next.click();
}
