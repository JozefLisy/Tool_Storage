import test from 'node:test';
import assert from 'node:assert/strict';
import { decodeBarcode } from './barcode.js';
import { setLanguage, t } from './i18n.js';
import { detachPhotos } from './storage.js';
import { itemName, siteName, missingPhotoCount, restoreMissingPhotos, rectangle, validRect, placementError, findSpace, validateSite, legacyDemoSite, removeUntouchedDemo, emptySite, recordsFor } from './model.js';
import { makeBackup, readBackup } from './backup.js';
import { loadPhotoPreview, photoSize } from './photos.js';
import { photoButton } from './photo-dialog.js';
import { matchRecords, matchingIds } from './search-core.js';
import { markedText } from './search-results.js';

test('German is the default UI language and switching does not change inventory names', () => {
  const site = emptySite();
  const item = { sk: 'Kliešte', de: 'Zange' };
  assert.equal(t('searchTitle'), 'Suche');
  assert.equal(siteName(site), 'Mein Gelände');
  assert.equal(itemName(item), 'Zange');
  setLanguage('sk');
  assert.equal(t('searchTitle'), 'Vyhľadávanie');
  assert.equal(siteName(site), 'Môj areál');
  assert.equal(itemName(item), 'Zange');
  assert.equal(itemName({ ...item, de: '' }), 'Kliešte');
  assert.equal(siteName({ name: 'Hh' }), 'Hh');
  setLanguage('de');
});

test('drawing in either direction and constraining a square', () => {
  assert.deepEqual(rectangle({ x: 9, y: 12 }, { x: 2, y: 4 }), { x: 2, y: 4, w: 7, h: 8 });
  assert.deepEqual(rectangle({ x: 9, y: 12 }, { x: 2, y: 4 }, true), { x: 2, y: 5, w: 7, h: 7 });
});

test('map boundaries, adjacency, overlap, and editing the same hall', () => {
  const hall = { id: 'a', x: 2, y: 2, w: 8, h: 6 };
  assert.equal(placementError({ x: 10, y: 2, w: 4, h: 4 }, [hall]), '');
  assert.notEqual(placementError({ x: 9, y: 3, w: 4, h: 4 }, [hall]), '');
  assert.equal(placementError(hall, [hall], 'a'), '');
  assert.equal(validRect({ x: 39, y: 0, w: 2, h: 2 }), false);
  assert.equal(validRect({ x: 0, y: 0, w: 2.5, h: 2 }), false);
  assert.equal(findSpace([{ x: 0, y: 0, w: 40, h: 28 }]), null);
});

test('persisted data survives round-trip and rejects malformed or duplicated data', () => {
  const site = legacyDemoSite();
  assert.deepEqual(validateSite(JSON.parse(JSON.stringify(site))), site);
  assert.deepEqual(validateSite(emptySite()), emptySite());
  const duplicate = structuredClone(site);
  duplicate.halls[1].items[0].id = duplicate.halls[0].items[0].id;
  assert.throws(() => validateSite(duplicate), /Kennung/);
  const invalid = structuredClone(site);
  invalid.halls[0].w = -3;
  assert.throws(() => validateSite(invalid));
  assert.throws(() => validateSite({ ...site, version: 2 }));
  const overlap = structuredClone(site);
  overlap.halls[1].x = overlap.halls[0].x;
  overlap.halls[1].y = overlap.halls[0].y;
  assert.throws(() => validateSite(overlap), /überschneiden/);
});

