import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { BookMeta } from '@/shared/domain';
import { space } from '@/shared/theme';
import { AppText, Button } from '@/shared/ui';
import { useWholeBook } from '../../hooks/useWholeBook';
import type { WholeBookState } from '../../services/wholeBookState';

interface VoicePreparationProps {
  book: BookMeta;
}

/** "Pregătește toată cartea" for a voice prepared ahead (M6 step 7); nothing for the others. */
export function VoicePreparation({ book }: VoicePreparationProps) {
  const { t } = useTranslation();
  const { shown, state, start, stop } = useWholeBook(book);
  const line = useLine(state);
  if (!shown) {
    return null;
  }
  const working = state.type === 'working';
  return (
    <View style={styles.root} testID="book-voice-preparation">
      <AppText variant="caption" color="textMuted">
        {line}
      </AppText>
      {working ? (
        <Button label={t('book.prepare.stop')} variant="ghost" onPress={stop} />
      ) : state.type === 'idle' ? (
        <Button
          label={t('book.prepare.action')}
          variant="secondary"
          onPress={start}
        />
      ) : null}
    </View>
  );
}

/** The line over the button, in whichever state the preparation is. */
function useLine(state: WholeBookState): string {
  const { t } = useTranslation();
  switch (state.type) {
    case 'idle':
      return t('book.prepare.hint');
    case 'done':
      return t('book.prepare.done');
    case 'full':
      return t('book.prepare.full');
    case 'working':
      return t(
        state.charging ? 'book.prepare.working' : 'book.prepare.waiting',
        {
          percent: state.percent,
        },
      );
  }
}

const styles = StyleSheet.create({
  root: { gap: space.sm },
});
