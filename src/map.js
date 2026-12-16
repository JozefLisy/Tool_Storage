import { t } from './i18n.js';
import { GRID, clamp, rectangle, placementError } from './model.js';
import { byId, esc } from './ui.js';

export function createMap({ getState, onCreate, onMove, onSelect, onOpen, onMessage }) {
  const svg = byId('site-map');
  const shapes = byId('hall-shapes');
  const preview = byId('draw-preview');
  let gesture = null;
  let zoom = 1;

  function point(event) {
    const position = svg.createSVGPoint();
    position.x = event.clientX;
    position.y = event.clientY;
    const local = position.matrixTransform(svg.getScreenCTM().inverse());
    return { x: clamp(Math.round(local.x / GRID.cell), 0, GRID.cols), y: clamp(Math.round(local.y / GRID.cell), 0, GRID.rows) };
  }

  function labelLines(name, width) {
    const limit = Math.max(5, Math.floor((width * GRID.cell - 30) / 16));
    const words = name.split(/\s+/);
    const lines = [''];
    for (const word of words) {
      const last = lines.length - 1;
      if (lines[last] && lines[last].length + word.length + 1 > limit && lines.length < 2) lines.push(word);
      else lines[last] += `${lines[last] ? ' ' : ''}${word}`;
    }
    return lines.map(line => line.length > limit ? `${line.slice(0, limit - 1)}…` : line);
  }

  function render() {
    const { site, mode, selectedId, matches } = getState();
    svg.classList.toggle('is-editing', mode !== 'view');
    shapes.innerHTML = site.halls.map((hall, index) => {
      const rect = gesture?.id === hall.id ? gesture.rect : hall;
      const selected = selectedId === hall.id && mode === 'edit';
      const dimmed = matches && !matches.has(hall.id);
      const x = rect.x * GRID.cell, y = rect.y * GRID.cell, w = rect.w * GRID.cell, h = rect.h * GRID.cell;
      const lines = labelLines(hall.name, rect.w);
      const compact = w < 130 || h < 115;
      const label = compact ? `<text class="hall-name" x="${x + w / 2}" y="${y + h / 2 + 8}" text-anchor="middle">${index + 1}</text>` : `
        <text class="hall-number" x="${x + 18}" y="${y + 28}">HALA ${String(index + 1).padStart(2, '0')}</text>
        <text class="hall-name" x="${x + 18}" y="${y + 65}">${lines.map((line, i) => `<tspan x="${x + 18}" dy="${i ? 29 : 0}">${esc(line)}</tspan>`).join('')}</text>
        ${h > 150 ? `<text class="hall-count" x="${x + 18}" y="${y + h - 40}">${t('tools')} ${hall.items.length}</text>` : ''}
        <text class="hall-dimensions" x="${x + 18}" y="${y + h - 18}">${rect.w} × ${rect.h} ${t('cells')}</text>`;
      return `<g class="hall ${hall.color}${selected ? ' is-selected' : ''}${dimmed ? ' is-dimmed' : ''}" data-hall="${esc(hall.id)}" role="button" tabindex="0" aria-label="${esc(hall.name)}, ${t('tools')} ${hall.items.length}. ${t('openHall')}.">
        <title>${esc(hall.name)} · ${rect.w} × ${rect.h} · ${t('tools')} ${hall.items.length}</title>
        <rect class="hall-body" x="${x}" y="${y}" width="${w}" height="${h}" rx="9" />
        ${label}
        ${selected ? `<rect class="resize-handle" data-resize="true" x="${x + w - 12}" y="${y + h - 12}" width="20" height="20" rx="5" aria-hidden="true" />` : ''}
      </g>`;
    }).join('');
    byId('map-empty').hidden = site.halls.length > 0 || mode === 'draw';
  }

  function cancel() {
    if (!gesture) return false;
    const pointerId = gesture.pointerId;
    gesture = null;
    preview.replaceChildren();
    if (svg.hasPointerCapture(pointerId)) svg.releasePointerCapture(pointerId);
    render();
    return true;
  }

  svg.addEventListener('pointerdown', event => {
    if (event.button !== 0 || gesture) return;
    const { site, mode } = getState();
    if (mode === 'view') return;
    const start = point(event);
    if (mode === 'draw') gesture = { kind: 'draw', start, rect: rectangle(start, start), pointerId: event.pointerId };
    else {
      const target = event.target.closest('[data-hall]');
      const hall = site.halls.find(value => value.id === target?.dataset.hall);
      onSelect(hall?.id ?? null);
      if (!hall) { render(); return; }
      gesture = { kind: event.target.closest('[data-resize]') ? 'resize' : 'move', id: hall.id, start, original: { x: hall.x, y: hall.y, w: hall.w, h: hall.h }, rect: { x: hall.x, y: hall.y, w: hall.w, h: hall.h }, pointerId: event.pointerId };
    }
    event.preventDefault();
    svg.setPointerCapture(event.pointerId);
    render();
  });

  svg.addEventListener('pointermove', event => {
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    const pos = point(event);
    if (gesture.kind === 'draw') {
      gesture.rect = rectangle(gesture.start, pos, event.shiftKey);
      const { x, y, w, h } = gesture.rect;
      const invalid = placementError(gesture.rect, getState().site.halls);
      preview.innerHTML = `<rect class="draw-rect${invalid ? ' invalid' : ''}" x="${x * GRID.cell}" y="${y * GRID.cell}" width="${w * GRID.cell}" height="${h * GRID.cell}" rx="7" />`;
    } else {
      const { original, start } = gesture;
      if (gesture.kind === 'move') gesture.rect = { ...original, x: clamp(original.x + pos.x - start.x, 0, GRID.cols - original.w), y: clamp(original.y + pos.y - start.y, 0, GRID.rows - original.h) };
      else {
        let w = clamp(original.w + pos.x - start.x, 2, GRID.cols - original.x);
        let h = clamp(original.h + pos.y - start.y, 2, GRID.rows - original.y);
        if (event.shiftKey) w = h = Math.min(w, h);
        gesture.rect = { ...original, w, h };
      }
      render();
    }
  });

  svg.addEventListener('pointerup', event => {
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    const finished = gesture;
    gesture = null;
    preview.replaceChildren();
    if (svg.hasPointerCapture(event.pointerId)) svg.releasePointerCapture(event.pointerId);
    const error = placementError(finished.rect, getState().site.halls, finished.id);
    if (error) { onMessage(error); render(); return; }
    if (finished.kind === 'draw') onCreate(finished.rect);
    else if (Object.keys(finished.original).some(key => finished.rect[key] !== finished.original[key])) onMove(finished.id, finished.rect);
    render();
  });
  svg.addEventListener('pointercancel', cancel);
  svg.addEventListener('lostpointercapture', cancel);
  svg.addEventListener('click', event => {
    if (getState().mode !== 'view') return;
    const hallId = event.target.closest('[data-hall]')?.dataset.hall;
    if (hallId) onOpen(hallId);
  });
  svg.addEventListener('keydown', async event => {
    const hallId = event.target.closest('[data-hall]')?.dataset.hall;
    if (!hallId) return;
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onOpen(hallId); return; }
    if (getState().mode !== 'edit') return;
    const delta = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (!delta) return;
    event.preventDefault();
    const hall = getState().site.halls.find(value => value.id === hallId);
    await onMove(hallId, { x: hall.x + delta[0], y: hall.y + delta[1], w: hall.w, h: hall.h });
    shapes.querySelector(`[data-hall="${CSS.escape(hallId)}"]`)?.focus();
  });

  function setZoom(next) {
    cancel();
    zoom = clamp(next, 1, 3);
    byId('map-world').style.width = `${zoom * 100}%`;
    byId('zoom-reset').textContent = `${Math.round(zoom * 100)} %`;
    byId('zoom-out').disabled = zoom === 1;
    byId('zoom-in').disabled = zoom === 3;
  }
  byId('zoom-in').addEventListener('click', () => setZoom(zoom + .5));
  byId('zoom-out').addEventListener('click', () => setZoom(zoom - .5));
  byId('zoom-reset').addEventListener('click', () => setZoom(1));
  setZoom(1);
  return { render, cancel };
}
