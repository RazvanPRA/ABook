import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { space } from '@/shared/theme';
import { AppText, ListRow } from '@/shared/ui';
import type { WholeBook } from '../../hooks/useWholeBook';
import { usePreparationLine } from './usePreparationLine';

interface VoicePreparationProps {
  audio: WholeBook;
}

/**
 * The Kokoro voices turn every ready book into audio by themselves (M9 step 6d): a message saying
 * so, and, for a saved Kokoro voice, how far it is and how many Kokoro voices hold the whole book.
 */
export function VoicePreparation({ audio }: VoicePreparationProps) {
  const { t } = useTranslation();
  const line = usePreparationLine(audio);
  if (!audio.auto) {
    return null;
  }
  const { voicesDone } = audio;
  return (
    <View style={styles.root} testID="book-voice-preparation">
      <ListRow
        title={t('book.auto.title')}
        subtitle={t('book.auto.detail')}
        divider={false}
      />
      {audio.shown ? (
        <AppText variant="caption" color="textMuted">
          {line}
        </AppText>
      ) : null}
      {voicesDone && voicesDone.total > 0 ? (
        <AppText variant="caption" color="textMuted">
          {t('book.auto.voices', { ...voicesDone })}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: space.sm },
});
