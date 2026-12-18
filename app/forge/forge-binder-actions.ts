// What the player does to My cards (app/forge/card-forge-page.tsx): keep the binder, star a card into the Forge Five
// (or swap one out when every slot is full), reorder the Five, remove a card with Undo, export and import. Each change is
// one binder write; a write the browser refuses says so and offers Export.
import { useEffect, useState } from "react";
import { activeFive, binderFileName, exportBinder, importBinder, importMessage, isPictureRef, MAX_FILE_BYTES, moveFive, removeDesign, restoreDesign, swapFive, toggleFive, type Binder, type BinderEntry, type Removal } from "./forge-binder";
import { binderNow, commitBinder } from "./forge-binder-store";
import type { BinderFocus } from "./forge-binder-panel";
import { forgetForgedCard } from "./forge-ledger-store";
import { deletePicture } from "./forge-pictures";
import { discardLater } from "./forge-removals";
import { slotsLine, type ForgeSlots } from "./forge-five";
import { cryptoRandom, download, NOT_KEPT, UNDO_MS, type ForgeToast } from "./forge-page-tools";
import { playerMessage } from "../ui/player-message.ts";

type Slots = ForgeSlots;
type Toast = (input: ForgeToast) => void;

/** Download every card and the Forge Five as a file (uploaded pictures stay on this device). */
function exportBinderFile(toast: Toast) {
  const now = new Date();
  download(binderFileName(now), JSON.stringify(exportBinder(binderNow(), now.toISOString()), null, 1));
  toast({ kind: "stamp", title: "Cards exported", message: "Every card and your Forge Five. Pictures you uploaded stay on this device.", duration: 3600 });
}

/** Read a binder file into My cards, saying what came in, or why nothing did. */
async function importBinderFile(file: File, openSlots: number, persist: (next: Binder) => boolean, toast: Toast) {
  // Checked on the file's size before reading it, so a file far too large is never read into memory.
  if (file.size > MAX_FILE_BYTES) { toast({ kind: "warning", title: "Not imported", message: "That file is too large to be a Forge binder.", duration: 4200 }); return; }
  try {
    const result = importBinder(binderNow(), await file.text(), { now: new Date().toISOString(), random: cryptoRandom, slots: openSlots });
    if (persist(result.binder)) toast({ kind: "stamp", title: "Cards imported", message: importMessage(result), duration: 5200 });
  } catch (error) { toast({ kind: "warning", title: "Not imported", message: playerMessage(error, "That file is not a Forge binder."), duration: 4200 }); }
}

/** The card removed from My cards goes for good: its stored picture and its ledger record. */
function discardRemoved(entry: BinderEntry) {
  if (isPictureRef(entry.design.picture)) void deletePicture(entry.uid);
  forgetForgedCard(entry.uid);
}

/** The Forge Five: star a card in or out, swap one out when every open slot is full, and reorder them. */
function useFiveActions(binder: Binder, slots: Slots, persist: (next: Binder) => boolean, say: (text: string) => void) {
  const [swapFor, setSwapFor] = useState<BinderEntry | null>(null);
  /** Star or unstar a binder design. With every open slot filled, the swap sheet asks which card makes room. */
  const toggleStar = (entry: BinderEntry) => {
    const { binder: next, result } = toggleFive(binder, entry.uid, slots.open);
    if (result === "full") { setSwapFor(entry); return; }
    if (!persist(next)) return;
    const filled = activeFive(next, slots.open).length;
    say(result === "added" ? `${entry.design.name} is in your Market. ${slotsLine(filled, slots)}.` : `${entry.design.name} left your Market. It stays in My cards. ${slotsLine(filled, slots)}.`);
  };
  const swapIn = (out: BinderEntry) => {
    if (!swapFor) return;
    const incoming = swapFor;
    setSwapFor(null);
    if (persist(swapFive(binder, out.uid, incoming.uid))) say(`${incoming.design.name} took ${out.design.name}'s slot in your Market. ${out.design.name} stays in My cards.`);
  };
  const moveStar = (uid: string, step: -1 | 1) => {
    const next = moveFive(binder, uid, step);
    // moveFive hands back the same binder at either end of the Five: nothing to write or announce.
    if (next === binder || !persist(next)) return;
    const entry = binder.designs.find((other) => other.uid === uid);
    say(`${entry?.design.name ?? "Card"} moved to slot ${next.five.indexOf(uid) + 1}.`);
  };
  return { swapFor, closeSwap: () => setSwapFor(null), toggleStar, swapIn, moveStar };
}

export function useBinderActions({ binder, slots, toast, say }: { binder: Binder; slots: Slots; toast: Toast; say: (text: string) => void }) {
  const [removal, setRemoval] = useState<Removal | null>(null);
  const [binderFocus, setBinderFocus] = useState<BinderFocus | null>(null);

  // A removed design waits UNDO_MS for Undo (here or on its toast); then its stored picture and its record go too,
  // even when a later removal or leaving the Forge has taken its Undo strip away.
  useEffect(() => {
    if (!removal) return;
    const timer = window.setTimeout(() => setRemoval((current) => (current === removal ? null : current)), UNDO_MS);
    return () => window.clearTimeout(timer);
  }, [removal]);

  /** Keep a new binder, or say it could not be kept (and offer Export). */
  const persist = (next: Binder) => {
    const result = commitBinder(next);
    if (!result.ok) toast({ ...NOT_KEPT, action: { label: "Export", onAct: () => exportNow() } });
    return result.ok;
  };

  const five = useFiveActions(binder, slots, persist, say);

  /** Undo a removal: from My cards' strip or the toast's button. */
  const undo = (removed: Removal) => {
    // Read the binder now, not this render's: the toast's Undo can be pressed after later changes.
    const restored = restoreDesign(binderNow(), removed, slots.open);
    const slotTaken = removed.fiveIndex >= 0 && !restored.five.includes(removed.entry.uid);
    if (!persist(restored)) return;
    say(`${removed.entry.design.name} is back. ${slotTaken ? "Its Forge Five slot is taken now; star it again to swap it in." : "Back in My cards, Forge Five slot and all."}`);
    setRemoval(null);
    setBinderFocus({ uid: removed.entry.uid, at: Date.now() });
  };
  /** Remove a design; focus moves to `nextUid` (the card shown after it), and its Undo waits in its place. */
  const removeSaved = (entry: BinderEntry, nextUid: string | null) => {
    const { binder: next, removal: removed } = removeDesign(binder, entry.uid);
    if (!removed || !persist(next)) return;
    setRemoval(removed);
    discardLater(removed, { wait: UNDO_MS, binderNow, discard: discardRemoved });
    setBinderFocus({ uid: nextUid, at: Date.now() });
    say(`${entry.design.name} removed. Undo puts it back, Forge Five slot and all.`);
  };

  const exportNow = () => exportBinderFile(toast);
  const importFile = (file: File) => importBinderFile(file, slots.open, persist, toast);

  return { removal, binderFocus, clearBinderFocus: () => setBinderFocus(null), ...five, persist, undo, removeSaved, exportNow, importFile };
}
