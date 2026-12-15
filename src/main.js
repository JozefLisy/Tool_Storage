import './style.css';
import { registerSW } from 'virtual:pwa-register';
import { GRID, COLORS, STORAGE_KEY, LIMITS, id, clone, emptySite, removeUntouchedDemo, validateSite, placementError, findSpace, recordsFor, hasPhotos } from './model.js';
import { DATABASE_MARKER, readDatabase, persistSite } from './storage.js';
import { makeBackup, readBackup } from './backup.js';
import { createPhotoDialog, photoButton } from './photo-dialog.js';
import { createMap } from './map.js';
import { createSearch } from './search.js';
import { matchingIds } from './search-core.js';
import { markedText, renderHitList } from './search-results.js';
import { byId, esc, icon } from './ui.js';

if (!import.meta.env.DEV) registerSW({ immediate: true, onRegisterError: error => console.error('Registrácia PWA zlyhala:', error) });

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
      loadError = 'Areál s fotkami sa nepodarilo načítať. Obnov stránku alebo načítaj zálohu. Údaje neboli prepísané.';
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
      loadError = 'Uložené údaje sa nepodarilo načítať. Neboli prepísané. Cez + ich môžeš stiahnuť, načítať zálohu alebo odstrániť údaje.';
    }
  }
  if (shouldPersist) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(site)); }
    catch { saved = false; loadError = 'Úložisko prehliadača nie je dostupné. Zmeny zostanú iba do zatvorenia stránky; cez + si stiahni zálohu.'; }
  }
} catch {
  site = emptySite(); saved = false;
  loadError = 'Úložisko prehliadača nie je dostupné. Zmeny zostanú iba do zatvorenia stránky; cez + si stiahni zálohu.';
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
    return commit(next, 'Rozloženie uložené');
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
  byId('save-status').textContent = storageLocked ? 'Uložené údaje sú nedostupné' : saved ? 'Uložené v tomto prehliadači' : 'Zmeny nie sú uložené';
  byId('save-status').classList.toggle('is-error', !saved || storageLocked);
  byId('storage-error').textContent = loadError;
  byId('storage-error').hidden = !loadError;
}

