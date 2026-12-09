const DB_NAME = "ascent.session.images.v1";
const STORE_NAME = "images";

export interface CachedImageRecord {
  token: string;
  filename: string;
  contentType: string;
  sizeBytes: number;
  blob: Blob;
}

function openImageDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB is not available"));
      return;
    }
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "token" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Failed to open image cache"));
  });
}

export async function readCachedImages(): Promise<CachedImageRecord[]> {
  try {
    const db = await openImageDb();
    try {
      return await new Promise<CachedImageRecord[]>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readonly");
        const request = tx.objectStore(STORE_NAME).getAll();
        request.onsuccess = () => resolve(request.result as CachedImageRecord[]);
        request.onerror = () => reject(request.error ?? new Error("Failed to read image cache"));
      });
    } finally {
      db.close();
    }
  } catch {
    return [];
  }
}

export async function writeCachedImage(record: CachedImageRecord): Promise<void> {
  try {
    const db = await openImageDb();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readwrite");
        tx.objectStore(STORE_NAME).put(record);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error("Failed to cache image"));
        tx.onabort = () => reject(tx.error ?? new Error("Failed to cache image"));
      });
    } finally {
      db.close();
    }
  } catch {
    return;
  }
}

export async function clearCachedImages(): Promise<void> {
  try {
    const db = await openImageDb();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readwrite");
        tx.objectStore(STORE_NAME).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error("Failed to clear image cache"));
        tx.onabort = () => reject(tx.error ?? new Error("Failed to clear image cache"));
      });
    } finally {
      db.close();
    }
  } catch {
    return;
  }
}
