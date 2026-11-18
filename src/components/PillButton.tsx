// 회색 알약 버튼. 웹 StateNotice의 버튼(korleaguer-web stateActionClass)과 같은 모양이다.
// 앱이 직접 그리는 안내(못 불러옴·오래 걸림)의 '다시 불러오기'에 쓴다. 두 안내의 버튼이 서로, 또 웹과 다르게 보이지 않게 한 곳에 둔다.
// 버튼은 파랗게 칠하지 않는다(웹 DESIGN.md The One Blue Rule, korleaguer-web#200).
import { Pressable, StyleSheet, Text, type StyleProp, type ViewStyle } from "react-native";

import { MAX_FONT_SCALE } from "@/lib/site";
import { useColors } from "@/lib/theme";

export default function PillButton({
  label,
  onPress,
  style,
}: {
  label: string;
  onPress: () => void;
  /** 바깥 여백 등 */
  style?: StyleProp<ViewStyle>;
}) {
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      // 웹 stateActionClass: surface-2 바탕, 누르면 line(hover:bg-line), .press처럼 살짝 작아진다
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: pressed ? colors.line : colors.surface2, transform: [{ scale: pressed ? 0.96 : 1 }] },
        style,
      ]}
    >
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.text, { color: colors.foreground }]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // 높이는 웹 StateNotice 버튼처럼 44px부터, 글자가 커지면 따라 늘어난다(고정 40px이면 큰 글씨에서 글자가 잘렸다)
  button: { minHeight: 44, borderRadius: 999, paddingHorizontal: 20, paddingVertical: 8, justifyContent: "center" },
  // 웹 text-button: 15px, 굵기 600, 줄 20px
  text: { fontSize: 15, lineHeight: 20, fontWeight: "600" },
});
