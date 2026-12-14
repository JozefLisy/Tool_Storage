const normalize = value => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('sk');

export function matchRecords(records, query, regex = false) {
  if (query.length > 200) throw new Error('Vyhľadávací výraz môže mať najviac 200 znakov.');
  if (!query) return records.map(record => record.id);
  let matches;
  if (regex) {
    let pattern;
    try { pattern = new RegExp(query, 'iu'); }
    catch { throw new Error('Neplatný regulárny výraz. Skontroluj zátvorky a špeciálne znaky.'); }
    matches = value => pattern.test(value);
  } else {
    const needle = normalize(query.trim());
    matches = value => normalize(value).includes(needle);
  }
  return records.filter(record => record.fields.some(matches)).map(record => record.id);
}
