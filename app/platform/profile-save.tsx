// Personal settings: "Your save". Download or share a save file, copy a transfer code (with a QR when it fits), load
// either one. Everything stays on the player's devices; nothing is uploaded.
import { useEffect, useRef, useState } from "react";
import { bundleFromFile, bundleToFile, collectBundle, decodeTransfer, describeBundle, encodeTransfer, loadBundle, saveFileName, type ProfileBundle } from "./profile-bundle";
import type { ToastInput } from "../ui/paper-toast-context";
import { CloudAccount } from "./cloud-account";
import { cloudEnabled, framedPage } from "./cloud-config";
import "./profile-save.css";
import { SettingRowButton, SettingsRows } from "../shell/setting-rows";
import { FileSheet } from "../ui/file-sheet";
import { saveStorage } from "./save-store.ts";

const QR_LIMIT = 2800;
/** A link that opens this site with the code ready to load (what the QR carries). */
const saveLink = (code: string) => `${window.location.origin}${window.location.pathname}#save/${code}`;
const when = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
const messageOf = (error: unknown) => error instanceof Error ? error.message : "Try again.";
type SaveSheet = "file" | "code";

function QrCode({ text }: { text: string }) {
  const [svg, setSvg] = useState("");
  useEffect(() => {
    let live = true;
    import("qrcode-generator").then(({ default: qrcode }) => {
      const qr = qrcode(0, "L");
      qr.addData(text, "Byte");
      qr.make();
      if (live) setSvg(qr.createSvgTag({ cellSize: 3, margin: 2, scalable: true }));
    });
    return () => { live = false; };
  }, [text]);
  return <div className="save-qr" role="img" aria-label="QR code of your transfer code" dangerouslySetInnerHTML={{ __html: svg }} />;
}

