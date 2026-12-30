import React from "react";
import { Text } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { WebView } from "react-native-webview";
const uri = process.env.EXPO_PUBLIC_FOLIO_URL;
export default function App() {
  return (
    <SafeAreaProvider>
      <SafeAreaView style={{ flex: 1 }}>
        {uri ? (
          <WebView
            source={{ uri }}
            style={{ flex: 1 }}
            onShouldStartLoadWithRequest={(r) =>
              r.url === "about:blank" ||
              new URL(r.url).origin === new URL(uri).origin
            }
          />
        ) : (
          <Text>Set EXPO_PUBLIC_FOLIO_URL to the deployed Folio URL.</Text>
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
