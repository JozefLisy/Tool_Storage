import { t } from './i18n.js';

// Arbitrary expressions run off the UI thread and can be terminated if they take too long.
export function createSearch(onResult) {
  let worker = null;
  let debounce = null;
  let deadline = null;
  let generation = 0;

  function cancel() {
    generation++;
    clearTimeout(debounce);
    clearTimeout(deadline);
    worker?.terminate();
    worker = null;
  }

  function search(records, query, regex) {
    cancel();
    const current = generation;
    if (!query) { onResult({ hits: null, error: '', busy: false }); return; }
    onResult({ hits: null, error: '', busy: true });
    debounce = setTimeout(() => {
      const finish = result => {
        if (current !== generation) return;
        clearTimeout(deadline);
        worker?.terminate();
        worker = null;
        onResult({ hits: null, error: '', busy: false, ...result });
      };
      try {
        worker = new Worker(new URL('./search-worker.js', import.meta.url), { type: 'module' });
        worker.onmessage = ({ data }) => finish(data.error
          ? { error: t(data.error === 'invalidRegex' || data.error === 'queryTooLong' ? data.error : 'searchFailed') }
          : data);
        worker.onerror = event => { event.preventDefault(); finish({ error: t('searchFailed') }); };
        deadline = setTimeout(() => finish({ error: t('searchTimeout') }), 700);
        worker.postMessage({ records, query, regex });
      } catch { finish({ error: t('searchUnsupported') }); }
    }, 140);
  }
  return { search, cancel };
}