test('plain and regex searches distinguish literal input, accents and invalid patterns', () => {
  const records = [
    { id: '1', fields: ['Aku vŕtačka', 'Akkubohrmaschine', 'Regál A.2'] },
    { id: '2', fields: ['Kliešte', 'Zange', 'Box 12'] },
    { id: '3', fields: ['Vrták', 'Bohrer', ''] },
  ];
  const ids = (term, regex) => [...matchingIds(matchRecords(records, term, regex))];
  assert.deepEqual(ids('vrtacka'), ['1']);
  assert.deepEqual(ids('^Aku|Zange$', true), ['1', '2']);
  assert.deepEqual(ids('bohr', true), ['1', '3']);
  assert.deepEqual(ids('A.2'), ['1']);
  assert.deepEqual(ids('.*'), []);
  assert.throws(() => matchRecords(records, '[', true), /invalidRegex/);
  assert.throws(() => matchRecords(records, 'a'.repeat(201), true), /queryTooLong/);
});

test('map search includes inventory while an open hall searches only its own rows', () => {
  const site = legacyDemoSite();
  assert.deepEqual([...matchingIds(matchRecords(recordsFor(site), 'Momentový'))], [site.halls[0].id]);
  assert.equal(matchRecords(recordsFor(site, site.halls[1].id), 'Momentový').length, 0);
  assert.equal(matchRecords(recordsFor(site, site.halls[0].id), 'Drehmoment', true).length, 1);
});

test('Fl on the map gives a destination in Hh, not only a hall count', () => {
  const site = { halls: [
    { id: 'g', name: 'Gg', items: [] },
    { id: 'h', name: 'Hh', items: [
      { id: 'fl', sk: 'Fl', de: 'Flach', notes: 'Fl' },
      { id: 'other', sk: 'Kliešte', de: 'Zange', notes: 'Box 04' },
    ] },
  ] };
  const hits = matchRecords(recordsFor(site), 'Fl');
  assert.deepEqual(hits, [{ id: 'fl', hallId: 'h', field: 0, start: 0, end: 2 }]);
  assert.deepEqual([...matchingIds(hits)], ['h']);
  assert.deepEqual([...matchingIds(hits, 'h')], ['fl']);
  assert.deepEqual(matchRecords(recordsFor(site, 'h'), 'Fl'), hits);
  assert.deepEqual(matchRecords(recordsFor(site, 'g'), 'Fl'), []);
  const [title] = matchRecords(recordsFor(site), 'Hh');
  assert.equal(title.id, 'h');
  assert.equal(title.hallId, undefined);
});

test('same names, multiple rows, German text and note regexes keep distinct destinations', () => {
  const tool = id => ({ id, sk: 'Kladivo', de: 'Hammer', notes: 'Regál R-12' });
  const site = { halls: [
    { id: 'a', name: 'Kladivo', items: [tool('1'), tool('2')] },
    { id: 'b', name: 'Dielňa', items: [tool('3')] },
  ] };
  const records = recordsFor(site);
  const hits = matchRecords(records, 'Kladivo');
  assert.equal(hits.length, 4);
  assert.deepEqual([...matchingIds(hits)], ['a', 'b']);
  assert.deepEqual(hits.map(hit => hit.id), ['a', '1', '2', '3']);
  const notes = matchRecords(records, 'R-\\d+', true);
  assert.deepEqual(notes.map(hit => [hit.hallId, hit.id]), [['a','1'], ['a','2'], ['b','3']]);
  assert.equal(markedText('Regál R-12', notes[1], 2), 'Regál <mark>R-12</mark>');
  assert.equal(matchRecords(records, '^Hammer$', true)[2].field, 0);
});

test('highlighting respects original accents and treats all text as text', () => {
  const sk = '<b>Vr\u030Atac\u030Cka</b>';
  const [hit] = matchRecords([{ id: 'tool', fields: [sk] }], 'vrtacka');
  assert.equal(markedText(sk, hit), '&lt;b&gt;<mark>Vr\u030Atac\u030Cka</mark>&lt;/b&gt;');
  const note = 'x'.repeat(100) + '<img>' + 'y'.repeat(100);
  const [match] = matchRecords([{ id: 'x', fields: [note] }], '<img>');
  assert.match(markedText(note, match, 0, true), /^…x{28}<mark>&lt;img&gt;<\/mark>y{48}…$/);
  const [zero] = matchRecords([{ id: 'x', fields: [note] }], '^', true);
  assert.doesNotMatch(markedText(note, zero), /<mark>|<img>/);
});

