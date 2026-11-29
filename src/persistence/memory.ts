import { migrateStudy } from '@/model/migrations';
import { toMeta, type Study, type StudyMeta } from '@/model/types';
import type { StudyRepository } from './StudyRepository';

/** In-memory repository (tests, and fallback when IndexedDB is unavailable e.g. some private modes). */
export class MemoryStudyRepository implements StudyRepository {
  private docs = new Map<string, string>();

  async list(): Promise<StudyMeta[]> {
    return [...this.docs.values()]
      .map((j) => toMeta(JSON.parse(j) as Study))
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }
  async get(id: string): Promise<Study | null> {
    const j = this.docs.get(id);
    return j ? migrateStudy(JSON.parse(j)) : null;
  }
  async save(study: Study): Promise<void> {
    this.docs.set(study.id, JSON.stringify(study));
  }
  async delete(id: string): Promise<void> {
    this.docs.delete(id);
  }
}
