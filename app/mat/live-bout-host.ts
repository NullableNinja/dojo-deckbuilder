// Where the live bout pop-up is drawn (app/mat/live-bout-mount.tsx). A modal <dialog> (a file sheet, the ID card, any
// <TopLayer>) makes everything outside it inert, top-layer popovers included, so a pop-up drawn on the page behind
// one could not be clicked or focused: its Take over and Done were shut out, and focus stayed trapped in the sheet. The
// pop-up is drawn in one host element that moves into the topmost open modal dialog and back to <body> when none is
// open. Moving the element, not the React tree, keeps the reel playing as it was; focus inside it is kept across a move.
import { trapTab } from "../ui/focus-trap.ts";

const HOST_CLASS = "live-bout-host";

let host: HTMLElement | null = null;
/** Open modal dialogs, in the order they were last shown: the topmost is last. Not topModalDialog() (the last in document
 *  order): a <TopLayer> raises its higher ranks again when a lower one opens, so the top of the top layer can come
 *  earlier in the document, and a pop-up drawn in the later dialog would be inert under it. */
const shown: HTMLDialogElement[] = [];

const isModal = (dialog: HTMLDialogElement) => dialog.isConnected && dialog.open && dialog.matches(":modal");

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

/** Puts the host in the topmost open modal dialog, or on <body>; focus inside the pop-up stays where it was. */
function place() {
  if (!host) return;
  const target = shown.at(-1) ?? document.body;
  if (host.parentElement === target) return;
  const focused = document.activeElement;
  target.append(host);
  if (focused instanceof HTMLElement && host.contains(focused) && document.activeElement !== focused) focused.focus({ preventScroll: true });
}

/** The pop-up's host element, made once and kept above any modal dialog from then on. */
export function liveBoutHost(): HTMLElement {
  if (host) return host;
  host = document.createElement("div");
  host.className = HOST_CLASS;
  // A sheet traps Tab with a React handler, and the pop-up's keys bubble up its own React tree, not the sheet's: so Tab
  // from the pop-up's last control runs the same trap here, against the dialog it sits in, or focus leaves the sheet.
  host.addEventListener("keydown", (event) => { if (host?.parentElement instanceof HTMLDialogElement) trapTab(event, host.parentElement); });
  for (const dialog of document.querySelectorAll("dialog")) if (isModal(dialog)) shown.push(dialog);
  new MutationObserver((records) => { noteDialogs(records); place(); })
    .observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ["open"] });
  place();
  return host;
}
