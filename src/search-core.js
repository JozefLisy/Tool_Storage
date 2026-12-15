const normalize = value => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('sk');

// Return offsets in the original text, including any combining accents.
function literalRange(text, needle) {
  const normalized = normalize(text);
  const start = normalized.indexOf(needle);
  if (start < 0) return null;
  const end = start + needle.length;
  if (normalized.length === text.length || !needle) return { start, end };

  let offset = 0, index = 0, first = 0;
  for (const char of text) {
    const length = normalize(char).length;
    if (length && index >= end) break;
    if (length && index <= start) first = offset;
    index += length;
    offset += char.length;
  }
  return { start: first, end: offset };
}

export function matchRecords(records, query, regex = false) {
  if (query.length > 200) throw new Error('Vyhľadávací výraz môže mať najviac 200 znakov.');
  let find;
  if (regex) {
    let pattern;
    try { pattern = new RegExp(query, 'iu'); }
    catch { throw new Error('Neplatný regulárny výraz. Skontroluj zátvorky a špeciálne znaky.'); }
    find = value => {
      const match = pattern.exec(value);
      return match && { start: match.index, end: match.index + match[0].length };
    };
  } else {
    const needle = normalize(query.trim());
    find = value => literalRange(value, needle);
  }

  // A row matching several fields is still one destination.
  const hits = [];
  for (const { id, hallId, fields } of records) {
    for (let field = 0; field < fields.length; field++) {
      const range = find(fields[field]);
      if (!range) continue;
      hits.push({ id, hallId, field, ...range });
      break;
    }
  }
  return hits;
}

export function matchingIds(hits, hallId = null) {
  return new Set(hits.map(hit => hallId ? hit.id : hit.hallId ?? hit.id));
}
