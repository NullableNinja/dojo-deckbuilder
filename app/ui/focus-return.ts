// Where focus goes when a modal closes: back to the control that opened it, or, when that control is gone, disabled,
// or was never focused (focus had fallen to the page), to a fallback the caller names. Pure, so tests can drive it.
type Focusable = { isConnected: boolean; tagName: string; disabled?: boolean };

const canTakeFocus = (element: Focusable | null): element is Focusable =>
  Boolean(element && element.isConnected && !element.disabled && element.tagName !== "BODY");

export function returnFocusTarget<T extends Focusable>(opener: T | null, fallback: () => T | null): T | null {
  return canTakeFocus(opener) ? opener : fallback();
}
