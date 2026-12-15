import test from 'node:test';
import assert from 'node:assert/strict';
import { rectangle, validRect, placementError, findSpace, validateSite, legacyDemoSite, removeUntouchedDemo, emptySite, recordsFor } from './model.js';
import { makeBackup, readBackup } from './backup.js';
import { photoSize } from './photos.js';
import { photoButton } from './photo-dialog.js';
import { matchRecords } from './search-core.js';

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
  assert.throws(() => validateSite(duplicate), /identifikátor/);
  const invalid = structuredClone(site);
  invalid.halls[0].w = -3;
  assert.throws(() => validateSite(invalid));
  assert.throws(() => validateSite({ ...site, version: 2 }));
  const overlap = structuredClone(site);
  overlap.halls[1].x = overlap.halls[0].x;
  overlap.halls[1].y = overlap.halls[0].y;
  assert.throws(() => validateSite(overlap), /prekrývajú/);
});

test('plain and regex searches distinguish literal input, accents and invalid patterns', () => {
  const records = [
    { id: '1', fields: ['Aku vŕtačka', 'Akkubohrmaschine', 'Regál A.2'] },
    { id: '2', fields: ['Kliešte', 'Zange', 'Box 12'] },
    { id: '3', fields: ['Vrták', 'Bohrer', ''] },
  ];
  assert.deepEqual(matchRecords(records, 'vrtacka'), ['1']);
  assert.deepEqual(matchRecords(records, '^Aku|Zange$', true), ['1', '2']);
  assert.deepEqual(matchRecords(records, 'bohr', true), ['1', '3']);
  assert.deepEqual(matchRecords(records, 'A.2'), ['1']);
  assert.deepEqual(matchRecords(records, '.*'), []);
  assert.throws(() => matchRecords(records, '[', true), /Neplatný/);
  assert.throws(() => matchRecords(records, 'a'.repeat(201), true), /200/);
});

test('map search includes inventory while an open hall searches only its own rows', () => {
  const site = legacyDemoSite();
  assert.deepEqual(matchRecords(recordsFor(site), 'Momentový'), [site.halls[0].id]);
  assert.equal(matchRecords(recordsFor(site, site.halls[1].id), 'Momentový').length, 0);
  assert.equal(matchRecords(recordsFor(site, site.halls[0].id), 'Drehmoment', true).length, 1);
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
  assert.deepEqual(recordsFor(restored, site.halls[0].id)[0].fields, [item.sk, item.de, item.notes]);
  assert.match(photoButton(copy.photo, item.sk, item.id), /Zobraziť fotku/);
  assert.match(photoButton(null, item.sk, item.id), /Odfotiť/);
  assert.doesNotMatch(photoButton(copy.photo, '<img>', 'a"b'), /<img|a"b|jpeg data/);
});

test('invalid photos and invalid photo backups are rejected', async () => {
  const site = legacyDemoSite();
  const item = site.halls[0].items[0];
  for (const invalid of ['https://example.com/a.jpg', {}, null, new Blob([], { type: 'image/jpeg' }),
    new Blob(['not a JPEG'], { type: 'text/html' }), new Blob([new Uint8Array(2_000_001)], { type: 'image/jpeg' })]) {
    item.photo = invalid;
    assert.throws(() => validateSite(site), /Fotka/);
  }
  for (const invalid of ['https://example.com/a.jpg', 'data:image/svg+xml;base64,QQ==', 'data:image/jpeg;base64,QQ==']) {
    item.photo = invalid;
    const file = new Blob([JSON.stringify({ ...site, version: 2 })]);
    await assert.rejects(readBackup(file), /fotku/);
  }
});

test('existing version 1 JSON backups still round-trip without photos', async () => {
  const site = legacyDemoSite();
  const file = await makeBackup(site);
  assert.deepEqual(JSON.parse(await file.text()), site);
  assert.deepEqual(await readBackup(file), site);
});
