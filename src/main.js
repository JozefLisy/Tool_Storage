import { barcodeField, bindBarcodeField } from './barcode-field.js';
import { t, LANGUAGE_KEY, language, setLanguage, translatePage } from './i18n.js';
import './style.css';
import { registerSW } from 'virtual:pwa-register';
import { GRID, COLORS, STORAGE_KEY, LIMITS, id, clone, emptySite, removeUntouchedDemo, validateSite, placementError, findSpace, recordsFor, hasPhotos, itemName, siteName, missingPhotoCount, restoreMissingPhotos } from './model.js';
import { DATABASE_MARKER, readDatabase, persistSite } from './storage.js';
import { makeBackup, readBackup } from './backup.js';
import { createPhotoDialog, photoButton } from './photo-dialog.js';
import { createMap } from './map.js';
import { createSearch } from './search.js';
import { matchingIds } from './search-core.js';
import { markedText, renderHitList } from './search-results.js';
import { byId, esc, icon } from './ui.js';

if (!import.meta.env.DEV) registerSW({ immediate: true, onRegisterError: error => console.error(error) });

try { setLanguage(localStorage.getItem(LANGUAGE_KEY)); }
catch { /* The interface still works with a session-only language. */ }
translatePage();

let site;
let storageLocked = false;
let invalidStoredData = null;
let saved = true;
let saving = false;
let loadError = '';
try {
  const raw = localStorage.getItem(STORAGE_KEY);
  let shouldPersist = raw === null;
  if (raw === DATABASE_MARKER) {
    try { site = validateSite(await readDatabase()); }
    catch {
      site = emptySite(); storageLocked = true;
      loadError = 'readDatabaseError';
    }
  } else if (raw === null) {
    site = emptySite();
  } else {
    try {
      const stored = validateSite(JSON.parse(raw));
      site = removeUntouchedDemo(stored);
      shouldPersist = site !== stored;
    }
    catch {
      site = emptySite(); storageLocked = true; invalidStoredData = raw;
      loadError = 'readError';
    }
  }
  if (shouldPersist) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(site)); }
    catch { saved = false; loadError = 'storageUnavailable'; }
  }
} catch {
  site = emptySite(); saved = false;
  loadError = 'storageUnavailable';
}

let hallId = readRoute();
let mode = 'view';
let selectedId = null;
let matches = null;
let searchHits = null;
let mapQuery = null;
let openWhenReady = false;
let searchError = '';
let searchBusy = false;
let activePanel = null;
let editorContext = null;
let confirmAction = null;
let confirmPinRequired = false;
let toastTimer;
const history = [];
const editor = byId('editor-dialog');
const editorForm = byId('editor-form');
const confirmDialog = byId('confirm-dialog');
const confirmPin = byId('confirm-pin');
const queryInput = byId('search-input');
const regexInput = byId('regex-mode');
const photoDialog = createPhotoDialog();
const panels = new Map([...document.querySelectorAll('.floating-control')].map(root => {
  const trigger = root.querySelector('.floating-trigger');
  const panel = byId(trigger.getAttribute('aria-controls'));
  return [trigger.id, { root, trigger, panel }];
}));

const map = createMap({
  getState: () => ({ site, mode, selectedId, matches }),
  onCreate: rect => openHallEditor(null, rect),
  onSelect: selected => { selectedId = selected; renderSelection(); renderMenu(); },
  onOpen: navigate,
  onMessage: toast,
  onMove: (movingId, rect) => {
    const error = placementError(rect, site.halls, movingId);
    if (error) { toast(error); return; }
    const next = clone(site);
    Object.assign(next.halls.find(hall => hall.id === movingId), rect);
    return commit(next, t('layoutSaved'));
  },
});

const search = createSearch(showMatches);

function showMatches({ hits, error = '', busy = false }) {
  searchHits = hits;
  matches = hits ? matchingIds(hits, hallId) : null;
  searchError = error;
  searchBusy = busy;
  renderResults();
  if (!busy && openWhenReady) {
    openWhenReady = false;
    if (hits?.length) openResult(hits[0]);
  }
}

