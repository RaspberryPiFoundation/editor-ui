// Scratch projects are .sb3 blobs (with assets), too big for localStorage.
const DB_NAME = "editor-ui";
const STORE_NAME = "scratchProjectBackups";

const openDb = () =>
  new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(STORE_NAME);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

const withStore = async (mode, operation) => {
  const db = await openDb();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, mode);
      const request = operation(transaction.objectStore(STORE_NAME));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
};

export const getScratchProjectBackup = (identifier) =>
  withStore("readonly", (store) => store.get(identifier));

export const setScratchProjectBackup = (identifier, project) =>
  withStore("readwrite", (store) => store.put(project, identifier));

export const deleteScratchProjectBackup = (identifier) =>
  withStore("readwrite", (store) => store.delete(identifier));
