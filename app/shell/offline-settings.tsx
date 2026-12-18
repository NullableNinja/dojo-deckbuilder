// Settings' offline controls: which parts of the game to keep for offline play, downloaded through the service
// worker, with progress and a way to stop.
import { useEffect, useRef, useState } from "react";

const PACKS = [
  ["matches", "Matches and replays"],
  ["story", "Story Mode"],
  ["ladder", "Corporate Ladder"],
  ["training", "Training"],
  ["library", "Library and Forge"],
  ["all", "All gameplay files"],
] as const;

type Pack = typeof PACKS[number][0];
type Progress = { cached?: number; total?: number; remainingBytes?: number; done?: boolean; error?: boolean };

function OfflineControls() {
  const [worker, setWorker] = useState<ServiceWorker | null>(null);
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);
  const [pack, setPack] = useState<Pack>("story");
  const [progress, setProgress] = useState<Progress>({});
  const [downloading, setDownloading] = useState(false);
  const [updating, setUpdating] = useState(false);
  const channel = useRef<MessagePort | null>(null);
  const requestTimer = useRef<number | undefined>(undefined);
  const updateCleanup = useRef<() => void>(() => {});

  useEffect(() => {
    const service = navigator.serviceWorker;
    const listening = new Set<ServiceWorker>();
    let watched: ServiceWorkerRegistration | undefined;
    let closed = false;
    const readWorkers = () => {
      if (closed || !watched) return;
      const worker = watched.installing;
      if (worker && !listening.has(worker)) {
        listening.add(worker);
        worker.addEventListener("statechange", readWorkers);
      }
      setWaiting(watched.waiting);
      setWorker(watched.active);
    };
    void service.getRegistration().then((found) => {
      if (closed || !found) return;
      watched = found;
      watched.addEventListener("updatefound", readWorkers);
      readWorkers();
    }).catch(() => undefined);
    service.addEventListener("controllerchange", readWorkers);
    return () => {
      closed = true;
      service.removeEventListener("controllerchange", readWorkers);
      watched?.removeEventListener("updatefound", readWorkers);
      for (const worker of listening) worker.removeEventListener("statechange", readWorkers);
    };
  }, []);

  function run(action: "OFFLINE_STATUS" | "OFFLINE_DOWNLOAD", selection: Pack) {
    channel.current?.close();
    window.clearTimeout(requestTimer.current);
    if (!worker) return;
    const { port1, port2 } = new MessageChannel();
    channel.current = port1;
    setProgress({});
    setDownloading(action === "OFFLINE_DOWNLOAD");
    const stopRequest = () => {
      window.clearTimeout(requestTimer.current);
      port1.close();
      setDownloading(false);
    };
    const waitForReply = () => {
      window.clearTimeout(requestTimer.current);
      requestTimer.current = window.setTimeout(() => {
        stopRequest();
        setProgress((value) => ({ ...value, done: true, error: true }));
      }, 30000);
    };
    port1.onmessage = ({ data }: MessageEvent<Progress>) => {
      setProgress((value) => ({ ...value, ...data }));
      if (data.done) stopRequest();
      else waitForReply();
    };
    try {
      worker.postMessage({ type: action, pack: selection }, [port2]);
      waitForReply();
    } catch {
      stopRequest();
      setProgress({ done: true, error: true });
    }
  }

  useEffect(() => {
    run("OFFLINE_STATUS", pack);
    return () => { channel.current?.close(); window.clearTimeout(requestTimer.current); };
  }, [worker, pack]); // The worker and selected pack determine the status request.

  useEffect(() => () => { updateCleanup.current(); }, []);

  function installUpdate() {
    if (!waiting || updating) return;
    setUpdating(true);
    const service = navigator.serviceWorker;
    const reload = () => {
      updateCleanup.current();
      window.location.reload();
    };
    service.addEventListener("controllerchange", reload, { once: true });
    const timer = window.setTimeout(() => {
      updateCleanup.current();
      setUpdating(false);
    }, 15000);
    updateCleanup.current = () => {
      service.removeEventListener("controllerchange", reload);
      window.clearTimeout(timer);
    };
    waiting.postMessage({ type: "ACTIVATE_UPDATE" });
  }

  const quiet = progress.cached === progress.total && progress.total !== undefined;
  const remainingKb = Math.max(1, Math.round((progress.remainingBytes ?? 0) / 1024));
  const status = progress.error ? "Download paused. Reconnect and try again." :
    !worker ? "The offline shell is preparing." :
    downloading ? "Downloading mode files…" :
    quiet ? "Gameplay files are ready on this device." :
    "Download once to play on this device without a connection.";
  return <section className="settings-section paper-stack" aria-labelledby="offline-play-title">
    <div className="settings-section-heading"><div><h2 id="offline-play-title">Offline play</h2><p>Save a mode's gameplay files before going offline. Some illustrations and online features need a connection.</p></div></div>
    <div className="settings-control-grid">
      <label className="settings-control">
        <span>Mode to download</span>
        <select value={pack} disabled={downloading} onChange={(event) => setPack(event.target.value as Pack)}>
          {PACKS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </label>
      <div className="settings-control">
        <span role="status">{status}</span>
        {progress.total !== undefined && progress.total > 0 && <>
          <progress aria-label="Gameplay files available offline" max={progress.total} value={progress.cached ?? 0} />
          <small>{progress.cached ?? 0} of {progress.total} files available{(progress.remainingBytes ?? 0) > 0 ? ` · about ${remainingKb.toLocaleString()} KB remaining` : ""}</small>
        </>}
        <button type="button" className="button primary" disabled={!worker || downloading || quiet} onClick={() => run("OFFLINE_DOWNLOAD", pack)}>
          {downloading ? "Downloading…" : quiet ? "Downloaded" : "Download mode"}
        </button>
      </div>
      {waiting && <div className="settings-control">
        <span>New version ready</span>
        <small>Updating reloads this tab. Finish the current action before updating.</small>
        <button type="button" className="button" disabled={updating || downloading} onClick={installUpdate}>{updating ? "Updating…" : "Reload to update"}</button>
      </div>}
    </div>
  </section>;
}

export function OfflineSettings() {
  if (!import.meta.env.PROD || import.meta.env.MODE === "offline" || !("serviceWorker" in navigator)) return null;
  return <OfflineControls />;
}