function readRoute() {
  const route = new URLSearchParams(location.hash.slice(1)).get('hala');
  return site.halls.some(hall => hall.id === route) ? route : null;
}
function currentHall() { return site.halls.find(hall => hall.id === hallId); }
function toast(message) {
  byId('toast').textContent = message;
  byId('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { byId('toast').hidden = true; }, 3500);
}
function showStorageState() {
  byId('save-status').textContent = storageLocked ? t('locked') : saved ? t('saved') : t('unsaved');
  byId('save-status').classList.toggle('is-error', !saved || storageLocked);
  byId('storage-error').textContent = loadError ? t(loadError) : '';
  byId('storage-error').hidden = !loadError;
  const missing = missingPhotoCount(site);
  byId('missing-photos').hidden = !missing;
  byId('missing-count').textContent = missing ? t('missingPhotos', missing) : '';
}

async function commit(next, message, { remember = true, replace = false, requirePersist = false } = {}) {
  if (saving) return false;
  if (storageLocked && !replace) { toast(t('protectData')); return false; }
  const validated = validateSite(next);
  saving = true;
  try {
    await persistSite(validated, { replace });
    saved = true; loadError = '';
  } catch {
    if (requirePersist || replace || hasPhotos(site) || hasPhotos(validated) || missingPhotoCount(site)) {
      toast(t('saveFailed'));
      return false;
    }
    saved = false;
    loadError = 'storageFull';
  } finally { saving = false; }
  if (remember) {
    history.push(site);
    if (history.length > 30) history.shift();
  } else {
    history.pop();
  }
  site = validated;
  storageLocked = false;
  invalidStoredData = null;
  if (hallId && !currentHall()) hallId = null;
  if (!hallId && location.hash) window.history.replaceState(null, '', location.pathname + location.search);
  if (selectedId && !site.halls.some(hall => hall.id === selectedId)) selectedId = null;
  render();
  if (message) toast(message);
  return true;
}

function navigate(nextId = null, push = true, result = null) {
  // Reuse the completed map search. Selecting a hall name opens its whole inventory.
  const source = !hallId && nextId && matches?.has(nextId);
  const target = source && (result ?? searchHits.find(hit => hit.hallId === nextId));
  const rows = target?.hallId ? searchHits.filter(hit => hit.hallId === nextId) : null;
  const restore = !nextId && hallId && mapQuery;
  const remember = source ? { text: queryInput.value, regex: regexInput.checked } : null;
  map.cancel(); closePanel();
  if (!rows) clearSearch(false);
  mapQuery = remember;
  if (restore) {
    queryInput.value = restore.text;
    regexInput.checked = restore.regex;
  }
  hallId = nextId && site.halls.some(hall => hall.id === nextId) ? nextId : null;
  mode = 'view'; selectedId = null;
  if (push) window.history.pushState(null, '', hallId ? `#hala=${encodeURIComponent(hallId)}` : location.pathname + location.search);
  render(rows);
  if (rows) revealRow(target.id);
  else byId('page-title').focus({ preventScroll: true });
}

function closePanel(restore = false) {
  openWhenReady = false;
  if (!activePanel) return;
  const previous = activePanel;
  activePanel = null;
  previous.panel.hidden = true;
  previous.trigger.setAttribute('aria-expanded', 'false');
  if (restore) previous.trigger.focus({ preventScroll: true });
}
for (const control of panels.values()) {
  control.trigger.addEventListener('click', () => {
    if (activePanel === control) { closePanel(true); return; }
    closePanel(); activePanel = control; renderMenu();
    control.panel.hidden = false;
    control.trigger.setAttribute('aria-expanded', 'true');
    (control.trigger.id === 'search-toggle' ? queryInput : control.panel.querySelector('[data-action]')).focus({ preventScroll: true });
  });
  control.panel.querySelector('[data-close-panel]').addEventListener('click', () => closePanel(true));
}
document.addEventListener('pointerdown', event => { if (activePanel && !activePanel.root.contains(event.target)) closePanel(); });
document.addEventListener('focusin', event => { if (activePanel && !activePanel.root.contains(event.target)) closePanel(); });
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || editor.open || confirmDialog.open || byId('photo-dialog').open) return;
  if (activePanel) { event.preventDefault(); closePanel(true); }
  else if (mode !== 'view') { event.preventDefault(); setMode('view'); }
});

