import React from 'react';
import { ScrollView, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { AppText, Button, ScreenHeader } from '@/shared/ui';
import { CatalogSection } from '../CatalogSection';
import { styles } from '../catalog.styles';
import { useTtsLink } from './useTtsLink';
import { useTtsPrepare } from './useTtsPrepare';
import { useTtsProbe } from './useTtsProbe';

/**
 * Dev-only voice check (abook://dev/tts): what the device can speak, and how it reports it.
 * `?run=<any>&voice=<id>&rate=<r>&pitch=<p>` speaks without tapping (see `useTtsLink`).
 */
export function TtsDebugScreen() {
  const navigation = useNavigation();
  const probe = useTtsProbe();
  const prepared = useTtsPrepare(probe.speak);
  useTtsLink({ speak: probe.speak, prepare: prepared.prepare });
  return (
    <View style={styles.screen} testID="screen-dev-tts">
      <ScreenHeader
        title="Voce"
        variant="compact"
        overline="M6 · AbookTts"
        back={{
          icon: 'chevron-left',
          accessibilityLabel: 'Înapoi',
          onPress: () => navigation.goBack(),
        }}
      />
      <ScrollView contentContainerStyle={styles.content}>
        <ActionsSection probe={probe} />
        <CatalogSection title="Pregătit pe disc">
          <AppText testID="tts-prepared">{prepared.line}</AppText>
          <Button
            label="Kokoro pregătit"
            onPress={() =>
              prepared.prepare({ voiceId: 'neural:kokoro:af_heart' })
            }
          />
          <Button
            label="Șterge pregătirea"
            variant="ghost"
            onPress={prepared.clear}
          />
        </CatalogSection>
        <CatalogSection title="Evenimente">
          <AppText testID="tts-log">{probe.log.join('\n')}</AppText>
        </CatalogSection>
        <CatalogSection title={`Voci offline (${probe.voices.length})`}>
          {probe.voices.map(({ id, language, quality, kind }) => (
            <AppText key={id} variant="caption">
              {`${kind} · ${language} · ${id} · ${quality}`}
            </AppText>
          ))}
        </CatalogSection>
      </ScrollView>
    </View>
  );
}

function ActionsSection({ probe }: { probe: ReturnType<typeof useTtsProbe> }) {
  return (
    <CatalogSection title="Fraze">
      <Button label="Engleză" onPress={() => probe.speak('en-US')} />
      <Button
        label="Engleză 2×"
        onPress={() => probe.speak('en-US', { rate: 2 })}
      />
      <Button
        label="Piper"
        onPress={() => probe.speak('en-US', { voiceId: 'neural:piper:lessac' })}
      />
      <Button
        label="Kokoro"
        onPress={() =>
          probe.speak('en-US', { voiceId: 'neural:kokoro:af_heart' })
        }
      />
      <Button label="Stop" variant="secondary" onPress={probe.stop} />
      <Button label="Setări" variant="ghost" onPress={probe.openSettings} />
    </CatalogSection>
  );
}
