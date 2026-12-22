// Personal settings: "Your save". Download or share a save file, copy a transfer code (with a QR when it fits), load
// either one. Everything stays on the player's devices; nothing is uploaded.
import { useEffect, useRef, useState } from "react";
import { bundleFromFile, bundleToFile, collectBundle, decodeTransfer, describeBundle, encodeTransfer, loadBundle, previewBundle, saveFileName, type ProfileBundle } from "./profile-bundle";
import type { ToastInput } from "../ui/paper-toast-context";
import { CloudAccount } from "./cloud-account";
import { cloudEnabled, framedPage } from "./cloud-config";
import "./profile-save.css";
import { SettingRowButton, SettingsRows } from "../shell/setting-rows";
import { FileSheet } from "../ui/file-sheet";
import { saveStorage, visitStorage } from "./save-store.ts";
import { RestoreChanges, SaveMethodChoices, type SaveMethod, type SaveTask } from "./save-methods";
import { saveKey } from "./save-manifest";
import { defineRecord } from "./save-record";
import { navigate } from "../shell/routing";
import { qrPath } from "./qr-path.ts";
import { playerMessage } from "../ui/player-message.ts";
import { leaveSaveLink, saveLink, savesSheetHoldsBack } from "./save-link.ts";
import { lastBackupWords, markBackedUp, saveSafety } from "./save-safety.ts";

const QR_LIMIT = 2800;
const when = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
const messageOf = (error: unknown) => playerMessage(error, "Try again.");
type SaveSheet = SaveMethod | SaveTask;
const IMPORT_NOTICE = defineRecord<string>({ label: "save-import note",
  key: saveKey("paper-fu-save-imported"), version: 1, empty: () => "",
  parse: (value) => typeof value === "string" ? value : null,
});

const saveFile = () => new File([bundleToFile(collectBundle(saveStorage))], saveFileName(), { type: "application/json" });
const canShare = typeof navigator !== "undefined" && typeof navigator.canShare === "function";
/** `onBackedUp`: a backup left this device (the file, here). */
function downloadSave(onToast: (toast: ToastInput) => void, onBackedUp: () => void) {
  const file = saveFile();
  const url = URL.createObjectURL(file);
  const link = Object.assign(document.createElement("a"), { href: url, download: file.name });
  link.click();
  onBackedUp();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  onToast({ kind: "stamp", eyebrow: "Your saves", title: "Save file filed", message: "Keep it somewhere safe, or load it on another device.", duration: 3200 });
}
/** The phone's share sheet where it takes files; a download where it does not. */
async function shareSave(onToast: (toast: ToastInput) => void, onBackedUp: () => void) {
  const file = saveFile();
  if (!navigator.canShare?.({ files: [file] })) { downloadSave(onToast, onBackedUp); return; }
  try { await navigator.share({ files: [file], title: "Dojo Deckbuilder save" }); onBackedUp(); } catch { /* the player closed the share sheet: no backup made */ }
}

/** Drawn by React from the module grid: no markup from the library reaches the page. */
function QrCode({ text }: { text: string }) {
  const [grid, setGrid] = useState<{ size: number; path: string } | null>(null);
  useEffect(() => {
    let live = true;
    import("qrcode-generator").then(({ default: qrcode }) => {
      const qr = qrcode(0, "L");
      qr.addData(text, "Byte");
      qr.make();
      const size = qr.getModuleCount();
      if (live) setGrid({ size, path: qrPath(size, (row, column) => qr.isDark(row, column)) });
    });
    return () => { live = false; };
  }, [text]);
  const side = grid ? grid.size + 4 : 0;
  return <div className="save-qr" role="img" aria-label="QR code of your transfer code">
    {grid && <svg viewBox={`0 0 ${side} ${side}`} shapeRendering="crispEdges" aria-hidden="true" focusable="false">
      <rect width={side} height={side} fill="#fff" /><path d={grid.path} fill="#000" />
    </svg>}
  </div>;
}