function menuOption(action, name, description, glyph = 'plus', danger = false) {
  return `<button type="button" class="menu-option${danger ? ' danger' : ''}" data-action="${action}"><span class="menu-icon">${icon(glyph)}</span><span><strong>${esc(name)}</strong><small>${esc(description)}</small></span></button>`;
}
function renderMenu() {
  const hall = currentHall();
  byId('action-context').textContent = hall ? t('hallActions') : t('mapTitle');
  byId('add-heading').textContent = hall ? t('hallMenu') : t('siteMenu');
  byId('search-context').textContent = hall ? t('searchHall') : t('searchSite');
  queryInput.placeholder = hall ? t('hallPlaceholder') : t('mapPlaceholder');
  const html = hall ? [
    menuOption('add-item', t('addItem'), t('addItemInfo'), 'plus'),
    menuOption('edit-hall', t('editHall'), t('hallInfo'), 'edit'),
    '<div class="menu-separator"></div>',
    menuOption('delete-hall', t('deleteHall'), t('deleteHallInfo'), 'trash', true),
  ] : [
    menuOption('draw', t('drawHall'), t('drawHallInfo'), 'plus'),
    menuOption('add-sized', t('sizeHall'), t('sizeHallInfo'), 'map'),
    menuOption(mode === 'edit' ? 'finish' : 'edit-map', mode === 'edit' ? t('finishEditing') : t('editMap'), t('editMapInfo'), 'move'),
    ...(selectedId ? [menuOption('edit-selected', t('editSelected'), t('editSelectedInfo'), 'edit'), menuOption('open-selected', t('openSelected'), t('openSelectedInfo'), 'box')] : []),
    '<div class="menu-separator"></div>',
    menuOption('rename-site', t('renameSite'), siteName(site), 'edit'),
    menuOption('export', t('download'), t('downloadInfo'), 'save'),
    ...(missingPhotoCount(site) ? [menuOption('recover-photos', t('recoverPhotos'), t('recoverInfo'), 'photo')] : []),
    menuOption('import', t('restore'), t('restoreInfo'), 'box'),
    '<div class="menu-separator"></div>',
    menuOption('clear-data', t('clear'), t('clearInfo'), 'trash', true),
  ];
  byId('action-content').innerHTML = html.join('');
}

byId('add-panel').querySelector('.language-picker').addEventListener('click', event => {
  const nextLanguage = event.target.closest('[data-lang]')?.dataset.lang;
  if (!nextLanguage || language === nextLanguage) return;
  setLanguage(nextLanguage);
  byId('toast').hidden = true;
  try { localStorage.setItem(LANGUAGE_KEY, language); }
  catch { toast(t('languageNotSaved')); }
  translatePage();
  render();
});

