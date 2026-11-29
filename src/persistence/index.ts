/**
 * THE persistence switch. To move to a real database, implement `StudyRepository`
 * (e.g. `HttpStudyRepository` calling Vercel Functions) and return it here. Nothing else changes.
 */
import { IndexedDbStudyRepository } from './indexedDb';
import { MemoryStudyRepository } from './memory';
import type { StudyRepository } from './StudyRepository';

export type { StudyRepository } from './StudyRepository';

function create(): StudyRepository {
  if (typeof indexedDB !== 'undefined') return new IndexedDbStudyRepository();
  return new MemoryStudyRepository();
}

export const repository: StudyRepository = create();
