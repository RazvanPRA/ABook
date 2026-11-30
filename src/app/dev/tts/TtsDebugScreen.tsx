import React from 'react';
import { ScrollView, View } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { AppText, Button, ScreenHeader } from '@/shared/ui';
import { CatalogSection } from '../CatalogSection';
import { styles } from '../catalog.styles';
import { stringParam } from '../routeParams';
import { SpikeSection } from './spike/SpikeSection';
import { SPIKE_THREADS, type SpikeThreads } from './spike/useSpikeChoices';
import { useTtsProbe } from './useTtsProbe';

const isThreads = (value: string | null): value is SpikeThreads =>
  SPIKE_THREADS.some(known => known === value);

/**
 * Dev-only voice check (abook://dev/tts): what the device can speak, and how it reports it.
 * `?model=<id>&threads=<1|2|4>&sid=<n>&run=<any>` runs the M6 spike without tapping.
 */
export function TtsDebugScreen() {
  const navigation = useNavigation();
  const { params } = useRoute();
  const probe = useTtsProbe();
  const threads = stringParam(params, 'threads');
  const defaults = {
    modelId: stringParam(params, 'model'),
    threads: isThreads(threads) ? threads : null,
    speakerId: stringParam(params, 'sid'),
  };
  return (
    <View style={styles.screen} testID="screen-dev-tts">
      <ScreenHeader
        title="Voce"
        variant="compact"
        overline="M5 · AbookTts"
        back={{
          icon: 'chevron-left',
          accessibilityLabel: 'Înapoi',
          onPress: () => navigation.goBack(),
        }}
      />
      <ScrollView contentContainerStyle={styles.content}>
        <SpikeSection
          defaults={defaults}
          autoRun={stringParam(params, 'run')}
        />
        <ActionsSection probe={probe} />
        <CatalogSection title="Evenimente">
          <AppText testID="tts-log">{probe.log.join('\n')}</AppText>
        </CatalogSection>
        <CatalogSection title={`Voci offline (${probe.voices.length})`}>
          {probe.voices.map(({ id, language, quality }) => (
            <AppText key={id} variant="caption">
              {`${language} · ${id} · ${quality}`}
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
      <Button label="Engleză 2×" onPress={() => probe.speak('en-US', 2)} />
      <Button label="Stop" variant="secondary" onPress={probe.stop} />
      <Button label="Setări" variant="ghost" onPress={probe.openSettings} />
    </CatalogSection>
  );
}