function setMode(nextMode) {
  map.cancel(); mode = nextMode;
  if (mode !== 'edit') selectedId = null;
  clearSearch(false); render();
}
byId('action-content').addEventListener('click', event => {
  const action = event.target.closest('[data-action]')?.dataset.action;
  if (!action) return;
  closePanel();
  const hall = currentHall();
  const commands = {
    draw: () => { setMode('draw'); toast(t('drawIntro')); },
    'add-sized': () => {
      const rect = findSpace(site.halls) ?? findSpace(site.halls, 2, 2);
      if (!rect) { toast(t('noSpace')); return; }
      openHallEditor(null, rect);
    },
    'edit-map': () => setMode('edit'), finish: () => setMode('view'),
    'edit-selected': () => openHallEditor(site.halls.find(value => value.id === selectedId)),
    'open-selected': () => navigate(selectedId),
    'edit-hall': () => openHallEditor(hall),
    'add-item': () => openItemEditor(),
    'rename-site': () => openEditor({ kind: 'site' }, t('siteName'), field('name', t('siteName'), siteName(site), { required: true })),
    export: exportBackup,
    'recover-photos': choosePhotoBackup,
    import: () => { byId('import-file').value = ''; byId('import-file').click(); },
    'clear-data': () => confirmChange(t('clearTitle'), t('clearMessage'), t('clear'), async () => {
      if (await commit(emptySite(), t('cleared'), { replace: true, requirePersist: true })) {
        mode = 'view'; selectedId = null; navigate();
      }
    }, { requirePin: true }),
    'delete-hall': () => confirmChange(t('deleteHallTitle'), t('deleteHallMessage', hall.name, hall.items.length), t('deleteHall'), () => { const next = clone(site); next.halls = next.halls.filter(value => value.id !== hall.id); commit(next, t('hallRemoved')); }, { requirePin: true }),
  };
  commands[action]?.();
});

