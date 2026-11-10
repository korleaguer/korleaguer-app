// 앱의 뼈대: 아래 네이티브 탭 3개. 탭 안 화면은 웹(WebTab)이다.
import { NativeTabs } from "expo-router/native-tabs";
import { StatusBar } from "expo-status-bar";
import { Platform } from "react-native";

import { keepSplash } from "@/lib/splash";
import { useColors } from "@/lib/theme";

keepSplash();

export default function RootLayout() {
  const colors = useColors();
  return (
    <>
      <StatusBar style="auto" />
      <NativeTabs
        tintColor={colors.accent}
        // iOS는 기본 탭 막대(iOS 26부터 유리 효과)를 그대로 쓰고, 안드로이드만 웹 카드 색에 맞춘다.
        backgroundColor={Platform.OS === "android" ? colors.surface : undefined}
        indicatorColor={colors.accentSoft}
        iconColor={{ default: colors.muted, selected: colors.accent }}
        labelStyle={{ default: { color: colors.muted }, selected: { color: colors.accent } }}
      >
        <NativeTabs.Trigger name="index">
          <NativeTabs.Trigger.Label>홈</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf={{ default: "house", selected: "house.fill" }} md="home" />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="players">
          <NativeTabs.Trigger.Label>선수</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf={{ default: "person.2", selected: "person.2.fill" }} md="group" />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="my">
          <NativeTabs.Trigger.Label>내 선수</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf={{ default: "star", selected: "star.fill" }} md="star" />
        </NativeTabs.Trigger>
      </NativeTabs>
    </>
  );
}
