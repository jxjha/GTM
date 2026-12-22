/** Tiny IndexedDB key/value store. Everything the app persists lives here, on the user's device only. */
const DB = 'gtm-copilot';
const STORE = 'kv';

function open(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((res, rej) => {
    const t = db.transaction(STORE, mode);
    const r = fn(t.objectStore(STORE));
    t.oncomplete = () => {
      db.close();
      res(r.result);
    };
    t.onerror = () => {
      db.close();
      rej(t.error ?? new Error('Browser storage failed. Private windows may block it.'));
    };
    t.onabort = () => {
      db.close();
      rej(t.error ?? new Error('Browser storage was interrupted, so nothing was saved.'));
    };
  });
}

export const kv = {
  get: <T>(key: string) => tx<T | undefined>('readonly', (s) => s.get(key)),
  set: (key: string, value: unknown) => tx('readwrite', (s) => s.put(value, key)),
  del: (key: string) => tx('readwrite', (s) => s.delete(key)),
  /** "Delete everything" button: wipes datasets, vault and preferences. */
  async wipe() {
    await tx('readwrite', (s) => s.clear());
  },
};

export const KEYS = { dataset: 'dataset', vault: 'vault', prefs: 'prefs', reports: 'reports', plan: 'plan' } as const;