function field(name, label, value = '', { type = 'text', required = false, min, max = LIMITS.name } = {}) {
  return `<div class="field"><label for="field-${name}">${esc(label)}</label><input id="field-${name}" name="${name}" type="${type}" value="${esc(value)}" ${required ? 'required' : ''} ${type === 'number' ? `min="${min}" max="${max}" step="1"` : `maxlength="${max}"`} autocomplete="off" /></div>`;
}
function openEditor(context, title, html) {
  editorContext = context;
  byId('editor-title').textContent = title;
  byId('editor-fields').innerHTML = html;
  byId('editor-error').hidden = true;
  editor.showModal();
  editor.querySelector('input, textarea')?.focus();
}
function openHallEditor(hall = null, rect = null) {
  if (!hall && site.halls.length >= LIMITS.halls) { toast(t('hallLimit', LIMITS.halls)); return; }
  const values = hall ?? { name: '', color: 'sage', ...rect };
  const colors = { sage: t('sage'), sand: t('sand'), blue: t('blue'), rose: t('rose') };
  openEditor({ kind: 'hall', id: hall?.id }, hall ? t('editHall') : t('newHall'),
    field('name', t('hallName'), values.name, { required: true }) +
    `<div class="field-grid">${field('x', t('x'), values.x, { type: 'number', required: true, min: 0, max: GRID.cols - 2 })}${field('y', t('y'), values.y, { type: 'number', required: true, min: 0, max: GRID.rows - 2 })}${field('w', t('width'), values.w, { type: 'number', required: true, min: 2, max: GRID.cols })}${field('h', t('height'), values.h, { type: 'number', required: true, min: 2, max: GRID.rows })}</div>` +
    `<p class="field-hint">${t('hallHint')}</p>` +
    `<fieldset><legend>${t('hallColor')}</legend><div class="color-options">${COLORS.map(color => `<label class="color-option"><input type="radio" name="color" value="${color}" ${color === values.color ? 'checked' : ''} /><span><i class="swatch ${color}"></i>${colors[color]}</span></label>`).join('')}</div></fieldset>`);
}
function openItemEditor(item = null) {
  const hall = currentHall();
  if (!hall) return;
  if (!item && hall.items.length >= LIMITS.items) { toast(t('itemLimit', LIMITS.items)); return; }
  openEditor({ kind: 'item', id: item?.id, hallId: hall.id, photo: item?.photo }, item ? t('editItem') : t('newItem'),
    field('de', t('germanName') + ' *', item?.de ?? '', { required: true }) +
    field('sk', t('slovakName') + ' *', item?.sk ?? '', { required: true }) +
    `<div class="field"><label for="field-notes">${t('notes')}</label><textarea id="field-notes" name="notes" maxlength="${LIMITS.notes}" placeholder="${t('notesHint')}">${esc(item?.notes ?? '')}</textarea></div>` +
    barcodeField(item?.barcode) +
    `<div id="editor-photo-field">${photoButton(item?.photo, item ? itemName(item) : t('newItem'))}</div>`);
  for (const lang of ['de', 'sk']) {
    const input = byId(`field-${lang}`);
    input.lang = lang;
    input.addEventListener('invalid', () => input.setCustomValidity(t('requireNames')));
    input.addEventListener('input', () => input.setCustomValidity(''));
  }
  bindBarcodeField(editor);
}
editorForm.addEventListener('click', event => {
  if (!event.target.closest('#editor-photo')) return;
  const context = editorContext;
  const name = byId('field-de').value.trim() || byId('field-sk').value.trim() || t('newItem');
  photoDialog.open({
    name, original: context.photo, editing: true,
    onSave: photo => {
      context.photo = photo;
      byId('editor-photo-field').innerHTML = photoButton(photo, name) +
        `<p class="field-hint">${t('photoReady')}</p>`;
    },
  });
});
editor.addEventListener('cancel', event => { if (saving) event.preventDefault(); });
editorForm.addEventListener('submit', async event => {
  event.preventDefault();
  if (saving || editorForm.querySelector('[type=submit]').disabled) return;
  const fields = new FormData(editorForm);
  const text = name => String(fields.get(name) ?? '').trim();
  const next = clone(site);
  let message;
  try {
    if (editorContext.kind === 'hall') {
      if (!text('name')) throw new Error(t('requireHall'));
      const values = { name: text('name'), color: text('color'), x: Number(fields.get('x')), y: Number(fields.get('y')), w: Number(fields.get('w')), h: Number(fields.get('h')) };
      const error = placementError(values, next.halls, editorContext.id);
      if (error) throw new Error(error);
      if (editorContext.id) Object.assign(next.halls.find(hall => hall.id === editorContext.id), values);
      else next.halls.push({ id: id(), ...values, items: [] });
      message = editorContext.id ? t('hallEdited') : t('hallAdded');
    } else if (editorContext.kind === 'item') {
      if (!text('de') || !text('sk')) throw new Error(t('requireNames'));
      const hall = next.halls.find(value => value.id === editorContext.hallId);
      const values = { de: text('de'), sk: text('sk'), notes: text('notes'), barcode: text('barcode') };
      if (editorContext.photo) values.photo = editorContext.photo;
      if (editorContext.id) Object.assign(hall.items.find(item => item.id === editorContext.id), values);
      else hall.items.push({ id: id(), ...values });
      message = editorContext.id ? t('itemEdited') : t('itemAdded');
    } else {
      if (!text('name')) throw new Error(t('requireSite'));
      if (text('name') !== siteName(site)) next.name = text('name');
      message = t('siteRenamed');
    }
    editorForm.inert = true;
    if (!await commit(next, message)) throw new Error(t('checkSpace'));
    editor.close();
    if (mode === 'draw') setMode('view');
  } catch (error) { byId('editor-error').textContent = error.message; byId('editor-error').hidden = false; }
  finally { editorForm.inert = false; }
});
byId('editor-close').addEventListener('click', () => editor.close());
byId('editor-cancel').addEventListener('click', () => editor.close());
editor.addEventListener('close', () => {
  editorContext = null;
  byId('add-toggle').focus({ preventScroll: true });
});

