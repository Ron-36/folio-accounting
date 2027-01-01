import React from "react";
import { Text, Linking, Alert } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { WebView } from "react-native-webview";
const uri = process.env.EXPO_PUBLIC_FOLIO_URL;
function navigate(url) {
  if (url === "about:blank") return true;
  try {
    const target = new URL(url);
    if (target.protocol === "mailto:" || target.origin === "https://wa.me") {
      Linking.openURL(url).catch(() =>
        Alert.alert(
          "Cannot open sharing app",
          "Check your email or WhatsApp installation.",
        ),
      );
      return false;
    }
    return target.origin === new URL(uri).origin;
  } catch {
    return false;
  }
}
export default function App() {
  return (
    <SafeAreaProvider>
      <SafeAreaView style={{ flex: 1 }}>
        {uri ? (
          <WebView
            source={{ uri }}
            style={{ flex: 1 }}
            onOpenWindow={({ nativeEvent }) => navigate(nativeEvent.targetUrl)}
            onShouldStartLoadWithRequest={(r) => navigate(r.url)}
          />
        ) : (
          <Text>Set EXPO_PUBLIC_FOLIO_URL to the deployed Folio URL.</Text>
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
