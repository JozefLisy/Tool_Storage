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
        worker.onmessage = event => finish(event.data);
        worker.onerror = event => { event.preventDefault(); finish({ error: 'Vyhľadávanie sa nepodarilo spustiť. Skús obnoviť aplikáciu.' }); };
        deadline = setTimeout(() => finish({ error: 'Výraz trvá príliš dlho. Zjednoduš ho a skús znova.' }), 700);
        worker.postMessage({ records, query, regex });
      } catch { finish({ error: 'Tento prehliadač nedokázal spustiť vyhľadávanie.' }); }
    }, 140);
  }
  return { search, cancel };
}
