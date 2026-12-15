import { matchRecords } from './search-core.js';

self.onmessage = ({ data }) => {
  try { self.postMessage({ hits: matchRecords(data.records, data.query, data.regex) }); }
  catch (error) { self.postMessage({ error: error.message }); }
};
