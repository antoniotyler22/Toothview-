// Signed out: on-device storage (IndexedDB). Signed in: the Supabase server. Unfinished drafts always stay on the phone.
import * as cloud from './cloud.js';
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
const local_allCases = async () => (await run('readonly', s => s.getAll())).sort((a, b) => b.created - a.created);
const local_getCase = id => run('readonly', s => s.get(id));
const local_saveCase = c => run('readwrite', s => s.put(c));
const local_deleteCase = id => run('readwrite', s => s.delete(id));
// The unfinished check, so closing the app does not lose photos.
export const getDraft = () => run('readonly', s => s.get('draft'), 'kv');
export const saveDraft = d => run('readwrite', s => s.put(d, 'draft'), 'kv');
export const clearDraft = () => run('readwrite', s => s.delete('draft'), 'kv');
const local_getKV = k => run('readonly', s => s.get(k), 'kv');
const local_setKV = (k, v) => run('readwrite', s => s.put(v, k), 'kv');
export const allCases = () => cloud.on() ? cloud.allCases() : local_allCases();
export const getCase = id => cloud.on() ? cloud.getCase(id) : local_getCase(id);
export const saveCase = c => cloud.on() ? cloud.saveCase(c) : local_saveCase(c);
export const deleteCase = id => cloud.on() ? cloud.deleteCase(id) : local_deleteCase(id);
export const getKV = k => cloud.on() ? cloud.getKV(k) : local_getKV(k);
export const setKV = (k, v) => cloud.on() ? cloud.setKV(k, v) : local_setKV(k, v);