function confirmChange(title, message, accept, callback, { requirePin = false } = {}) {
  byId('confirm-title').textContent = title;
  byId('confirm-message').textContent = message;
  byId('confirm-accept').textContent = accept;
  confirmAction = callback;
  confirmPinRequired = requirePin;
  confirmPin.value = '';
  confirmPin.disabled = !requirePin;
  byId('confirm-pin-field').hidden = !requirePin;
  byId('confirm-accept').disabled = requirePin;
  confirmDialog.showModal();
  (requirePin ? confirmPin : byId('confirm-cancel')).focus();
}
byId('confirm-cancel').addEventListener('click', () => confirmDialog.close());
confirmPin.addEventListener('input', () => {
  byId('confirm-accept').disabled = confirmPinRequired && confirmPin.value !== '1234';
});
byId('confirm-form').addEventListener('submit', event => {
  event.preventDefault();
  if (confirmPinRequired && confirmPin.value !== '1234') { confirmPin.focus(); return; }
  const action = confirmAction; confirmAction = null;
  confirmDialog.close(); action?.();
});
confirmDialog.addEventListener('close', () => {
  confirmAction = null; confirmPinRequired = false;
  confirmPin.value = ''; confirmPin.disabled = true;
  byId('confirm-accept').disabled = true;
  byId('add-toggle').focus({ preventScroll: true });
});

async function exportBackup() {
  if (storageLocked && invalidStoredData === null) { toast(t('backupUnavailable')); return; }
  try {
    const blob = invalidStoredData === null ? await makeBackup(site) :
      new Blob([invalidStoredData], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `tool-storage-${new Date().toISOString().slice(0, 10)}${missingPhotoCount(site) ? '-partial' : ''}.json`;
    link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  } catch (error) { toast(error.message || t('backupFailed')); }
}
function choosePhotoBackup() {
  byId('photo-backup').value = '';
  byId('photo-backup').click();
}
byId('recover-photos').addEventListener('click', choosePhotoBackup);
byId('photo-backup').addEventListener('change', async event => {
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    const backup = await readBackup(file);
    const next = clone(site);
    const count = restoreMissingPhotos(next, backup);
    if (!count) { toast(t('noMatchingPhotos')); return; }
    confirmChange(t('recoverTitle'), t('recoverMessage', count, missingPhotoCount(site)),
      t('recoverPhotos'), () => commit(next, t('photosRestored', count), { requirePersist: true }));
  } catch (error) { toast(error instanceof SyntaxError ? t('invalidBackup') : error.message); }
});

byId('import-file').addEventListener('change', async event => {
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    const imported = await readBackup(file);
    confirmChange(t('restoreTitle'), t('restoreMessage', siteName(imported), imported.halls.length), t('restore'), async () => {
      if (await commit(imported, t('restored'), { replace: true })) navigate(null, false);
    });
  } catch (error) { toast(error instanceof SyntaxError ? t('invalidBackup') : error.message); }
});

function clearSearch(refresh = true) {
  queryInput.value = ''; matches = null; searchHits = null; mapQuery = null;
  openWhenReady = false; searchError = ''; searchBusy = false; search.cancel();
  if (refresh) renderResults();
}
function runSearch() {
  openWhenReady = false;
  byId('search-hint').textContent = regexInput.checked ? t('regexHint') : t('literalHint');
  const query = regexInput.checked ? queryInput.value : queryInput.value.trim();
  search.search(query ? recordsFor(site, hallId) : [], query, regexInput.checked);
}

function revealRow(id) {
  const row = byId(`item-${id}`);
  if (!row) return;
  byId('inventory-rows').querySelector('.search-target')?.classList.remove('search-target');
  row.classList.add('search-target');
  row.focus({ preventScroll: true });
  (row.querySelector('mark') ?? row).scrollIntoView({ block: 'center', inline: 'nearest' });
}

function openResult(hit) {
  if (!hallId) navigate(hit.hallId ?? hit.id, true, hit);
  else {
    closePanel();
    revealRow(hit.id);
  }
}
queryInput.addEventListener('input', runSearch);
regexInput.addEventListener('change', runSearch);
queryInput.addEventListener('keydown', event => {
  if (event.key !== 'Enter' || event.isComposing) return;
  event.preventDefault();
  if (searchBusy) openWhenReady = true;
  else if (searchHits?.length) openResult(searchHits[0]);
});
byId('search-results').addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button || !searchHits) return;
  if (button.dataset.more) renderHitList(site.halls, searchHits, Number(button.dataset.more));
  else openResult(searchHits[Number(button.dataset.result)]);
});
byId('show-results').addEventListener('click', () => {
  if (searchHits?.length === 1) openResult(searchHits[0]);
  else byId('search-toggle').click();
});
byId('clear-filter').addEventListener('click', () => clearSearch());

