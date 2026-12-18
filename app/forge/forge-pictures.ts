// Uploaded pictures for binder designs, kept in IndexedDB under `forge-picture:<uid>` so the binder's text stays small
// (one picture is about 400 KB as text). The unsaved draft's picture is kept under `forge-draft-picture`
// (app/forge/forge-draft.ts). Every call resolves, never throws: where IndexedDB is missing, blocked or full
// (a private window, say) a put answers false and the design is saved without its picture.
const DB = "paper-fu-forge";
const STORE = "pictures";
const keyOf = (uid: string) => `forge-picture:${uid}`;
const DRAFT_PICTURE = "forge-draft-picture";

let opening: Promise<IDBDatabase | null> | null = null;
function database(): Promise<IDBDatabase | null> {
  if (opening) return opening;
  opening = new Promise((resolve) => {
    try {
      if (typeof indexedDB === "undefined") { resolve(null); return; }
      const request = indexedDB.open(DB, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(STORE);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      // Another tab holding an older version open blocks the open; carry on without pictures rather than wait.
      request.onblocked = () => resolve(null);
    } catch { resolve(null); }
  });
  return opening;
}

function run<T>(mode: IDBTransactionMode, act: (store: IDBObjectStore) => IDBRequest<T>): Promise<T | null> {
  return database().then((db) => new Promise((resolve) => {
    if (!db) { resolve(null); return; }
    try {
      const transaction = db.transaction(STORE, mode);
      const request = act(transaction.objectStore(STORE));
      // Answer on the transaction, not the request: a write is kept only once it commits, and a full disk aborts it.
      transaction.oncomplete = () => resolve(request.result ?? null);
      transaction.onerror = () => resolve(null);
      transaction.onabort = () => resolve(null);
    } catch { resolve(null); }
  }));
}

/** Store a design's picture (a data URL). True when it was kept. */
export async function putPicture(uid: string, dataUrl: string): Promise<boolean> {
  const result = await run("readwrite", (store) => store.put(dataUrl, keyOf(uid)));
  return result !== null;
}

/** A design's stored picture as a data URL, or null. */
export async function getPicture(uid: string): Promise<string | null> {
  const result = await run<string>("readonly", (store) => store.get(keyOf(uid)) as IDBRequest<string>);
  return typeof result === "string" ? result : null;
}

export async function deletePicture(uid: string): Promise<void> {
  await run("readwrite", (store) => store.delete(keyOf(uid)));
}

/** Keep the draft's uploaded picture (a data URL). True when it was kept. */
export async function putDraftPicture(dataUrl: string): Promise<boolean> {
  const result = await run("readwrite", (store) => store.put(dataUrl, DRAFT_PICTURE));
  return result !== null;
}

/** The draft's picture as a data URL, or null. */
export async function getDraftPicture(): Promise<string | null> {
  const result = await run<string>("readonly", (store) => store.get(DRAFT_PICTURE) as IDBRequest<string>);
  return typeof result === "string" ? result : null;
}

export async function deleteDraftPicture(): Promise<void> {
  await run("readwrite", (store) => store.delete(DRAFT_PICTURE));
}
