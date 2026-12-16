import { t } from './i18n.js';
import { byId, esc, icon } from './ui.js';
import { loadPhotoPreview, preparePhoto } from './photos.js';

export function photoButton(photo, name, itemId) {
  const action = photo ? t('showPhoto') : t('takePhoto');
  const label = photo ? `<span class="photo-long">${action}</span><span class="photo-short">${t('photo')}</span>` : action;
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
  const retry = byId('photo-retry');
  const error = byId('photo-error');
  let session = null;
  let request = null;

  function clearPreview() {
    request?.abort();
    request = null;
    preview.removeAttribute('src');
    preview.hidden = true;
  }

  async function showPreview() {
    clearPreview();
    const controller = new AbortController();
    request = controller;
    session.pending = 'loading';
    session.failed = false;
    error.hidden = true;
    render();

    function failed() {
      if (request !== controller) return;
      clearPreview();
      session.pending = null;
      session.failed = true;
      showError(t('previewError'));
      render();
    }

    // Closing or switching photos must also invalidate late completions.
    const timeout = setTimeout(failed, 10000);
    controller.signal.addEventListener('abort', () => clearTimeout(timeout), { once: true });
    try {
      await loadPhotoPreview(preview, session.draft ?? session.original, controller.signal);
      if (request !== controller) return;
      session.pending = null;
      render();
    } catch { failed(); }
    finally { clearTimeout(timeout); }
  }

  function render() {
    const { original, draft, pending, editing, onRemove, failed } = session;
    const image = draft ?? original;
    const saving = pending === 'saving';
    byId('photo-state').textContent = draft ? t('photoPreview') : t('photoTitle');
    byId('photo-take-label').textContent = draft ? t('retake') : original ? t('replacePhoto') : t('takePhoto');
    save.textContent = editing ? t('usePhoto') : t('savePhoto');
    const ready = !!image && !failed && pending !== 'loading';
    save.hidden = !draft || !ready;
    retry.hidden = !failed || !!pending;
    remove.hidden = !original || !!draft || !onRemove;
    take.disabled = save.disabled = remove.disabled = !!pending;
    byId('photo-close').disabled = byId('photo-cancel').disabled = saving;
    byId('photo-cancel').textContent = original && !draft ? t('close') : t('cancel');
    byId('photo-placeholder').hidden = ready;
    preview.hidden = !ready;
    const hint = editing ? t('photoOnSave') :
      original ? t('replaceHint') : t('reviewHint');
    byId('photo-caption').textContent = saving ? t('savingPhoto') :
      pending === 'loading' ? t('loadingPhoto') : pending ? t('processingPhoto') :
      failed ? '' : draft ? hint : image ? '' : t('captureHint');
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
  retry.addEventListener('click', showPreview);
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
      current.draft = photo;
      showPreview();
    } catch {
      if (current !== session) return;
      current.pending = null;
      showError(t('photoError'));
      render();
    }
  });

  async function apply(photo) {
    if (!session || session.pending || (photo && session.failed)) return;
    session.pending = 'saving';
    error.hidden = true;
    render();
    try {
      await session.onSave(photo);
      session.pending = null;
      close();
    } catch (reason) {
      session.pending = null;
      showError(reason.message || t('saveError'));
      render();
    }
  }
  save.addEventListener('click', () => { if (session?.draft) apply(session.draft); });
  remove.addEventListener('click', () => session.onRemove(() => apply(null)));

  return {
    open({ name, original, editing = false, onSave, onRemove }) {
      session = { original, editing, onSave, onRemove, draft: null, pending: null, failed: false };
      byId('photo-title').textContent = name;
      preview.alt = `${t('photoAlt')} – ${name}`;
      error.hidden = true;
      if (original) showPreview();
      else render();
      dialog.showModal();
      if (!original) capture();
    },
  };
}
