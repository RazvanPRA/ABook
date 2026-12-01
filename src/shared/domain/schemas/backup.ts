import { z } from 'zod';
import { isoDateSchema } from './primitives';

/**
 * A backup file (PROMPT §4, M7 decision 1): every `abk:*` entry as stored, except
 * `abk:schemaVersion`, which is the envelope's `schemaVersion`. Chapter text included, PDFs not.
 */
export const backupSchema = z.object({
  schemaVersion: z.number().int().min(1),
  exportedAt: isoDateSchema,
  entries: z.record(z.string(), z.string()),
});

export type Backup = z.infer<typeof backupSchema>;
