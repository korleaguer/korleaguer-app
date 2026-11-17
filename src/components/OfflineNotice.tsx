// 웹을 불러오지 못했을 때(인터넷 끊김, 서버 꺼짐) 웹뷰 자리에 보이는 안내. 웹이 아니라 앱이 직접 그린다.
// 모양·글자·색은 웹의 오류 화면(korleaguer-web StateNotice)과 같게: 흰 카드에 큰 이모지 하나 + 제목 + 설명 + 회색 알약 버튼(토스처럼).
// 버튼은 파랗게 칠하지 않는다(웹 DESIGN.md The One Blue Rule, korleaguer-web#200). 같은 안내가 앱과 웹에서 다르게 보이지 않게.
// 하위 화면이면 웹 머리글(뒤로 화살표)이 없으므로 '뒤로'도 둔다. 이름은 뼈대 머리글의 '뒤로'(LoadingSkeleton)와 같다.
import { useRef } from "react";
import { Pressable, StyleSheet, Text, View, type HostInstance } from "react-native";

import { useAccessibilityFocus } from "@/lib/a11y";
import type { OfflineReason } from "@/lib/site";
import { useColors } from "@/lib/theme";

/**
 * 까닭별 설명. 인터넷이 확실히 끊긴 때만 연결을 확인하라고 하고, 그 밖(서버 꺼짐 등)은 웹 api 오류 안내
 * (korleaguer-web ApiErrorNotice)와 같은 말을 쓴다
 */
const DETAIL: Record<OfflineReason, string> = {
  offline: "인터넷 연결을 확인하고 다시 불러와 주세요.",
  server: "잠시 뒤 다시 불러와 주세요.",
};

/**
 * 기기 글자 크기를 따르되 웹과 같이 2배까지만(웹 appFontScale 상한, #46). 그보다 크면(아이폰 최대 약 3배)
 * 버튼 글자가 버튼 밖으로 잘렸다
 */
const MAX_SCALE = 2;

export default function OfflineNotice({
  reason,
  onRetry,
  onBack,
}: {
  /** 못 불러온 까닭(site.ts offlineReason) */
  reason: OfflineReason;
  onRetry: () => void;
  onBack?: () => void;
}) {
  const colors = useColors();
  // 안내가 뜨면 화면 낭독기 초점을 제목으로 옮겨 바로 읽게 한다(웹 StateNotice의 role="alert"와 같은 일).
  // 그러지 않으면 뼈대가 걷히며 초점이 사라져, 화면을 못 보는 사람은 못 불러온 줄 모른다.
  // 다시 불러오기가 또 실패하면 안내가 새로 그려지므로 실패할 때마다 한 번씩 읽는다
  const titleRef = useRef<HostInstance>(null);
  useAccessibilityFocus(titleRef);
  return (
    <View style={[StyleSheet.absoluteFill, styles.wrap, { backgroundColor: colors.background }]}>
      <View style={[styles.card, { backgroundColor: colors.surface }]}>
        {/* 이모지는 그림이라 화면 낭독기는 건너뛴다 */}
        <Text
          style={styles.emoji}
          maxFontSizeMultiplier={MAX_SCALE}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          📡
        </Text>
        <Text
          ref={titleRef}
          accessibilityRole="header"
          maxFontSizeMultiplier={MAX_SCALE}
          style={[styles.title, { color: colors.foreground }]}
        >
          화면을 불러오지 못했어요
        </Text>
        <Text maxFontSizeMultiplier={MAX_SCALE} style={[styles.body, { color: colors.muted }]}>
          {DETAIL[reason]}
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={onRetry}
          // 웹 stateActionClass: surface-2 바탕, 누르면 line(hover:bg-line), .press처럼 살짝 작아진다
          style={({ pressed }) => [
            styles.button,
            { backgroundColor: pressed ? colors.line : colors.surface2, transform: [{ scale: pressed ? 0.96 : 1 }] },
          ]}
        >
          <Text maxFontSizeMultiplier={MAX_SCALE} style={[styles.buttonText, { color: colors.foreground }]}>
            다시 불러오기
          </Text>
        </Pressable>
        {onBack && (
          <Pressable
            accessibilityRole="button"
            onPress={onBack}
            hitSlop={8}
            style={({ pressed }) => [styles.link, { opacity: pressed ? 0.6 : 1 }]}
          >
            {/* 웹의 파란 글자(링크)는 진한 파랑(--accent-ink)이다 */}
            <Text maxFontSizeMultiplier={MAX_SCALE} style={[styles.linkText, { color: colors.accentInk }]}>
              뒤로
            </Text>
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
  // 웹 text-heading: 17px, 굵기 800, 줄 1.3, 자간 -0.02em
  title: { marginTop: 16, fontSize: 17, lineHeight: 22, fontWeight: "800", letterSpacing: -0.34, textAlign: "center" },
  // 웹 text-body: 15px, 줄 1.5
  body: { marginTop: 6, fontSize: 15, lineHeight: 22.5, textAlign: "center" },
  // 높이는 웹 StateNotice 버튼처럼 44px부터, 글자가 커지면 따라 늘어난다(고정 40px이면 큰 글씨에서 글자가 잘렸다)
  button: { marginTop: 20, minHeight: 44, borderRadius: 999, paddingHorizontal: 20, paddingVertical: 8, justifyContent: "center" },
  // 웹 text-button: 15px, 굵기 600, 줄 20px
  buttonText: { fontSize: 15, lineHeight: 20, fontWeight: "600" },
  link: { marginTop: 8, paddingHorizontal: 16, paddingVertical: 10 },
  linkText: { fontSize: 15, fontWeight: "600" },
});
