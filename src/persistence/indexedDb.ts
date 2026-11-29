import { migrateStudy } from '@/model/migrations';
import { toMeta, type Study, type StudyMeta } from '@/model/types';
import type { StudyRepository } from './StudyRepository';

/**
 * IndexedDB implementation (tiny hand-rolled wrapper, no dependency).
 *
 * Why IndexedDB rather than localStorage: localStorage is capped at ~5 MB per origin and is
 * synchronous; a 5,000 × 30 study is ~2–4 MB of JSON before saved charts. IndexedDB's quota is a
 * share of free disk and it stores structured clones without JSON encoding.
 *
 * Two object stores: `studies` (full documents) and `meta` (list rows, so `list()` never loads
 * every full study).
 */
const DB_NAME = 'modulo-lab';
const DB_VERSION = 1;

function req<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error('Transaction aborted'));
  });
}

export class IndexedDbStudyRepository implements StudyRepository {
  private dbp: Promise<IDBDatabase> | null = null;

  constructor(
    private readonly factory: IDBFactory = globalThis.indexedDB,
    private readonly name = DB_NAME,
  ) {}

  private db(): Promise<IDBDatabase> {
    if (!this.dbp) {
      this.dbp = new Promise((resolve, reject) => {
        const open = this.factory.open(this.name, DB_VERSION);
        open.onupgradeneeded = () => {
          const db = open.result;
          if (!db.objectStoreNames.contains('studies'))
            db.createObjectStore('studies', { keyPath: 'id' });
          if (!db.objectStoreNames.contains('meta'))
            db.createObjectStore('meta', { keyPath: 'id' });
        };
        open.onsuccess = () => resolve(open.result);
        open.onerror = () => reject(open.error);
      });
    }
    return this.dbp;
  }

  async list(): Promise<StudyMeta[]> {
    const db = await this.db();
    const rows = await req(
      db.transaction('meta').objectStore('meta').getAll() as IDBRequest<StudyMeta[]>,
    );
    return rows.sort((a, b) => b.updatedAt - a.updatedAt);
  }

  async get(id: string): Promise<Study | null> {
    const db = await this.db();
    const doc = await req(db.transaction('studies').objectStore('studies').get(id));
    return doc ? migrateStudy(doc) : null;
  }

  async save(study: Study): Promise<void> {
    const db = await this.db();
    const tx = db.transaction(['studies', 'meta'], 'readwrite');
    tx.objectStore('studies').put(study);
    tx.objectStore('meta').put(toMeta(study));
    await txDone(tx);
  }

  async delete(id: string): Promise<void> {
    const db = await this.db();
    const tx = db.transaction(['studies', 'meta'], 'readwrite');
    tx.objectStore('studies').delete(id);
    tx.objectStore('meta').delete(id);
    await txDone(tx);
  }
}