test('only the unchanged legacy seed is cleared; saved user data is preserved', () => {
  const untouched = validateSite(JSON.parse(JSON.stringify(legacyDemoSite())));
  assert.deepEqual(removeUntouchedDemo(untouched), emptySite());
  const empty = emptySite();
  assert.equal(removeUntouchedDemo(empty), empty);
  const changes = [
    site => { site.name = 'Môj vlastný areál'; },
    site => { site.halls[0].name = 'Moja hala'; },
    site => { site.halls[0].x += 1; },
    site => { site.halls[0].w -= 1; },
    site => { site.halls[0].color = 'rose'; },
    site => { site.halls[0].items[0].notes = 'Moja poznámka'; },
    site => { site.halls[0].items[0].sk = 'Moje náradie'; },
    site => { site.halls[0].items[0].de = 'Mein Werkzeug'; },
    site => { site.halls[0].items[0].barcode = '0001'; },
    site => { site.halls[0].items.push({ id: 'my-tool', sk: 'Moje náradie', de: '', notes: '' }); },
    site => { site.halls.push({ id: 'my-hall', name: 'Moja hala', x: 0, y: 0, w: 2, h: 2, color: 'sage', items: [] }); },
    site => { site.halls.pop(); },
  ];
  for (const change of changes) {
    const stored = legacyDemoSite();
    change(stored);
    const restored = validateSite(JSON.parse(JSON.stringify(stored)));
    assert.equal(removeUntouchedDemo(restored), restored);
  }
});

test('camera photos keep their aspect ratio without upscaling', () => {
  assert.deepEqual(photoSize(4032, 3024), [1600, 1200]);
  assert.deepEqual(photoSize(3024, 4032), [1200, 1600]);
  assert.deepEqual(photoSize(640, 480), [640, 480]);
});

test('photo survives edits and structured cloning, prevents seed cleanup and stays out of search', async () => {
  const site = legacyDemoSite();
  const item = site.halls[0].items[0];
  const before = recordsFor(site);
  item.photo = new Blob(['jpeg data'], { type: 'image/jpeg' });
  const restored = removeUntouchedDemo(validateSite(structuredClone(site)));
  const copy = restored.halls[0].items[0];
  assert.equal(await copy.photo.text(), 'jpeg data');
  assert.deepEqual(recordsFor(restored), before);
  assert.deepEqual(recordsFor(restored, site.halls[0].id)[0].fields, [item.de, item.sk, item.notes]);
  assert.match(photoButton(copy.photo, item.sk, item.id), /Foto anzeigen/);
  assert.match(photoButton(null, item.sk, item.id), /Fotografieren/);
  assert.doesNotMatch(photoButton(copy.photo, '<img>', 'a"b'), /<img|a"b|jpeg data/);
});

test('stored JPEG preview works without object URLs and a closed preview cannot replace the next photo', async context => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'FileReader');
  context.after(() => {
    if (descriptor) Object.defineProperty(globalThis, 'FileReader', descriptor);
    else delete globalThis.FileReader;
  });
  const photo = new Blob(['jpeg'], { type: 'image/jpeg' });
  const data = 'data:image/jpeg;base64,anBlZw==';
  globalThis.FileReader = class {
    readAsDataURL(blob) {
      assert.equal(blob, photo);
      this.result = data;
      queueMicrotask(() => this.onload());
    }
  };
  const create = context.mock.method(URL, 'createObjectURL', () => { throw new Error('URL unavailable'); });
  const preview = { naturalWidth: 16, naturalHeight: 8, async decode() {} };
  const first = new AbortController();
  await loadPhotoPreview(preview, photo, first.signal);
  assert.equal(preview.src, data);
  const late = loadPhotoPreview(preview, photo, first.signal);
  first.abort();
  preview.src = 'next image';
  await late;
  assert.equal(preview.src, 'next image');
  assert.equal(create.mock.callCount(), 0);
});

