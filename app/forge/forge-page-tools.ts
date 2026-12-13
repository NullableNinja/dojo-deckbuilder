// The Card Forge page's small tools (app/forge/card-forge-page.tsx): device storage for the draft and the layout
// preference, uploaded pictures, downloads, toasts, and the hooks that load stored pictures and time the card's
// change feedback. Nothing here decides a rule; the page and its hooks wire them together.
import { useEffect, useRef, useState } from "react";
import type { ForgeDesign } from "./card-forge";
import { commitBinder, binderNow } from "./forge-binder-store";
import { isPictureRef, pictureRef, setPicture, type Binder } from "./forge-binder";
import { deleteDraftPicture, getPicture, putDraftPicture, putPicture } from "./forge-pictures";
import { FORGE_STEPS, type ForgeStep } from "./forge-flow";
import { saveKey, saveStorage, visitStorage } from "../platform/save-store.ts";
import type { ToastInput } from "../ui/paper-toast-context";

/** The builder's layout preference: "page" (all five steps on one page) or "steps". A setting on this device. */
const LAYOUT_KEY = saveKey("paper-fu-forge-layout-v1");

/** The adapter's device or visit store (app/platform/save-store.ts), or null where browser storage is blocked. */
export const storageOf = (kind: "local" | "session") => { const store = kind === "local" ? saveStorage : visitStorage; return store.available ? store : null; };
export const readOnePage = () => { try { return saveStorage.getItem(LAYOUT_KEY) === "page"; } catch { /* storage blocked or the record unreadable: use the fallback */ return false; } };
export const writeOnePage = (on: boolean) => { try { saveStorage.setItem(LAYOUT_KEY, on ? "page" : "steps"); } catch { /* storage blocked: the choice lasts this visit */ } };
export const stepAt = (step: ForgeStep | undefined) => Math.max(0, FORGE_STEPS.indexOf(step ?? "type"));
export const LAST_STEP = FORGE_STEPS.length - 1;

/** A crypto-backed number in [0, 1) for new uids (app/forge/forge-binder.ts takes the generator, so tests can seed it). */
export const cryptoRandom = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
/** How long a removed design waits for Undo. */
export const UNDO_MS = 6000;

export type ForgeToast = Omit<ToastInput, "eyebrow" | "group">;
/** A toast as the status region says it. */
export const spoken = (input: ForgeToast) => `${input.title}. ${input.message ?? ""}`.trim();
export const NOT_KEPT: ForgeToast = { kind: "warning", title: "Not saved", message: "This browser's storage is full or blocked, so nothing was changed. Export your cards from My cards to keep a copy.", duration: 6000 };

export const sameDesign = (a: ForgeDesign, b: ForgeDesign) => JSON.stringify(a) === JSON.stringify(b);

/** The names a new or edited card should not repeat: every card in the binder except the one being edited. */
export const namesBesides = (binder: Binder, uid: string | null) => binder.designs.filter((entry) => entry.uid !== uid).map((entry) => entry.design.name);

/** Shrink an uploaded picture to the art box (640x480, cover) as a small data URL. */
export function pictureFrom(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    const url = URL.createObjectURL(file);
    image.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = 640; canvas.height = 480;
      const context = canvas.getContext("2d");
      if (!context) { reject(new Error("no canvas")); return; }
      const scale = Math.max(640 / image.width, 480 / image.height);
      const width = image.width * scale, height = image.height * scale;
      context.drawImage(image, (640 - width) / 2, (480 - height) / 2, width, height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL("image/jpeg", 0.8));
    };
    image.onerror = () => { URL.revokeObjectURL(url); reject(new Error("unreadable image")); };
    image.src = url;
  });
}

/** The draft's uploaded picture in IndexedDB follows the desk: kept while it has one, removed when it is gone. */
export async function keepDraftPicture(picture: string | null | undefined, last: { current: string | null }) {
  const inline = picture?.startsWith("data:") ? picture : null;
  if (inline === last.current) return;
  last.current = inline;
  if (inline) await putDraftPicture(inline);
  else await deleteDraftPicture();
}

/** Download a file: the binder export (text) or a postcard (an image). */
export function download(name: string, contents: string | Blob) {
  const url = URL.createObjectURL(typeof contents === "string" ? new Blob([contents], { type: "application/json" }) : contents);
  const link = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function useDebounced<T>(value: T, delay: number) {
  const [settled, setSettled] = useState(value);
  useEffect(() => { const timer = window.setTimeout(() => setSettled(value), delay); return () => window.clearTimeout(timer); }, [value, delay]);
  return settled;
}

const FRESH_MS = 700;
/**
 * Feedback when the card changes. `pulse` is "a" or "b", alternating with each change of `signature` (CSS restarts the
 * settle and tick animations on it), or undefined at first. `fresh` is true for a moment after a change: the rules
 * show in ember ink, a colour change only, so it stays when reduced motion removes the movement.
 */
export function useChangeFeedback(signature: string) {
  const [count, setCount] = useState(0);
  const [fresh, setFresh] = useState(false);
  const last = useRef(signature);
  useEffect(() => {
    if (signature === last.current) return;
    last.current = signature;
    setCount((value) => value + 1);
    setFresh(true);
    const timer = window.setTimeout(() => setFresh(false), FRESH_MS);
    return () => window.clearTimeout(timer);
  }, [signature]);
  return { pulse: count ? (count % 2 ? "a" : "b") : undefined, fresh };
}

/** Stored pictures for these designs, loaded from IndexedDB once each, by uid. */
export function usePictures(designs: ForgeDesign[]) {
  const [pictures, setPictures] = useState<Record<string, string>>({});
  const wanted = designs.map((design) => design.picture).filter(isPictureRef).map((ref) => ref.slice(4)).filter((uid) => !(uid in pictures));
  useEffect(() => {
    let live = true;
    for (const uid of new Set(wanted)) void getPicture(uid).then((url) => { if (live && url) setPictures((current) => ({ ...current, [uid]: url })); });
    return () => { live = false; };
  }, [wanted.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  const remember = (uid: string, url: string) => setPictures((current) => ({ ...current, [uid]: url }));
  return { pictures, remember };
}

/** Pictures still inline in the binder (a design from the old store) move to IndexedDB, once, in the background. */
export function useMovePicturesOut() {
  useEffect(() => {
    const inline = binderNow().designs.filter((entry) => entry.design.picture?.startsWith("data:"));
    if (!inline.length) return;
    void Promise.all(inline.map(async (entry) => ({ uid: entry.uid, ok: await putPicture(entry.uid, entry.design.picture!) }))).then((moved) => {
      const next = moved.filter((result) => result.ok).reduce((binder, { uid }) => setPicture(binder, uid, pictureRef(uid)), binderNow());
      if (moved.some((result) => result.ok)) commitBinder(next);
    });
  }, []);
}
