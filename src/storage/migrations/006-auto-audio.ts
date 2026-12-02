import { removeMetaField } from './removeMetaField';
import type { Migration } from './types';

/**
 * 5 → 6 (M9 step 6d): every ready book is turned into audio by Kokoro, so `BookMeta.keepAudio` is
 * gone; stored metas drop it.
 */
export const autoAudioMigration: Migration = {
  version: 6,
  name: 'auto-audio',
  migrate: entries => removeMetaField(entries, 'keepAudio'),
};
