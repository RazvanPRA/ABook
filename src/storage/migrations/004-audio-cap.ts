import { addSettingsField } from './addSettingsField';
import type { Migration } from './types';

/**
 * 3 → 4: `Settings.audioCapMb`, the limit of Kokoro's generated audio (M7 step 5). Stored settings
 * get the limit the app used until now, 1 GB, so backups and reads stay strict.
 */
export const audioCapMigration: Migration = {
  version: 4,
  name: 'audio-cap',
  migrate: entries => addSettingsField(entries, 'audioCapMb', 1024),
};
