import { migrateStudy } from '@/model/migrations';
import { SCHEMA_VERSION, type Study } from '@/model/types';

export const BACKUP_FORMAT = 'modulo-lab-backup';

export interface Backup {
  format: typeof BACKUP_FORMAT;
  schemaVersion: number;
  exportedAt: string;
  studies: Study[];
}

export function createBackup(studies: Study[]): Backup {
  return {
    format: BACKUP_FORMAT,
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    studies,
  };
}

/** Parse a backup (or a single exported study) and migrate every study to the current schema. */
export function parseBackup(json: string): Study[] {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    throw new Error('File is not valid JSON');
  }
  if (data && typeof data === 'object' && (data as Backup).format === BACKUP_FORMAT) {
    const list = (data as Backup).studies;
    if (!Array.isArray(list)) throw new Error('Backup contains no studies');
    return list.map(migrateStudy);
  }
  // Single study document
  return [migrateStudy(data)];
}
