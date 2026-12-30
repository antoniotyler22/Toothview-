// On-device storage (IndexedDB). Swap these four functions for a HIPAA-eligible backend before real patient use.
const open = () => new Promise((ok, no) => {
  const r = indexedDB.open('toothview', 2);
  r.onupgradeneeded = () => {
    const names = r.result.objectStoreNames;
    if (!names.contains('cases')) r.result.createObjectStore('cases', { keyPath: 'id' });
    if (!names.contains('kv')) r.result.createObjectStore('kv');
  };
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
const run = async (mode, fn, store = 'cases') => {
  const db = await open();
  return new Promise((ok, no) => {
    const tx = db.transaction(store, mode), req = fn(tx.objectStore(store));
    tx.oncomplete = () => { db.close(); ok(req.result); };
    tx.onerror = tx.onabort = () => { db.close(); no(tx.error); };
  });
};
export const allCases = async () => (await run('readonly', s => s.getAll())).sort((a, b) => b.created - a.created);
export const getCase = id => run('readonly', s => s.get(id));
export const saveCase = c => run('readwrite', s => s.put(c));
export const deleteCase = id => run('readwrite', s => s.delete(id));
// The unfinished check, so closing the app does not lose photos.
export const getDraft = () => run('readonly', s => s.get('draft'), 'kv');
export const saveDraft = d => run('readwrite', s => s.put(d, 'draft'), 'kv');
export const clearDraft = () => run('readwrite', s => s.delete('draft'), 'kv');
export const getKV = k => run('readonly', s => s.get(k), 'kv');
export const setKV = (k, v) => run('readwrite', s => s.put(v, k), 'kv');
