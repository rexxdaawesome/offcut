// Browser storage for projects and imported media. Falls back to null when IndexedDB is unavailable.
const DB = 'offcut', VER = 1;
const req = (r) => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });

class IDBStore {
  constructor(db) { this.db = db; }
  tx(name, mode = 'readonly') { return this.db.transaction(name, mode).objectStore(name); }
  saveProject(p) { return req(this.tx('projects', 'readwrite').put({ ...p, updated: p.updated || Date.now() })); }
  async listProjects() { return (await req(this.tx('projects').getAll())).sort((a, b) => b.updated - a.updated); }
  getProject(id) { return req(this.tx('projects').get(id)); }
  async deleteProject(id) {
    const p = await this.getProject(id).catch(() => null);
    await req(this.tx('projects', 'readwrite').delete(id));
    for (const m of p?.media || []) if (m.stored) await this.deleteMedia(m.id).catch(() => {});
  }
  deleteMedia(id) { return req(this.tx('media', 'readwrite').delete(id)); }
  putMedia(id, blob) { return req(this.tx('media', 'readwrite').put(blob, id)); }
  getMedia(id) { return req(this.tx('media').get(id)); }
}

export class MemoryStore {
  constructor() { this.p = new Map(); this.m = new Map(); this.persistent = false; }
  async saveProject(p) { this.p.set(p.id, structuredClone(p)); }
  async listProjects() { return [...this.p.values()].sort((a, b) => b.updated - a.updated); }
  async getProject(id) { return this.p.get(id); }
  async deleteProject(id) { const p = this.p.get(id); this.p.delete(id); for (const m of p?.media || []) if (m.stored) this.m.delete(m.id); }
  async deleteMedia(id) { this.m.delete(id); }
  async putMedia(id, b) { this.m.set(id, b); }
  async getMedia(id) { return this.m.get(id); }
}

export async function openStore() {
  try {
    if (!globalThis.indexedDB) return null;
    const r = indexedDB.open(DB, VER);
    r.onupgradeneeded = () => {
      const db = r.result;
      if (!db.objectStoreNames.contains('projects')) db.createObjectStore('projects', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('media')) db.createObjectStore('media');
    };
    const s = new IDBStore(await req(r));
    s.persistent = true;
    return s;
  } catch { return null; }
}

/** Saves the project once; if this browser refuses the write, returns a MemoryStore so editing still works. */
export async function writableStore(store, project) {
  try { await store.saveProject(project); return store; } catch {
    const m = new MemoryStore(); await m.saveProject(project); return m;
  }
}
