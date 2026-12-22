// Where the live bout pop-up is drawn (app/mat/live-bout-mount.tsx). A modal <dialog> (a file sheet, the ID card, any
// <TopLayer>) makes everything outside it inert, top-layer popovers included, so a pop-up drawn on the page behind
// one could not be clicked or focused: its Take over and Done were shut out, and focus stayed trapped in the sheet. The
// pop-up is drawn in one host element that moves into the topmost open modal dialog and back to <body> when none is
// open. Moving the element, not the React tree, keeps the reel playing as it was; focus inside it is kept across a move.
//   - A move waits for the dialog's own opening animation: while a sheet rises, its transform makes it the containing
//     block of the fixed dock, which would ride along with it.
//   - A moved host is marked data-moved, so the dock's entrance animation does not replay (a blink) on every move; a new
//     bout moving into the pop-up (LIVE_BOUT_EVENT) clears it, so a fresh dock still slides in.
//   - Moving into a modal announces HOST_MOVED_EVENT with { intoModal: true }; the dock makes itself small, so it never
//     hides the sheet's controls (WCAG 2.4.11) and Take over stays one tap away on its chip.
//   - Keys from the pop-up stay in it: Escape and the arrows are the pop-up's own (overlays that listen on window would
//     close or page as well), and Tab runs the hosting sheet's trap, which a portal's keys never reach.
import { trapTab } from "../ui/focus-trap.ts";
import { LIVE_BOUT_EVENT } from "./auto-finished.ts";

const HOST_CLASS = "live-bout-host";
export const HOST_MOVED_EVENT = "live-bout-host-moved";
const OWN_KEYS = new Set(["Escape", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"]);

let host: HTMLElement | null = null;
/** The control last focused in the pop-up, to give focus back when a hosting dialog is removed with focus inside. */
let lastFocused: HTMLElement | null = null;
/** Open modal dialogs, in the order they were last shown: the topmost is last. Not topModalDialog() (the last in document
 *  order): a <TopLayer> raises its higher ranks again when a lower one opens, so the top of the top layer can come
 *  earlier in the document, and a pop-up drawn in the later dialog would be inert under it. */
const shown: HTMLDialogElement[] = [];

const isModal = (dialog: HTMLDialogElement) => dialog.isConnected && dialog.open && dialog.matches(":modal");
const placeFor = () => shown.at(-1) ?? document.body;

/** Notes each dialog whose `open` changed, in order: one shown again (a <TopLayer> raised) moves to the top. */
function noteDialogs(records: MutationRecord[]) {
  for (const record of records) {
    const dialog = record.target;
    if (record.type !== "attributes" || !(dialog instanceof HTMLDialogElement) || host?.contains(dialog)) continue;
    const at = shown.indexOf(dialog);
    if (at >= 0) shown.splice(at, 1);
    if (isModal(dialog)) shown.push(dialog);
  }
  for (let index = shown.length - 1; index >= 0; index -= 1) if (!isModal(shown[index])) shown.splice(index, 1);
}

/** The dialog's own running animations (its rise or drop) settle before the pop-up moves in. */
async function settled(target: HTMLElement) {
  const running = target === document.body ? [] : target.getAnimations();
  await Promise.all(running.map((animation) => animation.finished.catch(() => undefined)));
}

/** Puts the host in the topmost open modal dialog, or on <body>; focus inside the pop-up stays where it was. */
async function place() {
  if (!host) return;
  const detached = !host.isConnected;
  // A dialog of the pop-up's own (the Watch reel) would lose its modality if moved: it closes first.
  if (host.parentElement === placeFor() || (!detached && host.querySelector("dialog:modal"))) return;
  if (!detached) await settled(placeFor());
  const target = placeFor();
  if (host.parentElement === target) return;
  const focused = document.activeElement;
  if (host.parentElement) host.dataset.moved = "";
  target.append(host);
  // Focus inside the pop-up stays put; focus lost with a hosting dialog that was removed comes back to where it was.
  const back = focused instanceof HTMLElement && host.contains(focused) ? focused : detached && document.activeElement === document.body ? lastFocused : null;
  if (back?.isConnected && host.contains(back) && document.activeElement !== back) back.focus({ preventScroll: true });
  host.dispatchEvent(new CustomEvent(HOST_MOVED_EVENT, { detail: { intoModal: target !== document.body } }));
}

function keepKeys(event: KeyboardEvent) {
  if (OWN_KEYS.has(event.key)) event.stopPropagation();
  if (host?.parentElement instanceof HTMLDialogElement) trapTab(event, host.parentElement);
}

/** The pop-up's host element, made once and kept above any modal dialog from then on. */
export function liveBoutHost(): HTMLElement {
  if (host) return host;
  host = document.createElement("div");
  host.className = HOST_CLASS;
  host.addEventListener("keydown", keepKeys);
  host.addEventListener("focusin", (event) => { if (event.target instanceof HTMLElement) lastFocused = event.target; });
  window.addEventListener(LIVE_BOUT_EVENT, () => { if (host) delete host.dataset.moved; });
  for (const dialog of document.querySelectorAll("dialog")) if (isModal(dialog)) shown.push(dialog);
  new MutationObserver((records) => { noteDialogs(records); void place(); })
    .observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ["open"] });
  void place();
  return host;
}
