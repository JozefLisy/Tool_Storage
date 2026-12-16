import { STORAGE_KEY, hasPhotos, missingPhotoCount, MAX_PHOTO_BYTES } from './model.js';

// Keep existing text-only sites in place until the first confirmed photo.
// Thereafter one IndexedDB transaction replaces the site and its JPEGs together.
export const DATABASE_MARKER = '{"version":2,"storage":"indexedDB"}';

// Keep the original record intact while there are unreadable photo references.
const RECOVERY_KEY = STORAGE_KEY + '.recovery';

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

// WebKit can lose a disk-backed Blob when it is written over the same IDB
// record. Detach JPEG bytes once, before the site or its undo history is edited.
export async function detachPhotos(site) {
  for (const hall of site.halls) {
    for (const item of hall.items) {
      const photo = item.photo;
      if (photo === undefined) continue;
      try {
        if (!(photo instanceof Blob) || photo.type !== 'image/jpeg' ||
            !photo.size || photo.size > MAX_PHOTO_BYTES) throw new Error();
        const bytes = await photo.arrayBuffer();
        const header = new Uint8Array(bytes, 0, 3);
        if (bytes.byteLength !== photo.size || header[0] !== 255 || header[1] !== 216 || header[2] !== 255) throw new Error();
        item.photo = new Blob([bytes], { type: photo.type });
      } catch {
        delete item.photo;
        item.photoMissing = true;
      }
    }
  }
  return site;
}

export async function readDatabase() {
  // Don't merge a damaged original back into a partially recovered site.
  const recovery = await transaction('readonly', store => store.get(RECOVERY_KEY));
  const site = recovery ?? await transaction('readonly', store => store.get(STORAGE_KEY));
  return detachPhotos(site);
}

export async function persistSite(site, { replace = false } = {}) {
  const migrated = localStorage.getItem(STORAGE_KEY) === DATABASE_MARKER;
  if (!migrated && !hasPhotos(site)) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(site));
    return;
  }
  await transaction('readwrite', store => {
    if (migrated && !replace && missingPhotoCount(site)) return store.put(site, RECOVERY_KEY);
    store.delete(RECOVERY_KEY);
    return store.put(site, STORAGE_KEY);
  });
  if (!migrated) {
    // Publish the pointer only after the transaction has committed.
    try { localStorage.setItem(STORAGE_KEY, DATABASE_MARKER); }
    catch (error) {
      await transaction('readwrite', store => store.delete(STORAGE_KEY));
      throw error;
    }
  }
}
