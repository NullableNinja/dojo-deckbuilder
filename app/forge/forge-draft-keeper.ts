// Keeping the Card Forge's unsaved draft (app/forge/card-forge-page.tsx): this visit's desk in sessionStorage, and a
// draft worth offering back in localStorage, written at most every DRAFT_WRITE_MS while editing and again when the page
// is hidden. While an earlier draft waits on the home, it is left as it is. The uploaded picture lives in IndexedDB.
import { useEffect, useRef, type Dispatch, type SetStateAction } from "react";
import { binderNow } from "./forge-binder-store";
import { clearDraftFrom, draftRecord, draftWorthKeeping, DRAFT_WRITE_MS, writeDraftTo, writeVisitDesk, type Desk, type DraftRecord } from "./forge-draft";
import { getDraftPicture } from "./forge-pictures";
import { keepDraftPicture, storageOf, type ForgeToast } from "./forge-page-tools";

type KeeperProps = {
  desk: Desk;
  /** The earlier draft offered back on the home; while it waits, only this visit's desk is written. */
  pending: DraftRecord | null;
  /** Whether this visit's desk had an uploaded picture to bring back from IndexedDB. */
  visitPicture: boolean;
  setDesk: Dispatch<SetStateAction<Desk>>;
  toast: (input: ForgeToast) => void;
};

/**
 * Writes the draft as the desk changes. Returns `draftPicture`: the uploaded picture last kept in IndexedDB (undefined
 * while this visit's picture is still loading, so nothing deletes it first). The page resets it on save and restore.
 */
export function useDraftKeeper({ desk, pending, visitPicture, setDesk, toast }: KeeperProps) {
  const draftPicture = useRef<string | null | undefined>(visitPicture ? undefined : null);
  const warnedNotKept = useRef(false);
  const writeDraft = useRef<() => void>(() => undefined);
  writeDraft.current = () => {
    const record = draftRecord(desk, new Date().toISOString());
    writeVisitDesk(storageOf("session"), record, Boolean(pending), binderNow());
    if (pending || draftPicture.current === undefined) return;
    void keepDraftPicture(desk.design.picture, draftPicture as { current: string | null });
    if (!draftWorthKeeping(record, binderNow())) { clearDraftFrom(storageOf("local")); return; }
    if (!writeDraftTo(storageOf("local"), record).ok && !warnedNotKept.current) {
      warnedNotKept.current = true;
      toast({ kind: "note", title: "Drafts are not kept in this window", message: "Save a card to keep it: an unsaved card goes when this window closes.", duration: 5200 });
    }
  };
  useEffect(() => { const timer = window.setTimeout(() => writeDraft.current(), DRAFT_WRITE_MS); return () => window.clearTimeout(timer); }, [desk, pending]);
  useEffect(() => {
    const flush = () => writeDraft.current();
    const hidden = () => { if (document.visibilityState === "hidden") flush(); };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", hidden);
    return () => { window.removeEventListener("pagehide", flush); document.removeEventListener("visibilitychange", hidden); };
  }, []);
  // This visit's uploaded picture comes back from IndexedDB.
  useEffect(() => {
    if (!visitPicture) return;
    void getDraftPicture().then((url) => {
      draftPicture.current = url;
      if (url) setDesk((current) => current.design.picture ? current : { ...current, design: { ...current.design, picture: url } });
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return { draftPicture, flushDraft: () => writeDraft.current() };
}
