import React from "react";
import { Text, Linking, Alert } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { WebView } from "react-native-webview";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
async function shareReport({ nativeEvent: { url, data } }) {
  try {
    if (new URL(url).origin !== new URL(uri).origin) return;
    const { type, filename, payload } = JSON.parse(data);
    if (
      type !== "folio-report" ||
      !/^[-a-z0-9]+\.(pdf|csv)$/i.test(filename) ||
      typeof payload !== "string"
    )
      return;
    if (!(await Sharing.isAvailableAsync())) throw Error();
    const file = new File(Paths.cache, filename);
    file.write(payload, { encoding: "base64" });
    await Sharing.shareAsync(file.uri, {
      mimeType: filename.endsWith(".pdf") ? "application/pdf" : "text/csv",
    });
  } catch {
    Alert.alert("Report sharing failed", "Try the browser download instead.");
  }
}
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
            onMessage={shareReport}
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
