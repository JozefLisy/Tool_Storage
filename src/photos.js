import { t } from './i18n.js';
import { MAX_PHOTO_BYTES } from './model.js';

const MAX_SIDE = 1600;
const JPEG_PREFIX = 'data:image/jpeg;base64,';

export function photoSize(width, height) {
  const scale = Math.min(1, MAX_SIDE / Math.max(width, height));
  return [width, height].map(size => Math.max(1, Math.round(size * scale)));
}

async function withImage(blob, action) {
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return await action(image);
  } finally { URL.revokeObjectURL(url); }
}

export function withPhotoCanvas(file, action) {
  if (!file.size || !file.type.startsWith('image/') || file.type === 'image/svg+xml') {
    throw new Error(t('pickPhoto'));
  }
  return withImage(file, async image => {
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = photoSize(image.naturalWidth, image.naturalHeight);
    try {
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      return await action(canvas);
    } finally { canvas.width = canvas.height = 0; }
  });
}

export function preparePhoto(file) {
  return withPhotoCanvas(file, async canvas => {
    for (const quality of [.84, .68, .5]) {
      const jpeg = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', quality));
      if (jpeg?.size && jpeg.size <= MAX_PHOTO_BYTES) return jpeg;
    }
    throw new Error(t('resizeFailed'));
  });
}

export function encodePhoto(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reader.onabort = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

// The preview is a single, size-limited JPEG. Read its bytes directly so displaying
// a stored photo doesn't depend on a working blob: URL for an IndexedDB file.
export async function loadPhotoPreview(preview, photo, signal) {
  async function display(src) {
    if (signal.aborted) return;
    preview.src = src;
    await preview.decode();
    if (!preview.naturalWidth || !preview.naturalHeight) throw new Error('Empty image');
  }

  try {
    await display(await encodePhoto(photo));
  } catch {
    if (signal.aborted) return;
    const url = URL.createObjectURL(photo);
    signal.addEventListener('abort', () => URL.revokeObjectURL(url), { once: true });
    await display(url);
  }
}

export async function decodePhoto(value) {
  try {
    if (typeof value !== 'string' || !value.startsWith(JPEG_PREFIX) ||
        value.length > JPEG_PREFIX.length + Math.ceil(MAX_PHOTO_BYTES / 3) * 4) throw new Error();
    const raw = atob(value.slice(JPEG_PREFIX.length));
    if (!raw.startsWith('\xff\xd8\xff') || raw.length > MAX_PHOTO_BYTES) throw new Error();
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < bytes.length; i++) bytes[i] = raw.charCodeAt(i);
    const image = new Image();
    image.src = value;
    await image.decode();
    if (!image.naturalWidth || !image.naturalHeight ||
        Math.max(image.naturalWidth, image.naturalHeight) > MAX_SIDE) throw new Error();
    return new Blob([bytes], { type: 'image/jpeg' });
  } catch { throw new Error(t('badPhotoBackup')); }
}
