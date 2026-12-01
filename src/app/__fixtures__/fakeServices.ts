import type { BootRepository } from '@/repositories';
import { FakeBackupPicker } from '@/services/picker/testing';
import { FakeFileSharer } from '@/services/share/testing';
import { FakePlaybackNotifier, FakeTtsEngine } from '@/services/tts/testing';
import { InMemoryFileStore, InMemoryKeyValueStore } from '@/storage/testing';
import { createAppServices, type AppServices } from '../dependencies';

/** The real repositories over in-memory stores and a fake voice, as `App` would use them. */
export const fakeServices = () => {
  const kv = new InMemoryKeyValueStore();
  const files = new InMemoryFileStore();
  const tts = new FakeTtsEngine();
  const notifier = new FakePlaybackNotifier();
  const sharer = new FakeFileSharer();
  const backupPicker = new FakeBackupPicker();
  const services: AppServices = {
    ...createAppServices({ kv, files }),
    ttsEngine: tts,
    playbackNotifier: notifier,
    fileSharer: sharer,
    backupPicker,
  };
  return { kv, files, tts, notifier, sharer, backupPicker, services };
};

/** Services whose boot repository is replaced (e.g. a slow or failing one). */
export const withBoot = (
  services: AppServices,
  boot: Partial<BootRepository>,
): AppServices => ({
  ...services,
  bootRepository: { ...services.bootRepository, ...boot },
});
