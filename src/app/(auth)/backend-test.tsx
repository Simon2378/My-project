import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { getBackendHealth } from "@/data/backend-service";
import { useEffect, useState } from "react";
import { ScrollView, StyleSheet } from "react-native";

export default function BackendTestScreen() {
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;

    async function checkHealth() {
      try {
        const result = await getBackendHealth();
        if (isMounted) {
          setStatus(result.status);
          setError(null);
        }
      } catch (err) {
        if (isMounted) {
          setStatus(null);
          setError(err instanceof Error ? err.message : "Unknown error");
        }
      }
    }

    checkHealth();
    return () => {
      isMounted = false;
    };
  }, []);

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <ThemedView style={styles.card}>
        <ThemedText type="title">Backend test</ThemedText>
        <ThemedText type="small">
          The app will call the backend using the configured API URL.
        </ThemedText>
        <ThemedText type="smallBold" style={styles.result}>
          {status ? `Backend status: ${status}` : "Checking..."}
        </ThemedText>
        {error ? (
          <ThemedText type="small" themeColor="danger">
            {error}
          </ThemedText>
        ) : null}
      </ThemedView>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  card: {
    width: "100%",
    maxWidth: 700,
    gap: 16,
    padding: 20,
  },
  result: {
    marginTop: 16,
  },
});
