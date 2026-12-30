// On-device storage (IndexedDB). Swap these four functions for a HIPAA-eligible backend before real patient use.
const open = () => new Promise((ok, no) => {
  const r = indexedDB.open('toothview', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('cases', { keyPath: 'id' });
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
const run = async (mode, fn) => {
  const db = await open();
  return new Promise((ok, no) => {
    const tx = db.transaction('cases', mode), req = fn(tx.objectStore('cases'));
    tx.oncomplete = () => { db.close(); ok(req.result); };
    tx.onerror = tx.onabort = () => { db.close(); no(tx.error); };
  });
};
export const allCases = async () => (await run('readonly', s => s.getAll())).sort((a, b) => b.created - a.created);
export const getCase = id => run('readonly', s => s.get(id));
export const saveCase = c => run('readwrite', s => s.put(c));
export const deleteCase = id => run('readwrite', s => s.delete(id));
