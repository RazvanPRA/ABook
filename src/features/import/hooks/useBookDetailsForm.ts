import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { useSelector } from 'react-redux';
import { selectSettings } from '@/features/settings';
import { preparedAhead } from '@/services/tts';
import { formChanged, keepAudioChanged } from '../state/importSlice';
import { selectImport } from '../state/selectors';
import { useImportDispatch } from './useImportDispatch';

/** The "Detalii carte" form: values from the import slice, edits dispatched back to it. */
export function useBookDetailsForm() {
  const { t } = useTranslation();
  const dispatch = useImportDispatch();
  const { form } = useSelector(selectImport);
  const { voiceId } = useSelector(selectSettings);
  return {
    form,
    /** Only a voice prepared ahead (Kokoro) can keep its audio on disk (M9 decision 4). */
    canKeepAudio: preparedAhead(voiceId),
    titleError:
      form.title.trim() === '' ? t('import.form.titleRequired') : null,
    changeTitle: useCallback(
      (value: string) => dispatch(formChanged({ field: 'title', value })),
      [dispatch],
    ),
    changeAuthor: useCallback(
      (value: string) => dispatch(formChanged({ field: 'author', value })),
      [dispatch],
    ),
    changeKeepAudio: useCallback(
      (value: boolean) => dispatch(keepAudioChanged(value)),
      [dispatch],
    ),
  };
}