function renderSelection() {
  const selected = site.halls.find(hall => hall.id === selectedId);
  byId('selection-info').textContent = selected ? `${selected.name} · ${selected.w} × ${selected.h} · ${t('editViaPlus')}` : t('mapHelp');
}
function renderResults() {
  const hall = currentHall();
  const query = regexInput.checked ? queryInput.value : queryInput.value.trim();
  const filtered = values => matches ? values.filter(value => matches.has(value.id)) : values;
  const total = hall ? hall.items.length : site.halls.length;
  const count = matches ? matches.size : total;
  byId('search-error').textContent = searchError;
  byId('search-error').hidden = !searchError;
  let status = hall ? t('hallSearchInfo') : t('siteSearchInfo');
  if (searchBusy) status = t('searchBusy');
  else if (searchError) status = t('fixSearch');
  else if (query && !count) status = t('noResults');
  else if (query) status = hall ? t('matchingRows', count, total) :
    t('matchingHalls', count, total, searchHits.filter(hit => hit.hallId).length);
  byId('search-status').textContent = status;
  byId('search-hint').hidden = !!searchHits?.length;
  renderHitList(site.halls, searchHits);
  byId('search-summary').hidden = !query;
  byId('search-summary-text').textContent = query ? `„${query}“ · ${status}` : status;
  byId('show-results').hidden = !searchHits?.length;
  byId('show-results').textContent = searchHits?.length === 1 ? t('goToResult') : t('results');
  if (hall) {
    const rows = filtered(hall.items);
    byId('inventory-count').textContent = `${rows.length} / ${hall.items.length} ${t('rows')}`;
    const byItem = new Map(searchHits?.map(hit => [hit.id, hit]));
    byId('inventory-rows').innerHTML = rows.map(item => {
      const hit = byItem.get(item.id);
      const empty = '<span class="empty-value">—</span>';
      const name = itemName(item);
      const code = item.barcode
        ? `<span class="item-barcode" aria-label="${t('barcode')}">${icon('barcode')}<bdi>${markedText(item.barcode, hit, 3)}</bdi></span>`
        : '';
      return `<tr id="item-${esc(item.id)}" tabindex="-1">
        <td><span lang="de">${item.de.trim() ? markedText(item.de, hit) : empty}</span>${code}
          ${item.photoMissing ? `<small class="photo-missing">${t('missingPhoto')}</small>` : ''}
          ${photoButton(item.photo, name, item.id)}</td>
        <td lang="sk">${markedText(item.sk, hit, 1)}</td>
        <td><div class="notes-cell">
          <span class="notes-text">${item.notes ? markedText(item.notes, hit, 2) : empty}</span>
          <div class="row-actions">
            <button class="icon-button" type="button" data-edit-item="${esc(item.id)}" aria-label="${t('edit')} ${esc(name)}">${icon('edit')}</button>
            <button class="icon-button delete-item" type="button" data-delete-item="${esc(item.id)}" aria-label="${t('remove')} ${esc(name)}">${icon('trash')}</button>
          </div>
        </div></td>
      </tr>`;
    }).join('');
    byId('inventory-empty').hidden = rows.length > 0;
    byId('inventory-empty-title').textContent = query ? t('noTools') : t('emptyHall');
    byId('inventory-empty-text').textContent = query ? t('changeQuery') : t('addFirstItem');
  } else {
    map.render();
    byId('hall-shortcuts').innerHTML = filtered(site.halls).map(hall => `<button type="button" class="hall-shortcut" data-open-hall="${esc(hall.id)}"><span class="swatch ${hall.color}"></span>${esc(hall.name)}<span class="shortcut-count">${hall.items.length}</span></button>`).join('');
  }
}