async function commit(next, message, { remember = true, replace = false, requirePersist = false } = {}) {
  if (saving) return false;
  if (storageLocked && !replace) { toast('Najprv načítaj zálohu alebo odstráň poškodené údaje. Pôvodné údaje sú chránené.'); return false; }
  const validated = validateSite(next);
  saving = true;
  try {
    await persistSite(validated);
    saved = true; loadError = '';
  } catch {
    if (requirePersist || replace || hasPhotos(site) || hasPhotos(validated)) {
      toast('Zmenu sa nepodarilo uložiť. Pôvodné údaje zostali zachované.');
      return false;
    }
    saved = false;
    loadError = 'Zmenu sa nepodarilo uložiť do prehliadača. Pred zatvorením stránky si cez + stiahni zálohu údajov.';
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
  byId('action-context').textContent = hall ? 'V TEJTO HALE' : 'MAPA AREÁLU';
  byId('add-heading').textContent = hall ? 'Náradie a hala' : 'Pridať a upraviť';
  byId('search-context').textContent = hall ? 'NÁRADIE V TEJTO HALE' : 'V CELOM AREÁLI';
  queryInput.placeholder = hall ? 'Názov SK, DE alebo poznámka…' : 'Hala alebo náradie vo vnútri…';
  const html = hall ? [
    menuOption('add-item', 'Pridať náradie', 'Nový riadok SK · DE · poznámky', 'plus'),
    menuOption('edit-hall', 'Upraviť halu', 'Názov, farba a rozmery', 'edit'),
    '<div class="menu-separator"></div>',
    menuOption('delete-hall', 'Odstrániť halu', 'Vrátane jej zoznamu náradia', 'trash', true),
  ] : [
    menuOption('draw', 'Nakresliť halu', 'Potiahni obdĺžnik alebo štvorec', 'plus'),
    menuOption('add-sized', 'Pridať podľa rozmerov', 'Zadaj polohu a počet políčok', 'map'),
    menuOption(mode === 'edit' ? 'finish' : 'edit-map', mode === 'edit' ? 'Dokončiť úpravy' : 'Upraviť rozloženie', 'Presúvaj haly a meň ich veľkosť', 'move'),
    ...(selectedId ? [menuOption('edit-selected', 'Upraviť vybranú halu', 'Názov, farba a presné rozmery', 'edit'), menuOption('open-selected', 'Otvoriť vybranú halu', 'Prejsť na zoznam náradia', 'box')] : []),
    '<div class="menu-separator"></div>',
    menuOption('rename-site', 'Pomenovať areál', site.name, 'edit'),
    menuOption('export', 'Stiahnuť zálohu', 'Mapa, náradie aj fotky v jednom súbore', 'save'),
    menuOption('import', 'Načítať zálohu', 'Obnoviť areál zo súboru', 'box'),
    '<div class="menu-separator"></div>',
    menuOption('clear-data', 'Odstrániť všetky údaje', 'Vyprázdniť areál po zadaní PIN 1234', 'trash', true),
  ];
  byId('action-content').innerHTML = html.join('');
}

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
    draw: () => { setMode('draw'); toast('Potiahni po mape. Shift pri kreslení vytvorí štvorec.'); },
    'add-sized': () => {
      const rect = findSpace(site.halls) ?? findSpace(site.halls, 2, 2);
      if (!rect) { toast('Na mape už nie je voľné miesto.'); return; }
      openHallEditor(null, rect);
    },
    'edit-map': () => setMode('edit'), finish: () => setMode('view'),
    'edit-selected': () => openHallEditor(site.halls.find(value => value.id === selectedId)),
    'open-selected': () => navigate(selectedId),
    'edit-hall': () => openHallEditor(hall),
    'add-item': () => openItemEditor(),
    'rename-site': () => openEditor({ kind: 'site' }, 'Názov areálu', field('name', 'Názov areálu', site.name, { required: true })),
    export: exportBackup,
    import: () => { byId('import-file').value = ''; byId('import-file').click(); },
    'clear-data': () => confirmChange('Odstrániť všetky údaje?', 'Z tohto prehliadača sa odstránia všetky haly, náradie, poznámky aj fotky. Predtým si môžeš stiahnuť zálohu. Do obnovenia stránky môžeš zmenu vrátiť.', 'Odstrániť všetky údaje', async () => {
      if (await commit(emptySite(), 'Všetky údaje odstránené', { replace: true, requirePersist: true })) {
        mode = 'view'; selectedId = null; navigate();
      }
    }, { requirePin: true }),
    'delete-hall': () => confirmChange('Odstrániť halu?', `Hala „${hall.name}“ a jej ${hall.items.length} riadkov náradia sa odstránia. Zmenu môžeš vrátiť.`, 'Odstrániť halu', () => { const next = clone(site); next.halls = next.halls.filter(value => value.id !== hall.id); commit(next, 'Hala odstránená'); }, { requirePin: true }),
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
  if (!hall && site.halls.length >= LIMITS.halls) { toast(`Areál môže obsahovať najviac ${LIMITS.halls} hál.`); return; }
  const values = hall ?? { name: '', color: 'sage', ...rect };
  const colors = { sage: 'Zelená', sand: 'Piesková', blue: 'Modrá', rose: 'Ružová' };
  openEditor({ kind: 'hall', id: hall?.id }, hall ? 'Upraviť halu' : 'Nová hala',
    field('name', 'Názov haly', values.name, { required: true }) +
    `<div class="field-grid">${field('x', 'Poloha X', values.x, { type: 'number', required: true, min: 0, max: GRID.cols - 2 })}${field('y', 'Poloha Y', values.y, { type: 'number', required: true, min: 0, max: GRID.rows - 2 })}${field('w', 'Šírka v políčkach', values.w, { type: 'number', required: true, min: 2, max: GRID.cols })}${field('h', 'Výška v políčkach', values.h, { type: 'number', required: true, min: 2, max: GRID.rows })}</div>` +
    '<p class="field-hint">Rovnaká šírka a výška vytvoria štvorec. Haly sa nesmú prekrývať.</p>' +
    `<fieldset><legend>Farba haly</legend><div class="color-options">${COLORS.map(color => `<label class="color-option"><input type="radio" name="color" value="${color}" ${color === values.color ? 'checked' : ''} /><span><i class="swatch ${color}"></i>${colors[color]}</span></label>`).join('')}</div></fieldset>`);
}
function openItemEditor(item = null) {
  const hall = currentHall();
  if (!hall) return;
  if (!item && hall.items.length >= LIMITS.items) { toast(`Hala môže obsahovať najviac ${LIMITS.items} riadkov.`); return; }
  openEditor({ kind: 'item', id: item?.id, hallId: hall.id, photo: item?.photo }, item ? 'Upraviť náradie' : 'Nové náradie',
    field('sk', 'Názov v slovenčine · SK', item?.sk ?? '', { required: true }) +
    field('de', 'Názov v nemčine · DE', item?.de ?? '') +
    `<div class="field"><label for="field-notes">Poznámky</label><textarea id="field-notes" name="notes" maxlength="${LIMITS.notes}" placeholder="Umiestnenie v hale, označenie, stav…">${esc(item?.notes ?? '')}</textarea></div>` +
    `<div id="editor-photo-field">${photoButton(item?.photo, item?.sk ?? 'náradie')}</div>`);
}
editorForm.addEventListener('click', event => {
  if (!event.target.closest('#editor-photo')) return;
  const context = editorContext;
  const name = byId('field-sk').value.trim() || 'Nové náradie';
  photoDialog.open({
    name, original: context.photo, editing: true,
    onSave: photo => {
      context.photo = photo;
      byId('editor-photo-field').innerHTML = photoButton(photo, name) +
        '<p class="field-hint">Fotka je pripravená. Ulož náradie, aby sa zachovala.</p>';
    },
  });
});
editor.addEventListener('cancel', event => { if (saving) event.preventDefault(); });
editorForm.addEventListener('submit', async event => {
  event.preventDefault();
  if (saving) return;
  const fields = new FormData(editorForm);
  const text = name => String(fields.get(name) ?? '').trim();
  const next = clone(site);
  let message;
  try {
    if (editorContext.kind === 'hall') {
      if (!text('name')) throw new Error('Zadaj názov haly.');
      const values = { name: text('name'), color: text('color'), x: Number(fields.get('x')), y: Number(fields.get('y')), w: Number(fields.get('w')), h: Number(fields.get('h')) };
      const error = placementError(values, next.halls, editorContext.id);
      if (error) throw new Error(error);
      if (editorContext.id) Object.assign(next.halls.find(hall => hall.id === editorContext.id), values);
      else next.halls.push({ id: id(), ...values, items: [] });
      message = editorContext.id ? 'Hala upravená' : 'Hala pridaná';
    } else if (editorContext.kind === 'item') {
      if (!text('sk')) throw new Error('Zadaj slovenský názov náradia.');
      const hall = next.halls.find(value => value.id === editorContext.hallId);
      const values = { sk: text('sk'), de: text('de'), notes: text('notes') };
      if (editorContext.photo) values.photo = editorContext.photo;
      if (editorContext.id) Object.assign(hall.items.find(item => item.id === editorContext.id), values);
      else hall.items.push({ id: id(), ...values });
      message = editorContext.id ? 'Náradie upravené' : 'Náradie pridané';
    } else {
      if (!text('name')) throw new Error('Zadaj názov areálu.');
      next.name = text('name'); message = 'Areál premenovaný';
    }
    editorForm.inert = true;
    if (!await commit(next, message)) throw new Error('Zmenu sa nepodarilo uložiť. Skontroluj voľné miesto v zariadení a skús to znova.');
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
  if (storageLocked && invalidStoredData === null) { toast('Údaje pre zálohu nie sú dostupné.'); return; }
  try {
    const blob = invalidStoredData === null ? await makeBackup(site) :
      new Blob([invalidStoredData], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `tool-storage-${new Date().toISOString().slice(0, 10)}.json`;
    link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  } catch (error) { toast(error.message || 'Zálohu sa nepodarilo vytvoriť.'); }
}
byId('import-file').addEventListener('change', async event => {
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    const imported = await readBackup(file);
    confirmChange('Načítať zálohu?', `Areál „${imported.name}“ (${imported.halls.length} hál) nahradí aktuálne údaje vrátane fotiek. Zmenu môžeš vrátiť.`, 'Načítať zálohu', async () => {
      if (await commit(imported, 'Záloha načítaná', { replace: true })) navigate(null, false);
    });
  } catch (error) { toast(error instanceof SyntaxError ? 'Súbor neobsahuje platnú JSON zálohu.' : error.message); }
});

function clearSearch(refresh = true) {
  queryInput.value = ''; matches = null; searchHits = null; mapQuery = null;
  openWhenReady = false; searchError = ''; searchBusy = false; search.cancel();
  if (refresh) renderResults();
}
function runSearch() {
  openWhenReady = false;
  byId('search-hint').textContent = regexInput.checked ? 'Napríklad: vrt.*|Bohr.* · Bez rozlíšenia veľkosti písmen.' : 'Hľadá aj bez diakritiky. Napríklad „vrtacka“.';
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
  byId('selection-info').textContent = selected ? `${selected.name} · ${selected.w} × ${selected.h} · úpravy cez +` : 'Rozmiestni haly podľa svojho priestoru.';
}
function renderResults() {
  const hall = currentHall();
  const query = regexInput.checked ? queryInput.value : queryInput.value.trim();
  const filtered = values => matches ? values.filter(value => matches.has(value.id)) : values;
  const total = hall ? hall.items.length : site.halls.length;
  const count = matches ? matches.size : total;
  byId('search-error').textContent = searchError;
  byId('search-error').hidden = !searchError;
  let status = hall ? 'Vyhľadáva v stĺpcoch SK, DE a poznámky.' : 'Hľadá názvy hál aj náradie v ich vnútri.';
  if (searchBusy) status = 'Vyhľadávam…';
  else if (searchError) status = 'Oprav výraz a skús vyhľadávanie znova.';
  else if (query && !count) status = 'Žiadne výsledky.';
  else if (query) status = hall ? `Riadky: ${count} z ${total}` :
    `Haly: ${count} z ${total} · Náradie: ${searchHits.filter(hit => hit.hallId).length}`;
  byId('search-status').textContent = status;
  byId('search-hint').hidden = !!searchHits?.length;
  renderHitList(site.halls, searchHits);
  byId('search-summary').hidden = !query;
  byId('search-summary-text').textContent = query ? `„${query}“ · ${status}` : status;
  byId('show-results').hidden = !searchHits?.length;
  byId('show-results').textContent = searchHits?.length === 1 ? 'Prejsť na výsledok' : 'Výsledky';
  if (hall) {
    const rows = filtered(hall.items);
    byId('inventory-count').textContent = `${rows.length} / ${hall.items.length} riadkov`;
    const byItem = new Map(searchHits?.map(hit => [hit.id, hit]));
    byId('inventory-rows').innerHTML = rows.map(item => {
      const hit = byItem.get(item.id);
      const empty = '<span class="empty-value">—</span>';
      return `<tr id="item-${esc(item.id)}" tabindex="-1">
        <td>${markedText(item.sk, hit)}${photoButton(item.photo, item.sk, item.id)}</td>
        <td>${item.de ? markedText(item.de, hit, 1) : empty}</td>
        <td><div class="notes-cell">
          <span class="notes-text">${item.notes ? markedText(item.notes, hit, 2) : empty}</span>
          <div class="row-actions">
            <button class="icon-button" type="button" data-edit-item="${esc(item.id)}" aria-label="Upraviť ${esc(item.sk)}">${icon('edit')}</button>
            <button class="icon-button delete-item" type="button" data-delete-item="${esc(item.id)}" aria-label="Odstrániť ${esc(item.sk)}">${icon('trash')}</button>
          </div>
        </div></td>
      </tr>`;
    }).join('');
    byId('inventory-empty').hidden = rows.length > 0;
    byId('inventory-empty-title').textContent = query ? 'Žiadne zodpovedajúce náradie' : 'Zatiaľ je tu prázdno';
    byId('inventory-empty-text').textContent = query ? 'Zmeň výraz alebo zruš vyhľadávanie.' : 'Cez + pridaj prvý kus náradia.';
  } else {
    map.render();
    byId('hall-shortcuts').innerHTML = filtered(site.halls).map(hall => `<button type="button" class="hall-shortcut" data-open-hall="${esc(hall.id)}"><span class="swatch ${hall.color}"></span>${esc(hall.name)}<span class="shortcut-count">${hall.items.length}</span></button>`).join('');
  }
}

function render(rows = null) {
  const hall = currentHall();
  document.title = `${hall?.name ?? site.name} · Tool Storage`;
  byId('page-title').textContent = hall?.name ?? site.name;
  byId('page-eyebrow').textContent = hall ? 'ZOZNAM NÁRADIA' : 'MAPA AREÁLU';
  byId('page-description').textContent = hall ? `${site.name} · ${hall.w} × ${hall.h} políčok` : 'Klikni na halu a pozri si, čo je vnútri.';
  byId('back-button').hidden = !hall;
  byId('map-view').hidden = Boolean(hall);
  byId('inventory-view').hidden = !hall;
  byId('stats').innerHTML = hall ? `<div class="stat"><strong>${hall.items.length}</strong><span>riadkov náradia</span></div>` : `<div class="stat"><strong>${site.halls.length}</strong><span>hál</span></div><div class="stat"><strong>${site.halls.reduce((n, hall) => n + hall.items.length, 0)}</strong><span>riadkov náradia</span></div>`;
  byId('mode-badge').textContent = { view: 'Prehliadanie', draw: 'Kreslenie haly', edit: 'Úprava mapy' }[mode];
  byId('mode-badge').classList.toggle('is-edit', mode !== 'view');
  byId('mode-help').textContent = { view: 'Otvor halu kliknutím.', draw: 'Potiahni pôdorys. Shift vytvorí štvorec.', edit: 'Potiahni halu alebo jej pravý dolný roh.' }[mode];
  byId('finish-edit').hidden = mode === 'view';
  byId('undo-button').disabled = history.length === 0;
  showStorageState(); renderSelection(); renderMenu();
  if (rows) showMatches({ hits: rows });
  else runSearch();
}

function openItemPhoto(hall, item) {
  photoDialog.open({
    name: item.sk, original: item.photo,
    onSave: async photo => {
      const next = clone(site);
      const target = next.halls.find(value => value.id === hall.id)?.items.find(value => value.id === item.id);
      if (!target) throw new Error('Náradie sa už v tejto hale nenachádza.');
      if (photo) target.photo = photo;
      else delete target.photo;
      if (!await commit(next, photo ? 'Fotka uložená' : 'Fotka odstránená', { requirePersist: true })) {
        throw new Error('Fotku sa nepodarilo uložiť. Skontroluj voľné miesto v zariadení a skús to znova.');
      }
    },
    onRemove: accept => confirmChange('Odstrániť fotku?', `Odstráni sa len fotka náradia „${item.sk}“. Riadok zostane zachovaný.`, 'Odstrániť fotku', accept, { requirePin: true }),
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
    confirmChange('Odstrániť náradie?', `Riadok „${item.sk}“ sa odstráni zo zoznamu. Zmenu môžeš vrátiť.`, 'Odstrániť riadok', () => { const next = clone(site); const nextHall = next.halls.find(value => value.id === hall.id); nextHall.items = nextHall.items.filter(value => value.id !== deleteId); commit(next, 'Riadok odstránený'); }, { requirePin: true });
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
  commit(history.at(-1), 'Posledná zmena vrátená', { remember: false });
});
window.addEventListener('popstate', () => navigate(readRoute(), false));
window.addEventListener('beforeunload', event => { if (!saved || saving) { event.preventDefault(); event.returnValue = ''; } });
render();
