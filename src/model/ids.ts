import type { Subject } from './types';

let counter = 0;
/** Short collision-resistant id (crypto when available). */
export function uid(prefix = ''): string {
  const c = globalThis.crypto;
  if (c?.randomUUID) return prefix + c.randomUUID().replace(/-/g, '').slice(0, 12);
  counter = (counter + 1) % 1e6;
  return (
    prefix + Date.now().toString(36) + counter.toString(36) + Math.random().toString(36).slice(2, 6)
  );
}

/**
 * Next free auto subject label: S01, S02, … The prefix and padding follow the existing labels
 * (e.g. "P001" → "P002"); padding grows when needed (S99 → S100).
 */
export function nextSubjectLabel(subjects: Pick<Subject, 'label'>[], offset = 0): string {
  let prefix = 'S';
  let width = 2;
  let max = 0;
  for (const s of subjects) {
    const m = s.label.match(/^([A-Za-z_-]*)(\d+)$/);
    if (!m) continue;
    const n = parseInt(m[2], 10);
    if (n >= max) {
      max = n;
      prefix = m[1] || prefix;
      width = Math.max(2, m[2].length);
    }
  }
  return prefix + String(max + 1 + offset).padStart(width, '0');
}
