import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useSelector } from 'react-redux';
import {
  DEFAULT_SETTINGS,
  READY_CHAPTERS,
  type ReadyChapters,
} from '@/shared/domain';
import type { SelectOption } from '@/shared/ui';
import { selectSettings } from '../state/selectors';
import { changeSettings } from '../state/settingsThunks';
import { useSettingsDispatch } from './useSettingsDispatch';

const chaptersOf = (value: string): ReadyChapters =>
  READY_CHAPTERS.find(count => String(count) === value) ??
  DEFAULT_SETTINGS.readyChapters;

/** "Capitole gata înainte de ascultare" for kept books (M9 decision 10). */
export function useReadyChapters() {
  const { t } = useTranslation();
  const dispatch = useSettingsDispatch();
  const { readyChapters } = useSelector(selectSettings);
  const options = useMemo<SelectOption<string>[]>(
    () =>
      READY_CHAPTERS.map(count => ({
        value: String(count),
        label: t('settings.storage.readyChaptersOption', { count }),
      })),
    [t],
  );
  return {
    value: String(readyChapters),
    options,
    onChange: (value: string) =>
      dispatch(changeSettings({ readyChapters: chaptersOf(value) })),
  };
}
