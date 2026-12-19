import { StyleSheet } from 'react-native';
import { WebView } from 'react-native-webview';

import { Header } from '@/flow2/components/Header';
import { Screen } from '@/flow2/components/Screen';

export const TERMS_URL = 'https://app.erpportaal.nl/api/serviospot/terms';

export function LegalWebView({ title, url }: { title: string; url: string }) {
  return (
    <Screen scroll={false} style={styles.screen} header={<Header title={title} back />}>
      <WebView
        source={{ uri: url }}
        style={styles.webView}
        startInLoadingState
        javaScriptEnabled
        domStorageEnabled
        setSupportMultipleWindows={false}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: 0, paddingBottom: 0, gap: 0 },
  webView: { flex: 1, backgroundColor: 'transparent' },
});
