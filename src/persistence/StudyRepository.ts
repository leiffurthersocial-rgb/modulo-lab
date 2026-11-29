import type { Study, StudyMeta } from '@/model/types';

/**
 * The only contract the app uses for storage. Implementations:
 *  - IndexedDbStudyRepository (browser, current default)
 *  - MemoryStudyRepository (tests)
 *  - planned: HttpStudyRepository → Vercel Functions → Postgres (see docs/data-model.md)
 *
 * All methods are async so a network-backed implementation drops in without touching callers.
 * Implementations must run `migrateStudy` on everything they read.
 */
export interface StudyRepository {
  list(): Promise<StudyMeta[]>;
  get(id: string): Promise<Study | null>;
  save(study: Study): Promise<void>;
  delete(id: string): Promise<void>;
}
