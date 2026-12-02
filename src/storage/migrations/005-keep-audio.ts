import { addMetaField } from './addMetaField';
import { addSettingsField } from './addSettingsField';
import type { Migration } from './types';

/**
 * 4 → 5 (M9): `BookMeta.keepAudio`, off for every existing book, and `Settings.readyChapters`, the
 * chapters on disk before a kept book is "Gata de ascultat" (2).
 */
export const keepAudioMigration: Migration = {
  version: 5,
  name: 'keep-audio',
  migrate: entries =>
    addSettingsField(
      addMetaField(entries, 'keepAudio', false),
      'readyChapters',
      2,
    ),
};
