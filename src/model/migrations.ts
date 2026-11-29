import { defaultStyle } from './defaults';
import { SCHEMA_VERSION, type Study } from './types';

type AnyDoc = Record<string, unknown> & { schemaVersion?: number };

/**
 * Ordered migrations: `migrations[n]` upgrades a document from version n to n+1.
 * Version 0 = documents written before versioning existed (pre-release); normalises shape.
 */
const migrations: Record<number, (doc: AnyDoc) => AnyDoc> = {
  0: (doc) => ({
    ...doc,
    variables: Array.isArray(doc.variables) ? doc.variables : [],
    subjects: Array.isArray(doc.subjects) ? doc.subjects : [],
    charts: Array.isArray(doc.charts) ? doc.charts : [],
    schemaVersion: 1,
  }),
};

export class MigrationError extends Error {}

export function migrateStudy(input: unknown): Study {
  if (!input || typeof input !== 'object') throw new MigrationError('Not a study document');
  let doc = { ...(input as AnyDoc) };
  let v = typeof doc.schemaVersion === 'number' ? doc.schemaVersion : 0;
  if (v > SCHEMA_VERSION) {
    throw new MigrationError(
      `This study was saved by a newer version of Modulo Lab (schema ${v}). Please update the app.`,
    );
  }
  while (v < SCHEMA_VERSION) {
    const m = migrations[v];
    if (!m) throw new MigrationError(`No migration from schema ${v}`);
    doc = m(doc);
    v = doc.schemaVersion as number;
  }
  if (typeof doc.id !== 'string' || typeof doc.name !== 'string') {
    throw new MigrationError('Study is missing id or name');
  }
  const study = doc as unknown as Study;
  // Forward-compatible defaults for chart style keys added later within the same schema.
  study.charts = study.charts.map((c) => ({ ...c, style: { ...defaultStyle(), ...c.style } }));
  return study;
}
