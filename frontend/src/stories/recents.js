// "Recents" on the Add story screen. A web view cannot list the phone's gallery, so this keeps what the person
// picked or shot in the app (on this device only, separate for each account).
const DB = 'smu_story_recents'; const STORE = 'media'; const KEEP = 30; const MAX_BYTES = 30 * 1024 * 1024;
const mem = []; let dbp = null;

const open = () => {
  dbp ||= new Promise((resolve) => {
    try {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id' });
      r.onsuccess = () => resolve(r.result); r.onerror = () => resolve(null); r.onblocked = () => resolve(null);
    } catch { resolve(null); }
  });
  return dbp;
};
const run = (db, mode, fn) => new Promise((resolve, reject) => {
  const t = db.transaction(STORE, mode); const out = fn(t.objectStore(STORE));
  t.oncomplete = () => resolve(out?.result); t.onerror = () => reject(t.error); t.onabort = () => reject(t.error);
});
const all = async () => {
  const db = await open(); let rows = [];
  if (db) { try { rows = await run(db, 'readonly', (s) => s.getAll()); } catch { rows = []; } }
  return [...rows, ...mem].sort((a, b) => b.createdAt - a.createdAt);
};

export const recents = {
  async list(owner) { return (await all()).filter((x) => x.owner === owner); },
  async add(owner, files) {
    const db = await open(); const added = [];
    for (const file of files) {
      if (file.size > MAX_BYTES) continue; // big videos still post, they are just not remembered
      const id = `${owner}:${file.name}:${file.size}:${file.lastModified}`; // picking the same file again moves it to the top
      const item = { id, owner, file, createdAt: Date.now() + added.length };
      added.push(item);
      try { if (!db) throw new Error('no storage'); await run(db, 'readwrite', (s) => s.put(item)); } catch { mem.unshift(item); }
    }
    const old = (await all()).filter((x) => x.owner === owner).slice(KEEP);
    if (db && old.length) { try { await run(db, 'readwrite', (s) => { old.forEach((x) => s.delete(x.id)); }); } catch { /* keep them */ } }
    return added;
  },
};
