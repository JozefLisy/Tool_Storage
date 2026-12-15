import { STORAGE_KEY, hasPhotos } from './model.js';

// Keep existing text-only sites in place until the first confirmed photo.
// Thereafter one IndexedDB transaction replaces the site and its JPEGs together.
export const DATABASE_MARKER = '{"version":2,"storage":"indexedDB"}';

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('tool-storage', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('sites');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function transaction(mode, action) {
  const db = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction('sites', mode);
      const request = action(tx.objectStore('sites'));
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export function readDatabase() {
  return transaction('readonly', store => store.get(STORAGE_KEY));
}

export async function persistSite(site) {
  const migrated = localStorage.getItem(STORAGE_KEY) === DATABASE_MARKER;
  if (!migrated && !hasPhotos(site)) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(site));
    return;
  }
  await transaction('readwrite', store => store.put(site, STORAGE_KEY));
  if (!migrated) {
    // Publish the pointer only after the transaction has committed.
    try { localStorage.setItem(STORAGE_KEY, DATABASE_MARKER); }
    catch (error) {
      await transaction('readwrite', store => store.delete(STORAGE_KEY));
      throw error;
    }
  }
}