test('preview releases its alternative URL and rejects undecodable photos', async context => {
  // Node has no FileReader. Force the read failure on runtimes that provide one too.
  if (globalThis.FileReader) {
    context.mock.method(FileReader.prototype, 'readAsDataURL', () => { throw new Error('read failed'); });
  }
  const revoke = context.mock.method(URL, 'revokeObjectURL');
  const controller = new AbortController();
  const photo = new Blob(['jpeg'], { type: 'image/jpeg' });
  const preview = { naturalWidth: 1, naturalHeight: 1, async decode() {} };
  await loadPhotoPreview(preview, photo, controller.signal);
  assert.match(preview.src, /^blob:/);
  controller.abort();
  assert.equal(revoke.mock.calls[0].arguments[0], preview.src);

  const corrupt = new AbortController();
  preview.naturalWidth = 0;
  await assert.rejects(loadPhotoPreview(preview, photo, corrupt.signal));
  corrupt.abort();
  assert.equal(revoke.mock.callCount(), 2);
});

test('database JPEGs get independent bytes before another item or an undo can overwrite the record', async () => {
  const site = legacyDemoSite();
  const [good, lost, broken] = site.halls[0].items;
  const bytes = new Uint8Array([255, 216, 255, 65, 66]);
  const original = new Blob([bytes], { type: 'image/jpeg' });
  good.photo = original;
  lost.photo = original.slice(0, original.size, original.type);
  lost.photo.arrayBuffer = async () => { throw new DOMException('File missing', 'NotFoundError'); };
  broken.photo = new Blob([], { type: 'image/jpeg' });
  const result = await detachPhotos(site);
  assert.notEqual(good.photo, original);
  assert.deepEqual(new Uint8Array(await good.photo.arrayBuffer()), bytes);
  assert.equal(missingPhotoCount(validateSite(result)), 2);
  assert.equal(lost.photoMissing, true);
  assert.equal(broken.photoMissing, true);
  assert.ok(!('photo' in lost));
  assert.equal(removeUntouchedDemo(result), result);
});

test('photo recovery matches only unreadable entries by ID and retains newer data', async () => {
  const original = legacyDemoSite();
  const current = structuredClone(original);
  const [missing, working, removed] = current.halls[0].items;
  missing.photoMissing = true;
  missing.de = 'Neuer Name';
  missing.barcode = '0002';
  missing.notes = 'New notes';
  working.photo = new Blob(['new'], { type: 'image/jpeg' });
  for (const item of original.halls[0].items) item.photo = new Blob(['old'], { type: 'image/jpeg' });
  const wrongIds = legacyDemoSite();
  wrongIds.halls[0].items[0].photo = original.halls[0].items[0].photo;
  assert.equal(restoreMissingPhotos(current, wrongIds), 0);
  assert.equal(restoreMissingPhotos(current, original), 1);
  assert.equal(restoreMissingPhotos(current, original), 0);
  assert.equal(await missing.photo.text(), 'old');
  assert.equal(await working.photo.text(), 'new');
  assert.equal(removed.photo, undefined);
  assert.deepEqual([missing.de, missing.barcode, missing.notes], ['Neuer Name', '0002', 'New notes']);
  assert.equal(missingPhotoCount(current), 0);
});

test('incomplete backups retain recovery markers until a replacement is saved', async () => {
  const site = legacyDemoSite();
  site.halls[0].items[0].photoMissing = true;
  const file = await makeBackup(site);
  assert.equal(JSON.parse(await file.text()).version, 3);
  const restored = await readBackup(file);
  assert.equal(missingPhotoCount(restored), 1);
  assert.equal(removeUntouchedDemo(restored), restored);
  restored.halls[0].items[0].photo = new Blob(['replacement'], { type: 'image/jpeg' });
  assert.equal(missingPhotoCount(validateSite(restored)), 0);
});