/** `initialCode`: a transfer code from a #save/<code> link (a scanned QR): checked at once, ready to load. */
export function ProfileSave({ onToast, initialCode }: { onToast: (toast: ToastInput) => void; initialCode?: string }) {
  const [sheet, setSheet] = useState<SaveSheet | null>(null);
  const [code, setCode] = useState("");
  const [copyResult, setCopyResult] = useState<"copied" | "manual" | null>(null);
  const [incoming, setIncoming] = useState("");
  const [pending, setPending] = useState<{ bundle: ProfileBundle; source: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const checkCode = useRef<HTMLButtonElement>(null);
  const confirmTitle = useRef<HTMLSpanElement>(null);
  const focusOnCancel = useRef(false);
  useEffect(() => {
    if (!initialCode) return;
    let current = true;
    setIncoming(initialCode);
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
    }
  }, [pending, sheet]);

  const openSheet = (target: SaveSheet) => { setError(""); setSheet(target); };
  const closeSheet = () => {
    if (busy) return;
    setError("");
    if (pending) {
      focusOnCancel.current = sheet !== null;
      setPending(null);
    } else setSheet(null);
  };

  const fileOf = () => new File([bundleToFile(collectBundle(saveStorage))], saveFileName(), { type: "application/json" });
  const download = () => {
    const file = fileOf();
    const url = URL.createObjectURL(file);
    const link = Object.assign(document.createElement("a"), { href: url, download: file.name });
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    onToast({ kind: "stamp", eyebrow: "Your saves", title: "Save file filed", message: "Keep it somewhere safe, or load it on another device.", duration: 3200 });
  };
  const canShare = typeof navigator !== "undefined" && typeof navigator.canShare === "function";
  const share = async () => {
    const file = fileOf();
    if (!navigator.canShare?.({ files: [file] })) { download(); return; }
    try { await navigator.share({ files: [file], title: "Paper-Fu save" }); } catch { /* the player closed the share sheet */ }
  };
  const makeCode = async () => {
    setBusy(true);
    setError("");
    setCopyResult(null);
    try {
      const next = await encodeTransfer(collectBundle(saveStorage, { light: true }));
      setCode(next);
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
    try { setPending({ bundle: await read(), source }); }
    catch (failure) { setError(messageOf(failure)); }
    finally { setBusy(false); }
  };
  const readFile = (file: File | undefined) => {
    if (file) void inspectSave(async () => bundleFromFile(await file.text()), file.name);
  };
  const confirmLoad = async () => {
    if (!pending) return;
    setBusy(true);
    setError("");
    // Leave a #save/<code> link behind, so the reload does not offer the same save again.
    try {
      await loadBundle(pending.bundle);
      window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}#settings`);
      window.location.reload();
    } catch (failure) { setBusy(false); setError(messageOf(failure)); }
  };
  const summary = pending ? describeBundle(pending.bundle) : null;
  const accountOnOffer = cloudEnabled && !framedPage();
  const sheetContent = pending && summary ? <div className="save-confirm">
      <p>From the {pending.source}, filed {when(summary.savedAt)}: {summary.items} records{summary.level !== null ? `, Clearance Level ${summary.level} (${summary.merit?.toLocaleString()} Merit, ${summary.wins} ${summary.wins === 1 ? "win" : "wins"})` : ""}. Your career is merged. The other records in this save replace their copies on this device.</p>
    </div> : sheet === "file" ? <>
        <p>Everything, including replays and matches in progress.</p>
        <div className="save-actions">
          <button type="button" className="button primary" onClick={download}>Download my save</button>
          {canShare && <button type="button" className="button ghost" onClick={share}>Share to another device</button>}
          <label className="button ghost save-file-pick">Load a save file<input ref={fileInput} type="file" accept="application/json,.json" disabled={busy} onChange={(event) => { readFile(event.target.files?.[0]); event.target.value = ""; }} /></label>
        </div>
      </> : <>
        <p>Your progress without replays, as one code to paste on another device.</p>
        <div className="save-actions"><button type="button" className="button ghost" onClick={makeCode} disabled={busy}>Make and copy a code</button></div>
        {code && <>
          {copyResult && <p id="save-copy-result" role="status">{copyResult === "copied" ? "Transfer code copied. Paste it on your other device." : "Automatic copying was unavailable. Select the code to copy it yourself."}</p>}
          <textarea readOnly value={code} rows={3} aria-label="Your transfer code" aria-describedby={copyResult ? "save-copy-result" : undefined} onFocus={(event) => event.currentTarget.select()} />
          {saveLink(code).length <= QR_LIMIT ? <><QrCode text={saveLink(code)} /><small>Scan with your phone's camera: it opens Paper-Fu there with this save ready to load.</small></> : <small>This code is too long for a QR code ({code.length.toLocaleString()} characters). Copy it, or use the save file.</small>}
        </>}
        <label className="save-paste"><span>Paste a transfer code</span><textarea value={incoming} onChange={(event) => setIncoming(event.target.value)} rows={3} placeholder="PFP1.…" spellCheck={false} /></label>
        <div className="save-actions"><button ref={checkCode} type="button" className="button ghost" onClick={() => void inspectSave(() => decodeTransfer(incoming), "transfer code")} disabled={busy || !incoming.trim()}>Check this code</button></div>
      </>;

  return <section className="settings-section paper-stack profile-save" aria-labelledby="profile-save-title">
    <div className="settings-section-heading"><div><span className="eyebrow">Your saves</span><h2 id="profile-save-title">Keep and move your progress</h2><p>Everything you have earned lives in this browser: your career, card stamps and foils, Personnel Files, Story Mode, Kata, Corporate Ladder runs, your Card Forge binder and settings. Pictures you uploaded to forged cards stay on this device. Save it to a file, or copy a transfer code, to move it to another browser or device or to keep it safe if this browser is cleared. {cloudEnabled ? "Nothing is uploaded unless you sign in." : "Nothing is uploaded anywhere."}</p></div></div>

    {cloudEnabled && <div className="save-grid save-grid--status">
      <CloudAccount />
    </div>}

    {/* With sign-in on offer, the cloud save is the backup and the save file and transfer code wait behind one small
        link (the owner, Dec 12); without it (an offline or local build, or a framed page) they are the backup and stay
        in view. */}
    <details className="save-without-account" open={!accountOnOffer || Boolean(initialCode) || undefined}>
      <summary hidden={!accountOnOffer}>Back up without an account</summary>
      <SettingsRows label={accountOnOffer ? "Back up without an account" : "Save file and transfer code"}>
        <SettingRowButton label="Save file" value="Download, share or load one" onOpen={() => openSheet("file")} />
        <SettingRowButton label="Transfer code" value={code ? "Code ready to copy" : "Move your progress as one code"} onOpen={() => openSheet("code")} />
      </SettingsRows>
    </details>

    <FileSheet open={Boolean(sheet || pending)} onClose={closeSheet} eyebrow="Settings · Your saves" className="settings-sheet profile-save-sheet"
      title={pending ? <span ref={confirmTitle} className="save-confirm-title" tabIndex={-1}>Load this save?</span> : sheet === "file" ? "Save file" : "Transfer code"}
      doneLabel={pending ? "Cancel" : "Done"} foot={pending && <button type="button" className="button primary" onClick={confirmLoad} disabled={busy}>{busy ? "Loading…" : "Load it"}</button>}>
      {sheetContent}
      {error && <p role="alert">{error}</p>}
    </FileSheet>
  </section>;
}
