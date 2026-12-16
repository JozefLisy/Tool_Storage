import { t } from './i18n.js';
import { byId, esc, icon } from './ui.js';

// Offsets come from the search worker. Never evaluate a user's regex on the UI thread.
export function markedText(text, hit, field = 0, excerpt = false) {
  if (hit?.field !== field || hit.start === hit.end) return esc(text);
  const { start, end } = hit;
  const from = excerpt ? Math.max(0, start - 28) : 0;
  const to = excerpt ? end + 48 : text.length;
  return (from ? '…' : '') + esc(text.slice(from, start)) +
    '<mark>' + esc(text.slice(start, end)) + '</mark>' +
    esc(text.slice(end, to)) + (to < text.length ? '…' : '');
}

function resultButton(hit, index, hall) {
  const item = hit.hallId && hall.items.find(value => value.id === hit.id);
  const title = item
    ? `${esc(hall.name)} → <strong>${item.de.trim() ? markedText(item.de, hit) : markedText(item.sk, hit, 1)}</strong>`
    : `${t('hall')} · <strong>${markedText(hall.name, hit)}</strong>`;
  let detail = '';
  if (item) {
    if (hit.field === 2) detail = t('note') + ' · ' + markedText(item.notes, hit, 2, true);
    else if (hit.field === 3) detail = t('barcode') + ' · ' + markedText(item.barcode, hit, 3);
    else if (hit.field === 1 && item.de.trim()) detail = 'SK · ' + markedText(item.sk, hit, 1);
    else detail = esc([item.de.trim() && item.sk, item.notes.slice(0, 68)].filter(Boolean).join(' · '));
  }
  return `<button type="button" class="search-result" data-result="${index}">
    ${icon(item ? 'box' : 'map')}
    <span>${title}${detail ? `<small>${detail}</small>` : ''}</span>
    <span aria-hidden="true">›</span>
  </button>`;
}

export function renderHitList(halls, hits, start = 0) {
  const list = byId('search-results');
  if (!start) {
    list.replaceChildren();
    list.hidden = !hits?.length;
    list.scrollTop = 0;
  }
  if (!hits?.length) return;

  // Limit DOM work for broad expressions without dropping any destinations.
  const page = hits.slice(start, start + 20);
  const html = page.map((hit, i) => resultButton(hit, start + i,
    halls.find(hall => hall.id === (hit.hallId ?? hit.id)))).join('');
  const next = start + page.length;
  list.querySelector('[data-more]')?.remove();
  list.insertAdjacentHTML('beforeend', html + (next < hits.length
    ? `<button type="button" class="text-button" data-more="${next}">${t('moreResults')} (${hits.length - next})</button>` : ''));
  if (start) list.querySelector(`[data-result="${start}"]`).focus({ preventScroll: true });
}
