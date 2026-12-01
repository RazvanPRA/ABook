import React, { type PropsWithChildren } from 'react';
import { StatusBar, StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { color, ThemeProvider } from '@/shared/theme';
import type { AppServices } from '../dependencies';
import { I18nProvider } from './I18nProvider';
import { PdfExtractorHost } from './PdfExtractorHost';
import { ServicesProvider } from './ServicesProvider';

/**
 * App-wide providers that outlive a session: services outside, UI context inside, and the PDF host,
 * which keeps its WebView across a restore. Each `AppSession` adds its own store.
 */
export function AppProviders({
  services,
  children,
}: PropsWithChildren<{ services: AppServices }>) {
  return (
    <ServicesProvider services={services}>
      <UiProviders>
        {children}
        <PdfExtractorHost transport={services.pdfTransport} />
      </UiProviders>
    </ServicesProvider>
  );
}

function UiProviders({ children }: PropsWithChildren) {
  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <ThemeProvider>
          <I18nProvider>
            {/* RN 0.88 is edge-to-edge: no backgroundColor, the root view paints color.bg behind it */}
            <StatusBar barStyle="light-content" />
            {children}
          </I18nProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.bg },
});
