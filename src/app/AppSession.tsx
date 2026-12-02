import React, { useCallback, useState } from 'react';
import {
  NavigationContainer,
  type LinkingOptions,
} from '@react-navigation/native';
import { useWindowDimensions } from 'react-native';
import BootSplash from 'react-native-bootsplash';
import type { CheckedBackup } from '@/repositories';
import { logger, perfLog } from '@/shared/utils';
import { featureDependencies, type AppServices } from './dependencies';
import { navigationTheme, RootNavigator } from './navigation';
import type { RootStackParamList } from './navigation/types';
import { useFontScaleRemount } from './navigation/useFontScaleRemount';
import { BackupRestoreProvider } from './providers/BackupRestoreProvider';
import { StoreProvider } from './providers/StoreProvider';
import { restoreLibrary } from './restore/restoreLibrary';
import { createAppStore } from './store';
import { useAppBackground } from './useAppBackground';
import { useBootstrap } from './useBootstrap';

export interface AppSessionProps {
  services: AppServices;
  link: {
    linking: LinkingOptions<RootStackParamList>;
    /** Stops keeping links, once the navigator listens. */
    release: () => void;
  };
  /** A new session after a restore. */
  onRestart: () => void;
}

/**
 * One life of the stored data: its store, its boot and the navigator, mounted only after hydration
 * (so the splash hides after it). A restore writes the backup, then asks for a new session.
 */
export function AppSession({ services, link, onRestart }: AppSessionProps) {
  const [store] = useState(() => createAppStore(featureDependencies(services)));
  const ready = useBootstrap(services.bootRepository, store.dispatch);
  useAppBackground(store.dispatch);
  const { linking, release } = link;
  const remount = useFontScaleRemount(useWindowDimensions().fontScale);
  const onReady = useCallback(() => {
    release();
    // The first useful screen (Library with its data, or any linked screen): startup ends here
    perfLog.markOnce('firstScreen');
    BootSplash.hide({ fade: true });
  }, [release]);
  const restore = useCallback(
    async (backup: CheckedBackup) => {
      try {
        await restoreLibrary(store, services, backup);
      } catch (error) {
        // Whatever was written, the next boot makes a library of it
        logger.warn('restore failed', error);
      } finally {
        onRestart();
      }
    },
    [store, services, onRestart],
  );
  return (
    <StoreProvider store={store}>
      <BackupRestoreProvider restore={restore}>
        {ready && (
          <NavigationContainer
            key={remount.key}
            initialState={remount.initialState}
            onStateChange={remount.onStateChange}
            linking={linking}
            theme={navigationTheme}
            onReady={onReady}
          >
            <RootNavigator />
          </NavigationContainer>
        )}
      </BackupRestoreProvider>
    </StoreProvider>
  );
}
