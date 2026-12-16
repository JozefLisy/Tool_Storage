import { t } from './i18n.js';
import { LIMITS } from './model.js';
import { withPhotoCanvas } from './photos.js';
import { byId, esc, icon } from './ui.js';

export function barcodeField(code = '') {
  return `<div class="field">
    <label for="field-barcode">${t('barcode')}</label>
    <div class="barcode-controls">
      <input id="field-barcode" name="barcode" type="text" value="${esc(code)}" maxlength="${LIMITS.barcode}"
        autocapitalize="off" autocomplete="off" spellcheck="false" placeholder="${t('manualCode')}" />
      <button id="scan-barcode" class="secondary icon-text" type="button">${icon('barcode')}${t('scan')}</button>
      <input id="barcode-input" type="file" accept="image/*" capture="environment" hidden />
    </div>
    <p id="barcode-status" role="status" hidden></p>
  </div>`;
}

function scan(file, signal) {
  return withPhotoCanvas(file, canvas => {
    if (signal.aborted) return '';
    const frame = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
    return new Promise(resolve => {
      const worker = new Worker(new URL('./barcode-worker.js', import.meta.url), { type: 'module' });
      const timeout = setTimeout(() => finish(''), 8000);
      const cancel = () => finish('');
      function finish(value) {
        clearTimeout(timeout);
        worker.terminate();
        signal.removeEventListener('abort', cancel);
        resolve(value);
      }
      signal.addEventListener('abort', cancel);
      worker.onmessage = event => finish(event.data);
      worker.onerror = event => { event.preventDefault(); finish(''); };
      try { worker.postMessage(frame, [frame.data.buffer]); }
      catch { finish(''); }
    });
  });
}

export function bindBarcodeField(dialog) {
  const button = byId('scan-barcode');
  const input = byId('barcode-input');
  const field = byId('field-barcode');
  const status = byId('barcode-status');
  const submit = dialog.querySelector('[type=submit]');
  const session = new AbortController();
  dialog.addEventListener('close', () => {
    session.abort();
    submit.disabled = false;
  }, { once: true });
  button.addEventListener('click', () => input.click());
  field.addEventListener('input', () => { status.hidden = true; });
  input.addEventListener('change', async () => {
    const file = input.files[0];
    if (!file || button.disabled) return;
    input.value = '';
    button.disabled = submit.disabled = field.readOnly = true;
    status.className = 'field-hint';
    status.textContent = t('readingCode');
    status.hidden = false;
    try {
      const code = await scan(file, session.signal);
      if (session.signal.aborted) return;
      if (!code.trim() || code.length > LIMITS.barcode || /[\r\n]/.test(code)) throw new Error();
      field.value = code;
      status.textContent = t('codeReady');
    } catch {
      status.className = 'form-error';
      status.textContent = t('scanError');
    } finally {
      if (!session.signal.aborted) {
        button.disabled = submit.disabled = field.readOnly = false;
        status.scrollIntoView({ block: 'nearest' });
      }
    }
  });
}
