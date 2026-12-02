import { useCallback, useRef } from 'react';
import type { NavigationState } from '@react-navigation/native';

/** What the navigator needs to come back where it was after a font scale change. */
export interface FontScaleRemount {
  /** Changes with the font scale: a new key mounts the navigator again. */
  key: string;
  /** `undefined` on the first mount, so a start link still opens its screen. */
  initialState: NavigationState | undefined;
  onStateChange: (state: NavigationState | undefined) => void;
}

/**
 * The activity handles `fontScale` itself (M8 step 9), so a new system text size no longer
 * restarts the app; but text already on screen keeps its old measure. Mounting the navigator again,
 * at the same screens, measures everything at the new size. A text being typed and scroll
 * positions are lost, which is rare enough: the setting changes outside the app.
 */
export function useFontScaleRemount(fontScale: number): FontScaleRemount {
  const state = useRef<NavigationState | undefined>(undefined);
  const onStateChange = useCallback((next: NavigationState | undefined) => {
    state.current = next;
  }, []);
  return {
    key: String(fontScale),
    // Read by the navigator only when it mounts
    initialState: state.current,
    onStateChange,
  };
}
