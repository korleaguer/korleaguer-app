// 웹을 불러오지 못했을 때(인터넷 끊김, 서버 꺼짐) 웹뷰 자리에 보이는 안내. 웹이 아니라 앱이 직접 그린다.
import { Pressable, StyleSheet, Text, View } from "react-native";

import { useColors } from "@/lib/theme";

export default function OfflineNotice({ onRetry }: { onRetry: () => void }) {
  const colors = useColors();
  return (
    <View style={[StyleSheet.absoluteFill, styles.wrap, { backgroundColor: colors.background }]}>
      <Text style={[styles.title, { color: colors.foreground }]}>화면을 불러오지 못했어요</Text>
      <Text style={[styles.body, { color: colors.muted }]}>인터넷 연결을 확인하고 다시 시도해 주세요.</Text>
      <Pressable
        accessibilityRole="button"
        onPress={onRetry}
        style={({ pressed }) => [styles.button, { backgroundColor: colors.accentFill, opacity: pressed ? 0.8 : 1 }]}
      >
        <Text style={styles.buttonText}>다시 시도</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: "center", justifyContent: "center", paddingHorizontal: 32, gap: 8 },
  title: { fontSize: 18, fontWeight: "700" },
  body: { fontSize: 15, textAlign: "center" },
  button: { marginTop: 16, borderRadius: 12, paddingHorizontal: 24, paddingVertical: 12 },
  buttonText: { color: "#ffffff", fontSize: 16, fontWeight: "700" },
});
