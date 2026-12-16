import { t } from './i18n.js';
import { clone, hasPhotos, missingPhotoCount, validateSite } from './model.js';
import { decodePhoto, encodePhoto } from './photos.js';

const MAX_BACKUP_BYTES = 128_000_000;

export async function makeBackup(site) {
  const data = clone(site);
  // Older readers would silently strip unknown fields. Use their formats only for compatible data.
  if (hasPhotos(data)) {
    data.version = 2;
    let bytes = 0;
    for (const hall of data.halls) {
      for (const item of hall.items) {
        if (!item.photo) continue;
        bytes += 4 * Math.ceil(item.photo.size / 3);
        if (bytes > MAX_BACKUP_BYTES) throw new Error(t('tooLarge'));
        item.photo = await encodePhoto(item.photo);
      }
    }
  }
  if (missingPhotoCount(data) || data.halls.some(hall => hall.items.some(item => item.barcode))) data.version = 3;
  const file = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  if (file.size > MAX_BACKUP_BYTES) throw new Error(t('tooLarge'));
  return file;
}

export async function readBackup(file) {
  if (file.size > MAX_BACKUP_BYTES) throw new Error(t('tooLarge'));
  const data = JSON.parse(await file.text());
  if (data?.version !== 2 && data?.version !== 3) return validateSite(data);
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
