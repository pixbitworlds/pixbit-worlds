import { documentId, makeDocument, validateDocument, type StudioDocument } from "./document";
import { loadDrafts, sizes, type Pixels, type Size } from "./pixel-data";

const databaseName = "pixbit-worlds-studio";
const databaseVersion = 1;
const documents = "documents";
const preferences = "preferences";
const selectedSize = "selected-size";

export const changesChannel = "pixbit-worlds:studio:documents";
export const localChanges = new EventTarget();

let connection: Promise<IDBDatabase> | undefined;
let pending: Promise<unknown> = Promise.resolve();

export type StudioSession = { documents: Record<Size, StudioDocument>; size: Size };

export class DraftConflict extends Error {
  constructor() {
    super("This draft changed in another editor.");
  }
}

function serialize<T>(task: () => Promise<T>): Promise<T> {
  const operation = pending.then(task);
  pending = operation.catch(() => undefined);
  return operation;
}

function database(): Promise<IDBDatabase> {
  if (connection) return connection;
  const opening = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(databaseName, databaseVersion);
    let blocked = false;
    request.onupgradeneeded = () => {
      request.result.createObjectStore(documents, { keyPath: "id" });
      request.result.createObjectStore(preferences);
    };
    request.onblocked = () => {
      blocked = true;
      reject(new Error("Studio storage upgrade is blocked by another tab."));
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      if (blocked) { db.close(); return; }
      db.onversionchange = () => {
        db.close();
        connection = undefined;
      };
      db.onclose = () => { connection = undefined; };
      resolve(db);
    };
  });
  connection = opening;
  void opening.catch(() => { if (connection === opening) connection = undefined; });
  return opening;
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function transaction<T>(
  stores: string[], mode: IDBTransactionMode, work: (tx: IDBTransaction) => Promise<T>,
): Promise<T> {
  const db = await database();
  const tx = db.transaction(stores, mode);
  const complete = new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new Error("Studio transaction aborted."));
  });
  try {
    const [value] = await Promise.all([work(tx), complete]);
    return value;
  } catch (error) {
    try { tx.abort(); } catch { /* The transaction already ended. */ }
    throw error;
  }
}

export function openStudio(scope = "", seed?: Record<Size, Pixels>): Promise<StudioSession> {
  return serialize(() => transaction([documents, preferences], "readwrite", async (tx) => {
    const store = tx.objectStore(documents);
    const settings = tx.objectStore(preferences);
    const [records, storedSize] = await Promise.all([
      Promise.all(sizes.map((size) => requestResult(store.get(documentId(size, scope))))),
      requestResult(settings.get(scope ? `${selectedSize}:${scope}` : selectedSize)),
    ]);
    const legacy = !scope && (records.some((record) => record === undefined) || storedSize === undefined)
      ? loadDrafts(localStorage)
      : undefined;
    const result = {} as Record<Size, StudioDocument>;
    sizes.forEach((size, index) => {
      if (records[index] !== undefined) {
        result[size] = validateDocument(records[index], size, scope);
      } else {
        const doc = makeDocument(size, seed?.[size] ?? legacy!.drafts[size], scope);
        result[size] = doc;
        store.add(doc);
      }
    });
    const size = sizes.includes(storedSize) ? storedSize as Size : legacy?.size ?? 16;
    if (storedSize === undefined) settings.add(size, scope ? `${selectedSize}:${scope}` : selectedSize);
    return { documents: result, size };
  }));
}

export function readDocument(size: Size, scope = ""): Promise<StudioDocument> {
  return serialize(() => transaction([documents], "readonly", async (tx) =>
    validateDocument(await requestResult(tx.objectStore(documents).get(documentId(size, scope))), size, scope)));
}

function writeDocument(doc: StudioDocument, expectedRevision: number, scope: string): Promise<void> {
  return transaction([documents], "readwrite", async (tx) => {
    const store = tx.objectStore(documents);
    const existing = validateDocument(await requestResult(store.get(doc.id)), doc.size, scope);
    if (existing.revision !== expectedRevision) throw new DraftConflict();
    if (doc.revision !== expectedRevision + 1) throw new Error("Invalid studio revision.");
    store.put(validateDocument(doc, doc.size, scope));
  });
}

export function documentWriter(scope = "") {
  const failed = new Map<Size, unknown>();
  return (doc: StudioDocument, expectedRevision: number): Promise<void> => serialize(async () => {
    if (failed.has(doc.size)) throw failed.get(doc.size);
    try {
      await writeDocument(doc, expectedRevision, scope);
    } catch (error) {
      failed.set(doc.size, error);
      throw error;
    }
    localChanges.dispatchEvent(new CustomEvent("saved", { detail: scope ? { scope, size: doc.size } : doc.size }));
    if (typeof BroadcastChannel !== "undefined") {
      try {
        const channel = new BroadcastChannel(changesChannel);
        channel.postMessage(scope ? { scope, size: doc.size } : doc.size);
        channel.close();
      } catch { /* Another tab can refresh on focus. The transaction already committed. */ }
    }
  });
}

export function saveSelectedSize(size: Size, scope = ""): Promise<void> {
  return serialize(() => transaction([preferences], "readwrite", async (tx) => {
    tx.objectStore(preferences).put(size, scope ? `${selectedSize}:${scope}` : selectedSize);
  }));
}
