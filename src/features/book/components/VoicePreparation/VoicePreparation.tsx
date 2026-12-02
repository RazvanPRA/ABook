import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { space } from '@/shared/theme';
import { AppText, Button, ListRow, Switch } from '@/shared/ui';
import type { WholeBook } from '../../hooks/useWholeBook';
import { usePreparationLine } from './usePreparationLine';

interface VoicePreparationProps {
  audio: WholeBook;
}

/**
 * A voice prepared ahead (Kokoro): "Păstrează audio pregătit" (M9), how far it is, and for a book
 * that isn't kept, "Pregătește toată cartea" (M6 step 7). Nothing for the other voices.
 */
export function VoicePreparation({ audio }: VoicePreparationProps) {
  const { t } = useTranslation();
  const line = usePreparationLine(audio);
  if (!audio.shown) {
    return null;
  }
  const { state } = audio;
  return (
    <View style={styles.root} testID="book-voice-preparation">
      <ListRow
        title={t('book.keep.title')}
        subtitle={t('book.keep.detail')}
        divider={false}
        trailing={
          <Switch
            value={audio.kept}
            onValueChange={audio.setKept}
            accessibilityLabel={t('book.keep.title')}
          />
        }
      />
      <AppText variant="caption" color="textMuted">
        {line}
      </AppText>
      {audio.kept && audio.voicesDone && audio.voicesDone.total > 0 ? (
        <AppText variant="caption" color="textMuted">
          {t('book.keep.voices', { ...audio.voicesDone })}
        </AppText>
      ) : null}
      {audio.kept ? null : state.type === 'working' ? (
        <Button
          label={t('book.prepare.stop')}
          variant="ghost"
          onPress={audio.stop}
        />
      ) : state.type === 'idle' ? (
        <Button
          label={t('book.prepare.action')}
          variant="secondary"
          onPress={audio.start}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: space.sm },
});
