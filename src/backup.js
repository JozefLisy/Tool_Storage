import { clone, hasPhotos, validateSite } from './model.js';
import { decodePhoto, encodePhoto } from './photos.js';

const MAX_BACKUP_BYTES = 128_000_000;
const tooLarge = 'Záloha je príliš veľká. Limit je 128 MB.';

export async function makeBackup(site) {
  const data = clone(site);
  // A v1 reader would silently strip photos. Keep v1 for text-only exports.
  if (hasPhotos(data)) {
    data.version = 2;
    let bytes = 0;
    for (const hall of data.halls) {
      for (const item of hall.items) {
        if (!item.photo) continue;
        bytes += 4 * Math.ceil(item.photo.size / 3);
        if (bytes > MAX_BACKUP_BYTES) throw new Error(tooLarge);
        item.photo = await encodePhoto(item.photo);
      }
    }
  }
  const file = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  if (file.size > MAX_BACKUP_BYTES) throw new Error(tooLarge);
  return file;
}

export async function readBackup(file) {
  if (file.size > MAX_BACKUP_BYTES) throw new Error(tooLarge);
  const data = JSON.parse(await file.text());
  if (data?.version !== 2) return validateSite(data);
  const photos = new Map();
  for (const hall of data.halls ?? []) {
    for (const item of hall.items ?? []) {
      if (item.photo === undefined) continue;
      photos.set(item.id, item.photo);
      delete item.photo;
    }
  }
  const site = validateSite({ ...data, version: 1 });
  for (const hall of site.halls) {
    for (const item of hall.items) {
      if (photos.has(item.id)) item.photo = await decodePhoto(photos.get(item.id));
    }
  }
  return site;
}