/** `initialCode`: a transfer code from a #save/<code> link (a scanned QR): checked at once, ready to load. */
export function ProfileSave({ onToast, initialCode }: { onToast: (toast: ToastInput) => void; initialCode?: string }) {
  const [sheet, setSheet] = useState<SaveSheet | null>(null);
  const [task, setTask] = useState<SaveTask | null>(null);
  const [code, setCode] = useState("");
  const [copyResult, setCopyResult] = useState<"copied" | "manual" | null>(null);
  const [incoming, setIncoming] = useState("");
  const [pending, setPending] = useState<{ bundle: ProfileBundle; source: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirmReplacement, setConfirmReplacement] = useState(false);
  const [imported] = useState(() => IMPORT_NOTICE.read(visitStorage));
  const [lastBackup, setLastBackup] = useState(() => saveSafety().lastBackupAt);
  const backedUp = () => { markBackedUp(); setLastBackup(saveSafety().lastBackupAt); };
  const fileInput = useRef<HTMLInputElement>(null);
  const checkCode = useRef<HTMLButtonElement>(null);
  const confirmTitle = useRef<HTMLSpanElement>(null);
  const methodTitle = useRef<HTMLSpanElement>(null);
  const focusOnCancel = useRef(false);
  useEffect(() => { if (imported) IMPORT_NOTICE.clear(visitStorage); }, [imported]);
  useEffect(() => {
    if (!initialCode) return;
    let current = true;
    setIncoming(initialCode);
    setConfirmReplacement(false);
    setBusy(true);
    decodeTransfer(initialCode).then((bundle) => {
      if (current) setPending({ bundle, source: "scanned code" });
    }).catch((failure: unknown) => {
      if (!current) return;
      setError(messageOf(failure));
      setSheet("code");
    }).finally(() => { if (current) setBusy(false); });
    return () => { current = false; };
  }, [initialCode]);

  useEffect(() => {
    if (pending) confirmTitle.current?.focus();
    else if (focusOnCancel.current) {
      focusOnCancel.current = false;
      (sheet === "file" ? fileInput.current : checkCode.current)?.focus();
    } else if (sheet) methodTitle.current?.focus();
  }, [pending, sheet]);

  const openSheet = (target: SaveSheet) => {
    setError("");
    setTask(target === "backup" || target === "restore" ? target : null);
    setSheet(target);
  };
  const closeSheet = () => {
    if (busy) return;
    setError("");
    if (pending) {
      focusOnCancel.current = sheet !== null;
      setPending(null);
    } else setSheet(null);
  };

  const download = () => downloadSave(onToast, backedUp);
  const share = () => shareSave(onToast, backedUp);
  const makeCode = async () => {
    setBusy(true);
    setError("");
    setCopyResult(null);
    try {
      const next = await encodeTransfer(collectBundle(saveStorage, { light: true }));
      setCode(next);
      backedUp(); // the code, its QR and its link are a backup the player can carry away
      if (!navigator.clipboard?.writeText) setCopyResult("manual");
      else {
        try { await navigator.clipboard.writeText(next); setCopyResult("copied"); }
        catch { setCopyResult("manual"); }
      }
    } catch (failure) { setError(messageOf(failure)); }
    finally { setBusy(false); }
  };
  const inspectSave = async (read: () => Promise<ProfileBundle>, source: string) => {
    setBusy(true);
    setError("");
    setConfirmReplacement(false);
    try { setPending({ bundle: await read(), source }); }
    catch (failure) { setError(messageOf(failure)); }
    finally { setBusy(false); }
  };
  const readFile = (file: File | undefined) => {
    if (file) void inspectSave(async () => bundleFromFile(await file.text()), file.name);
  };
  const confirmLoad = async () => {
    if (!pending || (!confirmReplacement && previewBundle(pending.bundle).protectedRuns.length)) return;
    setBusy(true);
    setError("");
    try {
      await loadBundle(pending.bundle);
      IMPORT_NOTICE.write(pending.source, visitStorage);
      leaveSaveLink();
      window.location.reload();
    } catch (failure) { setBusy(false); setError(messageOf(failure)); }
  };
  const summary = pending ? describeBundle(pending.bundle) : null;
  const changes = pending ? previewBundle(pending.bundle) : null;
  const hasProtectedRuns = Boolean(changes?.protectedRuns.length);
  const accountOnOffer = cloudEnabled && !framedPage();
  const sheetContent = pending && summary ? <div className="save-confirm">
      <p>From {pending.source}, filed {when(summary.savedAt)}: {summary.items} {summary.items === 1 ? "record" : "records"}{summary.level !== null ? `, Clearance Level ${summary.level} (${summary.merit?.toLocaleString()} Merit, ${summary.wins} ${summary.wins === 1 ? "win" : "wins"})` : ""}.</p>
      {changes && <RestoreChanges changes={changes} confirmed={confirmReplacement} onConfirm={setConfirmReplacement} />}
    </div> : sheet === "backup" || sheet === "restore" ? <SaveMethodChoices task={sheet} onChoose={(method) => { setError(""); setSheet(method); }} /> : sheet === "file" ? <>
        <p>Includes replays and matches in progress. Account pictures and uploaded Forge art stay with their account or original device.</p>
        <div className="save-actions">
          {task !== "restore" && <button type="button" className="button primary" onClick={download}>Download my save</button>}
          {task !== "restore" && canShare && <button type="button" className="button ghost" onClick={share}>Share to another device</button>}
          {task !== "backup" && <label className="button ghost save-file-pick">Load a save file<input ref={fileInput} type="file" aria-describedby={error ? "save-error" : undefined} accept="application/json,.json" disabled={busy} onChange={(event) => { readFile(event.target.files?.[0]); event.target.value = ""; }} /></label>}
        </div>
      </> : <>
        <p>Move career and mode progress with a code. Use a save file to carry replays and matches in progress.</p>
        {task !== "restore" && <div className="save-actions"><button type="button" className="button ghost" onClick={makeCode} disabled={busy}>Make and copy a code</button></div>}
        {task !== "restore" && code && <>
          {copyResult && <p id="save-copy-result" role="status">{copyResult === "copied" ? "Transfer code copied. Paste it on your other device." : "Automatic copying was unavailable. Select the code to copy it yourself."}</p>}
          <textarea readOnly value={code} rows={3} aria-label="Your transfer code" aria-describedby={copyResult ? "save-copy-result" : undefined} onFocus={(event) => event.currentTarget.select()} />
          {saveLink(code).length <= QR_LIMIT ? <><QrCode text={saveLink(code)} /><small>Scan with your phone's camera: it opens Dojo Deckbuilder there with this save ready to load.</small></> : <div className="save-actions"><p>Copy the code above or use a save file. This code is too long for a QR code.</p><button className="button ghost" type="button" onClick={() => { setError(""); setSheet("file"); }}>Open save file tools</button></div>}
        </>}
        {task !== "backup" && <><label className="save-paste"><span>Paste a transfer code</span><textarea value={incoming} aria-describedby={error ? "save-error" : undefined} onChange={(event) => setIncoming(event.target.value)} rows={3} placeholder="PFP1.…" spellCheck={false} /></label>
          <div className="save-actions"><button ref={checkCode} type="button" className="button ghost" onClick={() => void inspectSave(() => decodeTransfer(incoming), "transfer code")} disabled={busy || !incoming.trim()}>Check this code</button></div></>}
      </>;

  return <section className="settings-section paper-stack profile-save" aria-labelledby="profile-save-title">
    <div className="settings-section-heading"><div><span className="eyebrow">Your saves</span><h2 id="profile-save-title">Keep and move your progress</h2><p>Everything you have earned lives in this browser: your career, card stamps and foils, Personnel Files, Story Mode, Kata, Corporate Ladder runs, your Card Forge binder and settings. Pictures you uploaded to forged cards stay on this device. Save it to a file, or copy a transfer code, to move it to another browser or device or to keep it safe if this browser is cleared. {cloudEnabled ? "Nothing is uploaded unless you sign in." : "Nothing is uploaded anywhere."}</p></div></div>

    {cloudEnabled && <div className="save-grid save-grid--status">
      <CloudAccount />
    </div>}
    {imported && <div className="save-actions"><p role="status">Save loaded from {imported}.</p><button type="button" className="button ghost" onClick={() => navigate({ page: "playtest" })}>Back to Play</button></div>}
    <div className="save-actions save-task-actions">
      <button type="button" className="button primary" aria-haspopup="dialog" onClick={() => openSheet("backup")}>Back up my progress</button>
      <button type="button" className="button ghost" aria-haspopup="dialog" onClick={() => openSheet("restore")}>Restore from another device</button>
    </div>
    <p className="save-last-backup">{lastBackupWords(lastBackup)}</p>

    {/* With sign-in on offer, the cloud save is the backup and the save file and transfer code wait behind one small
        link (the owner, Dec 12); without it (an offline or local build, or a framed page) they are the backup and stay
        in view. */}
    <details className="save-without-account" open={!accountOnOffer || Boolean(initialCode) || undefined}>
      <summary hidden={!accountOnOffer}>Back up without an account</summary>
      <SettingsRows label={accountOnOffer ? "Back up without an account" : "Save file and transfer code"}>
        <SettingRowButton label="Save file" value="Full backup with replays and open matches" onOpen={() => openSheet("file")} />
        <SettingRowButton label="Transfer code" value={code ? "Code ready to copy" : "Career and mode progress"} onOpen={() => openSheet("code")} />
      </SettingsRows>
    </details>

    <FileSheet open={Boolean(sheet || pending)} onClose={closeSheet} eyebrow="Settings · Your saves" className="settings-sheet profile-save-sheet" backCloses={savesSheetHoldsBack(initialCode)}
      title={pending ? <span ref={confirmTitle} className="save-confirm-title" tabIndex={-1}>Load this save?</span> : <span ref={methodTitle} tabIndex={-1}>{sheet === "backup" ? "Back up my progress" : sheet === "restore" ? "Restore from another device" : sheet === "file" ? "Save file" : "Transfer code"}</span>}
      doneLabel={pending ? "Cancel" : "Done"} foot={pending && <button type="button" className="button primary" onClick={confirmLoad} disabled={busy || (hasProtectedRuns && !confirmReplacement)}>{busy ? "Loading…" : "Load it"}</button>}>
      {sheetContent}
      {error && <p id="save-error" role="alert">{error}</p>}
    </FileSheet>
  </section>;
}
