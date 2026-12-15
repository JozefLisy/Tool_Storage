export const GRID = Object.freeze({ cols: 40, rows: 28, cell: 25 });
export const COLORS = Object.freeze(['sage', 'sand', 'blue', 'rose']);
export const STORAGE_KEY = 'tool-storage.site.v1';
export const LIMITS = Object.freeze({ halls: 150, items: 2000, name: 100, notes: 2000 });
export const MAX_PHOTO_BYTES = 2_000_000;
export const hasPhotos = site => site.halls.some(hall => hall.items.some(item => item.photo));
export const id = () => globalThis.crypto?.randomUUID?.() ?? `id-${Date.now()}-${Math.random().toString(36).slice(2)}`;
export const clone = (value) => structuredClone(value);
export const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

export function rectangle(a, b, square = false) {
  let dx = b.x - a.x;
  let dy = b.y - a.y;
  if (square) {
    const side = Math.min(Math.abs(dx), Math.abs(dy));
    dx = Math.sign(dx) * side;
    dy = Math.sign(dy) * side;
  }
  return { x: Math.min(a.x, a.x + dx), y: Math.min(a.y, a.y + dy), w: Math.abs(dx), h: Math.abs(dy) };
}

export function overlaps(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function validRect(rect) {
  return ['x', 'y', 'w', 'h'].every(key => Number.isInteger(rect[key])) &&
    rect.x >= 0 && rect.y >= 0 && rect.w >= 2 && rect.h >= 2 &&
    rect.x + rect.w <= GRID.cols && rect.y + rect.h <= GRID.rows;
}

export function placementError(rect, halls, exceptId) {
  if (!validRect(rect)) return 'Hala musí mať aspoň 2 × 2 políčka a zostať v hraniciach mapy.';
  if (halls.some(hall => (exceptId === undefined || hall.id !== exceptId) && overlaps(rect, hall))) return 'Hala sa prekrýva s inou halou. Zvoľ voľné miesto.';
  return '';
}

export function findSpace(halls, w = 8, h = 6) {
  for (let y = 0; y <= GRID.rows - h; y++) {
    for (let x = 0; x <= GRID.cols - w; x++) {
      const rect = { x, y, w, h };
      if (!placementError(rect, halls)) return rect;
    }
  }
  return null;
}

export function emptySite() { return { version: 1, name: 'Môj areál', halls: [] }; }

// Retained only to recognize the untouched seed from the first prototype.
export function legacyDemoSite() {
  const tool = (sk, de, notes) => ({ id: id(), sk, de, notes });
  return { version: 1, name: 'Ukážkový areál', halls: [
    { id: id(), name: 'Hala A · Výroba', x: 4, y: 4, w: 13, h: 9, color: 'sage', items: [
      tool('Aku vŕtačka', 'Akkubohrmaschine', 'Regál A · box 02'),
      tool('Momentový kľúč', 'Drehmomentschlüssel', 'Pracovný stôl 3'),
      tool('Posuvné meradlo', 'Messschieber', 'Meracia stanica'),
    ] },
    { id: id(), name: 'Hala B · Sklad', x: 23, y: 5, w: 11, h: 12, color: 'sand', items: [
      tool('Sada vrtákov', 'Bohrersatz', 'Regál B · horná polica'),
      tool('Uhlová brúska', 'Winkelschleifer', 'Skrinka pri vstupe'),
    ] },
    { id: id(), name: 'Dielňa', x: 7, y: 19, w: 15, h: 6, color: 'blue', items: [
      tool('Skrutkovač', 'Schraubendreher', 'Vozík s náradím'),
      tool('Kliešte', 'Zange', 'Zásuvka 2'),
    ] },
  ] };
}

export function removeUntouchedDemo(site) {
  if (hasPhotos(site)) return site;
  const contents = value => JSON.stringify({
    name: value.name,
    halls: value.halls.map(hall => ({
      name: hall.name, x: hall.x, y: hall.y, w: hall.w, h: hall.h, color: hall.color,
      items: hall.items.map(item => ({ sk: item.sk, de: item.de, notes: item.notes })),
    })),
  });
  // IDs were random in the old seed. Every other field must match exactly;
  // never clear a site that contains user edits or additional objects.
  return contents(site) === contents(legacyDemoSite()) ? emptySite() : site;
}

export function validateSite(data) {
  const text = (value, max, required = false) => typeof value === 'string' && value.length <= max && (!required || value.trim().length > 0);
  if (!data || data.version !== 1 || !text(data.name, LIMITS.name, true) || !Array.isArray(data.halls) || data.halls.length > LIMITS.halls) {
    throw new Error('Údaje areálu majú nepodporovaný alebo poškodený formát.');
  }
  const ids = new Set();
  const unique = value => {
    if (!text(value, 100, true) || ids.has(value)) throw new Error('Údaje obsahujú neplatný alebo duplicitný identifikátor.');
    ids.add(value);
  };
  for (const hall of data.halls) {
    if (!hall || !validRect(hall) || !text(hall.name, LIMITS.name, true) || !COLORS.includes(hall.color) || !Array.isArray(hall.items) || hall.items.length > LIMITS.items) {
      throw new Error('Niektorá hala má neplatné údaje.');
    }
    unique(hall.id);
    for (const item of hall.items) {
      if (!item || !text(item.sk, LIMITS.name, true) || !text(item.de, LIMITS.name) || !text(item.notes, LIMITS.notes)) throw new Error('Niektorý riadok náradia má neplatné údaje.');
      unique(item.id);
      if (item.photo !== undefined && (!(item.photo instanceof Blob) || item.photo.type !== 'image/jpeg' ||
          !item.photo.size || item.photo.size > MAX_PHOTO_BYTES)) {
        throw new Error('Fotka náradia má neplatný formát alebo veľkosť.');
      }
    }
  }
  for (let i = 0; i < data.halls.length; i++) {
    if (data.halls.slice(i + 1).some(other => overlaps(data.halls[i], other))) throw new Error('Haly v údajoch sa prekrývajú.');
  }
  // Rebuild only supported fields; imported JSON never supplies application settings or markup.
  return { version: 1, name: data.name, halls: data.halls.map(hall => ({
    id: hall.id, name: hall.name, x: hall.x, y: hall.y, w: hall.w, h: hall.h, color: hall.color,
    items: hall.items.map(({ id, sk, de, notes, photo }) => ({ id, sk, de, notes, ...(photo && { photo }) })),
  })) };
}

export function recordsFor(site, hallId = null) {
  const records = [];
  for (const hall of site.halls) {
    if (hallId && hall.id !== hallId) continue;
    if (!hallId) records.push({ id: hall.id, fields: [hall.name] });
    for (const item of hall.items) {
      records.push({ id: item.id, hallId: hall.id, fields: [item.sk, item.de, item.notes] });
    }
  }
  return records;
}
