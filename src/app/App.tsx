import React, { useCallback, useMemo, useState } from 'react';
import { getAppServices, type AppServices } from './dependencies';
import { AppSession } from './AppSession';
import { usePendingLink } from './navigation';
import { usePerfLaunch } from './perf/usePerfLaunch';
import { AppProviders } from './providers/AppProviders';

export interface AppProps {
  /** Injected in tests; the real storage-backed services otherwise. */
  services?: AppServices;
  /** Measurement markers on (an initial prop from MainActivity, M8). */
  perf?: boolean;
}

/**
 * The services are pinned on the first render: a Fast Refresh of dependencies.ts would otherwise
 * hand the PDF host a new transport while the store's extractor still uses the old one (M3 step
 * 17). Everything that follows the stored data (store, boot, navigator) lives in `AppSession`, made
 * again after a backup is restored (M7 decision 9): `generation` is its key.
 */
export function App({ services: given, perf = false }: AppProps) {
  usePerfLaunch(perf);
  const [services] = useState(() => given ?? getAppServices());
  const [generation, setGeneration] = useState(0);
  const restart = useCallback(() => setGeneration(count => count + 1), []);
  const { linking, release } = usePendingLink();
  // Only the first session opens the link the app was started with
  const link = useMemo(
    () => ({
      linking:
        generation === 0
          ? linking
          : { ...linking, getInitialURL: async () => null },
      release,
    }),
    [generation, linking, release],
  );
  return (
    <AppProviders services={services}>
      <AppSession
        key={generation}
        services={services}
        link={link}
        onRestart={restart}
      />
    </AppProviders>
  );
}
