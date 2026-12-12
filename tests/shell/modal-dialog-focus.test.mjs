// A <dialog> that is shown with showModal() but closed by unmounting it (the Ascend desk on a phone, a Story card
// inspector) leaves the page without the browser's close algorithm, so the browser never puts focus back. The
// modal helper (app/ui/modal-dialog.ts) remembers who opened the dialog and gives focus back when it leaves open.
import "../helpers/tsx-hooks.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test, { beforeEach } from "node:test";
import { resetShellBusyForTests, shellQuiet } from "../../app/shell/shell-busy.ts";

const { closeModal, leaveModal, openModal } = await import("../../app/ui/modal-dialog.ts");

/** A tiny stand-in for the few DOM pieces the helper touches. */
function fakeDom() {
  const body = { tagName: "BODY", isConnected: true, closest: () => null, focus() { doc.activeElement = body; } };
  const doc = { body, activeElement: body };
  globalThis.document = doc;
  const element = (name, host = null) => {
    const node = { name, isConnected: true, closest: (selector) => (selector === "dialog" ? host : null), focus() { doc.activeElement = node; } };
    return node;
  };
  const dialog = () => {
    const listeners = {};
    const node = {
      open: false, dataset: {}, isConnected: true, closest: () => node, contains: () => false,
      showModal() { node.open = true; },
      close() { node.open = false; listeners.close?.(); },
      addEventListener(type, run) { listeners[type] = run; },
      /** What unmounting an open modal does: it leaves the page, focus falls back to <body>, and no "close" runs. */
      unmount() { node.isConnected = false; doc.activeElement = body; },
    };
    return node;
  };
  return { doc, body, element, dialog };
}

beforeEach(() => resetShellBusyForTests());

test("a dialog unmounted while open gives focus back to the control that opened it", () => {
  const { doc, element, dialog } = fakeDom();
  const opener = element("Inspect Bad Habit");
  opener.focus();
  const inspector = dialog();
  openModal(inspector);
  assert.equal(shellQuiet(), false);
  inspector.unmount();
  leaveModal(inspector);
  assert.equal(doc.activeElement, opener, "focus is back on the Inspect button, not on <body>");
  assert.equal(shellQuiet(), true, "and its hold on the shell is released");
});

test("an opener inside a menu that has since closed hands focus to whatever opened that menu", () => {
  const { doc, element, dialog } = fakeDom();
  const menuButton = element("Mat menu");
  menuButton.focus();
  const menu = dialog();
  openModal(menu);
  const marketItem = element("Market", menu);
  marketItem.focus();
  const desk = dialog();
  openModal(desk);
  closeModal(menu);
  desk.unmount();
  leaveModal(desk);
  assert.equal(doc.activeElement, menuButton);
});

test("a dialog that already closed does not pull focus when it unmounts later", () => {
  const { doc, body, element, dialog } = fakeDom();
  element("Open").focus();
  const sheet = dialog();
  openModal(sheet);
  closeModal(sheet);
  body.focus();
  sheet.unmount();
  leaveModal(sheet);
  assert.equal(doc.activeElement, body);
});

test("an opener that left the page is skipped, and focus that already moved on is left alone", () => {
  const { doc, element, dialog } = fakeDom();
  const opener = element("Gone");
  opener.focus();
  const sheet = dialog();
  openModal(sheet);
  opener.isConnected = false;
  sheet.unmount();
  leaveModal(sheet);
  assert.equal(doc.activeElement, doc.body);

  const again = element("Open");
  again.focus();
  const other = dialog();
  openModal(other);
  const elsewhere = element("Somewhere new");
  other.unmount();
  elsewhere.focus();
  leaveModal(other);
  assert.equal(doc.activeElement, elsewhere);
});

test("useModalDialog hands every unmount to leaveModal", () => {
  const source = readFileSync(new URL("../../app/ui/modal-dialog.ts", import.meta.url), "utf8");
  assert.match(source, /return \(\) => \{ if \(dialog\) leaveModal\(dialog\); \};/);
});
