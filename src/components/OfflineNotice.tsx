// 웹을 불러오지 못했을 때(인터넷 끊김, 서버 꺼짐) 웹뷰 자리에 보이는 안내. 웹이 아니라 앱이 직접 그린다.
// 모양은 웹의 오류 화면(korleaguer-web StateNotice)과 같게: 흰 카드에 큰 이모지 하나 + 제목 + 설명 + 파란 알약 버튼(토스처럼).
// 하위 화면이면 웹 머리글(뒤로 화살표)이 없으므로 '돌아가기'도 둔다.
import { Pressable, StyleSheet, Text, View } from "react-native";

import { useColors } from "@/lib/theme";

export default function OfflineNotice({ onRetry, onBack }: { onRetry: () => void; onBack?: () => void }) {
  const colors = useColors();
  return (
    <View style={[StyleSheet.absoluteFill, styles.wrap, { backgroundColor: colors.background }]}>
      <View style={[styles.card, { backgroundColor: colors.surface }]}>
        {/* 이모지는 그림이라 화면 낭독기는 건너뛴다 */}
        <Text style={styles.emoji} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          📡
        </Text>
        <Text accessibilityRole="header" style={[styles.title, { color: colors.foreground }]}>
          화면을 불러오지 못했어요
        </Text>
        <Text style={[styles.body, { color: colors.muted }]}>인터넷 연결을 확인하고 다시 불러와 주세요.</Text>
        <Pressable
          accessibilityRole="button"
          onPress={onRetry}
          // 웹 .press처럼 누르면 살짝 작아진다
          style={({ pressed }) => [
            styles.button,
            { backgroundColor: colors.accentFill, transform: [{ scale: pressed ? 0.96 : 1 }] },
          ]}
        >
          <Text style={styles.buttonText}>다시 불러오기</Text>
        </Pressable>
        {onBack && (
          <Pressable
            accessibilityRole="button"
            onPress={onBack}
            hitSlop={8}
            style={({ pressed }) => [styles.link, { opacity: pressed ? 0.6 : 1 }]}
          >
            <Text style={[styles.linkText, { color: colors.accent }]}>돌아가기</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { justifyContent: "center", paddingHorizontal: 16 },
  // 웹 .card(둥근 16, 흰 바탕)·StateNotice(px-5 py-10, 가운데 정렬)와 같은 치수
  card: { alignItems: "center", borderRadius: 16, paddingHorizontal: 20, paddingVertical: 40 },
  emoji: { fontSize: 40, lineHeight: 48 },
  title: { marginTop: 16, fontSize: 16, fontWeight: "700", textAlign: "center" },
  body: { marginTop: 6, fontSize: 14, textAlign: "center" },
  button: { marginTop: 20, height: 40, borderRadius: 999, paddingHorizontal: 20, justifyContent: "center" },
  buttonText: { color: "#ffffff", fontSize: 15, fontWeight: "700" },
  link: { marginTop: 8, paddingHorizontal: 16, paddingVertical: 10 },
  linkText: { fontSize: 15, fontWeight: "600" },
});