test('invalid photos and invalid photo backups are rejected', async () => {
  const site = legacyDemoSite();
  const item = site.halls[0].items[0];
  for (const invalid of ['https://example.com/a.jpg', {}, null, new Blob([], { type: 'image/jpeg' }),
    new Blob(['not a JPEG'], { type: 'text/html' }), new Blob([new Uint8Array(2_000_001)], { type: 'image/jpeg' })]) {
    item.photo = invalid;
    assert.throws(() => validateSite(site), /Werkzeugfoto/);
  }
  for (const invalid of ['https://example.com/a.jpg', 'data:image/svg+xml;base64,QQ==', 'data:image/jpeg;base64,QQ==']) {
    item.photo = invalid;
    const file = new Blob([JSON.stringify({ ...site, version: 2 })]);
    await assert.rejects(readBackup(file), /Foto/);
  }
});

test('existing version 1 JSON backups still round-trip without photos', async () => {
  const site = legacyDemoSite();
  const file = await makeBackup(site);
  assert.deepEqual(JSON.parse(await file.text()), site);
  assert.deepEqual(await readBackup(file), site);
});

test('a barcode preserves leading zeros in storage, backups, search, highlighting and removal', async () => {
  const site = legacyDemoSite();
  const hall = site.halls[0];
  const item = hall.items[0];
  item.barcode = '00123-A';
  const restored = validateSite(JSON.parse(JSON.stringify(site)));
  const file = await makeBackup(restored);
  assert.equal(JSON.parse(await file.text()).version, 3);
  assert.deepEqual(await readBackup(file), site);
  const hits = matchRecords(recordsFor(restored), '00123');
  assert.deepEqual(hits, [{ id: item.id, hallId: hall.id, field: 3, start: 0, end: 5 }]);
  assert.deepEqual(matchRecords(recordsFor(site, hall.id), '^00[0-9]{3}', true), hits);
  assert.equal(markedText(item.barcode, hits[0], 3), '<mark>00123</mark>-A');
  assert.deepEqual(matchRecords(recordsFor(site, site.halls[1].id), '00123'), []);
  item.barcode = '';
  assert.ok(!('barcode' in validateSite(site).halls[0].items[0]));
  for (const invalid of [42, {}, '1\n2', 'A'.repeat(129)]) {
    item.barcode = invalid;
    assert.throws(() => validateSite(site));
  }
});

test('legacy SK-only rows remain readable in both older backup versions', async () => {
  const site = legacyDemoSite();
  site.halls[0].items[0].de = '';
  for (const version of [1, 2]) {
    const file = new Blob([JSON.stringify({ ...site, version })]);
    assert.deepEqual(await readBackup(file), site);
  }
});

function checkLabel(pattern, expected) {
  const width = (pattern.length + 24) * 4, height = 80;
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  const rotated = data.slice();
  assert.equal(decodeBarcode({ data, width, height }), '');
  for (let x = 0; x < width; x++) {
    if (pattern[Math.floor(x / 4) - 12] !== '1') continue;
    for (let y = 0; y < height; y++) {
      const offset = (y * width + x) * 4;
      const vertical = (x * height + y) * 4;
      data.fill(0, offset, offset + 3);
      rotated.fill(0, vertical, vertical + 3);
    }
  }
  assert.equal(decodeBarcode({ data, width, height }), expected);
  assert.equal(decodeBarcode({ data: rotated, width: height, height: width }), expected);
}

test('reads EAN-8 and Code 128 in both orientations and rejects blank images', () => {
  checkLabel(['101', '0001011', '0101111', '0111101', '0110111', '01010',
    '1001110', '1110010', '1000100', '1011100', '101'].join(''), '96385074');
  // Code 128 B: start, A, B, C, checksum 1, stop.
  const widths = ['211214', '111323', '131123', '131321', '222122', '2331112'].join('');
  checkLabel([...widths].map((n, i) => (i % 2 ? '0' : '1').repeat(Number(n))).join(''), 'ABC');
});