function render(rows = null) {
  const hall = currentHall();
  document.title = `${hall?.name ?? siteName(site)} · Tool Storage`;
  byId('page-title').textContent = hall?.name ?? siteName(site);
  byId('page-eyebrow').textContent = hall ? t('inventoryHeading') : t('mapTitle');
  byId('page-description').textContent = hall ? `${siteName(site)} · ${hall.w} × ${hall.h} ${t('cells')}` : t('mapIntro');
  byId('back-button').hidden = !hall;
  byId('map-view').hidden = Boolean(hall);
  byId('inventory-view').hidden = !hall;
  byId('stats').innerHTML = hall ? `<div class="stat"><strong>${hall.items.length}</strong><span>${t('toolsCount')}</span></div>` : `<div class="stat"><strong>${site.halls.length}</strong><span>${t('halls')}</span></div><div class="stat"><strong>${site.halls.reduce((n, hall) => n + hall.items.length, 0)}</strong><span>${t('toolsCount')}</span></div>`;
  byId('mode-badge').textContent = { view: t('viewMode'), draw: t('drawMode'), edit: t('editMode') }[mode];
  byId('mode-badge').classList.toggle('is-edit', mode !== 'view');
  byId('mode-help').textContent = { view: t('viewHelp'), draw: t('drawHelp'), edit: t('editHelp') }[mode];
  byId('finish-edit').hidden = mode === 'view';
  byId('undo-button').disabled = history.length === 0;
  showStorageState(); renderSelection(); renderMenu();
  if (rows) showMatches({ hits: rows });
  else runSearch();
}

function openItemPhoto(hall, item) {
  photoDialog.open({
    name: itemName(item), original: item.photo,
    onSave: async photo => {
      const next = clone(site);
      const target = next.halls.find(value => value.id === hall.id)?.items.find(value => value.id === item.id);
      if (!target) throw new Error(t('missingItem'));
      if (photo) target.photo = photo;
      else delete target.photo;
      if (!await commit(next, photo ? t('photoSaved') : t('photoDeleted'), { requirePersist: true })) {
        throw new Error(t('photoSaveError'));
      }
    },
    onRemove: accept => confirmChange(t('deletePhotoTitle'), t('deletePhotoMessage', itemName(item)), t('deletePhoto'), accept, { requirePin: true }),
  });
}

byId('inventory-rows').addEventListener('click', event => {
  const photoId = event.target.closest('[data-photo-item]')?.dataset.photoItem;
  const editId = event.target.closest('[data-edit-item]')?.dataset.editItem;
  const deleteId = event.target.closest('[data-delete-item]')?.dataset.deleteItem;
  const hall = currentHall();
  if (photoId) openItemPhoto(hall, hall.items.find(item => item.id === photoId));
  if (editId) openItemEditor(hall.items.find(item => item.id === editId));
  if (deleteId) {
    const item = hall.items.find(value => value.id === deleteId);
    confirmChange(t('deleteItemTitle'), t('deleteItemMessage', itemName(item)), t('deleteRow'), () => { const next = clone(site); const nextHall = next.halls.find(value => value.id === hall.id); nextHall.items = nextHall.items.filter(value => value.id !== deleteId); commit(next, t('rowRemoved')); }, { requirePin: true });
  }
});
byId('hall-shortcuts').addEventListener('click', event => {
  const selected = event.target.closest('[data-open-hall]')?.dataset.openHall;
  if (selected) navigate(selected);
});
byId('home-button').addEventListener('click', () => navigate());
byId('back-button').addEventListener('click', () => navigate());
byId('finish-edit').addEventListener('click', () => setMode('view'));
byId('undo-button').addEventListener('click', () => {
  if (!history.length) return;
  map.cancel(); closePanel(); clearSearch(false);
  commit(history.at(-1), t('undone'), { remember: false });
});
window.addEventListener('popstate', () => navigate(readRoute(), false));
window.addEventListener('beforeunload', event => { if (!saved || saving) { event.preventDefault(); event.returnValue = ''; } });
render();
