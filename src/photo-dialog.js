import { byId, esc, icon } from './ui.js';
import { preparePhoto } from './photos.js';

export function photoButton(photo, name, itemId) {
  const action = photo ? 'Zobraziť fotku' : 'Odfotiť';
  const label = photo ? '<span class="photo-long">Zobraziť fotku</span><span class="photo-short">Fotka</span>' : action;
  const target = itemId ? `data-photo-item="${esc(itemId)}"` : 'id="editor-photo"';
  return `<button type="button" class="photo-button${photo ? ' has-photo' : ''}" ${target} aria-haspopup="dialog" aria-label="${action} ${esc(name)}">${icon(photo ? 'photo' : 'camera')}${label}</button>`;
}

export function createPhotoDialog() {
  const dialog = byId('photo-dialog');
  const input = byId('photo-input');
  const preview = byId('photo-preview');
  const take = byId('photo-take');
  const save = byId('photo-save');
  const remove = byId('photo-remove');
  const error = byId('photo-error');
  let session = null;
  let url = null;

  function clearPreview() {
    preview.removeAttribute('src');
    if (url) URL.revokeObjectURL(url);
    url = null;
  }

  function render() {
    const { original, draft, pending, editing, onRemove } = session;
    const image = draft ?? original;
    const saving = pending === 'saving';
    byId('photo-state').textContent = draft ? 'NÁHĽAD FOTKY' : 'FOTKA NÁRADIA';
    byId('photo-take-label').textContent = draft ? 'Odfotiť znova' : original ? 'Odfotiť novú' : 'Odfotiť';
    save.textContent = editing ? 'Použiť fotku' : 'Uložiť fotku';
    save.hidden = !draft;
    remove.hidden = !original || !!draft || !onRemove;
    take.disabled = save.disabled = remove.disabled = !!pending;
    byId('photo-close').disabled = byId('photo-cancel').disabled = saving;
    byId('photo-cancel').textContent = original && !draft ? 'Zavrieť' : 'Zrušiť';
    byId('photo-placeholder').hidden = !!image;
    preview.hidden = !image;
    const hint = editing ? 'Fotka sa uloží spolu s náradím.' :
      original ? 'Pôvodnú fotku nahradíš až po uložení novej.' : 'Skontroluj záber pred uložením.';
    byId('photo-caption').textContent = saving ? 'Ukladám fotku…' : pending ? 'Pripravujem fotku…' :
      draft ? hint : image ? '' : 'Odfotografuj náradie. Ak sa fotoaparát neotvorí, vyber obrázok zo zariadenia.';
    if (image && !url) {
      url = URL.createObjectURL(image);
      preview.src = url;
    }
  }

  function showError(text) {
    error.textContent = text;
    error.hidden = false;
  }

  function close() {
    if (session?.pending === 'saving') return;
    dialog.close();
    session = null;
    clearPreview();
    input.value = '';
  }

  function capture() {
    input.value = '';
    input.click();
  }

  dialog.addEventListener('cancel', event => { event.preventDefault(); close(); });
  byId('photo-close').addEventListener('click', close);
  byId('photo-cancel').addEventListener('click', close);
  take.addEventListener('click', capture);
  input.addEventListener('cancel', () => {
    if (session && !session.original && !session.draft) close();
  });
  input.addEventListener('change', async () => {
    const file = input.files[0];
    const current = session;
    if (!current || !file || current.pending) return;
    input.value = '';
    current.pending = 'processing';
    error.hidden = true;
    render();
    try {
      const photo = await preparePhoto(file);
      if (current !== session) return;
      clearPreview();
      current.draft = photo;
    } catch {
      if (current === session) showError('Fotku sa nepodarilo spracovať. Skús nový záber alebo obrázok JPEG či PNG.');
    } finally {
      current.pending = null;
      if (current === session) render();
    }
  });

  async function apply(photo) {
    if (!session || session.pending) return;
    session.pending = 'saving';
    error.hidden = true;
    render();
    try {
      await session.onSave(photo);
      session.pending = null;
      close();
    } catch (reason) {
      session.pending = null;
      showError(reason.message || 'Zmenu sa nepodarilo uložiť. Skús to znova.');
      render();
    }
  }
  save.addEventListener('click', () => { if (session?.draft) apply(session.draft); });
  remove.addEventListener('click', () => session.onRemove(() => apply(null)));

  return {
    open({ name, original, editing = false, onSave, onRemove }) {
      session = { original, editing, onSave, onRemove, draft: null, pending: null };
      byId('photo-title').textContent = name;
      preview.alt = `Fotka náradia – ${name}`;
      error.hidden = true;
      render();
      dialog.showModal();
      if (!original) capture();
    },
  };
}
