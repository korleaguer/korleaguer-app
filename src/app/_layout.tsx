// 앱의 뼈대: 아래 네이티브 탭 3개. 탭마다 화면 쌓기(TabStack)가 있고, 화면 하나하나는 웹(WebScreen)이다.
import { NativeTabs } from "expo-router/native-tabs";
import { StatusBar } from "expo-status-bar";
import * as SystemUI from "expo-system-ui";
import { useEffect } from "react";
import { Platform } from "react-native";

import { keepSplash } from "@/lib/splash";
import { useColors } from "@/lib/theme";

keepSplash();

export default function RootLayout() {
  const colors = useColors();
  // 앱 맨 뒤(창) 바탕도 웹 바탕색으로. 기본은 흰색이라, 화면을 밀거나 바꾸는 순간 틈으로 비칠 수 있다.
  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(colors.background).catch(() => {});
  }, [colors.background]);
  return (
    <>
      <StatusBar style="auto" />
      {/*
        고른 탭은 웹의 '현재 메뉴'와 같은 색: 연파랑 알약(안드로이드 표시줄, iOS는 유리 알약) + 진한 파랑.
        아이콘은 모두 채운 모양(iOS 탭 막대 관례)이라 고른 탭과 안 고른 탭의 굵기가 섞이지 않는다.
        안 고른 탭 색: iOS 26+ 유리 탭 막대는 시스템이 정하고(밝게 검정·어둡게 흰색), 그 밖에서는 iconColor.default(흐린 회색).
      */}
      <NativeTabs
        tintColor={colors.accentInk}
        // iOS는 기본 탭 막대(iOS 26부터 유리 효과)를 그대로 쓰고, 안드로이드만 웹 카드 색에 맞춘다.
        backgroundColor={Platform.OS === "android" ? colors.surface : undefined}
        indicatorColor={colors.accentSoft}
        iconColor={{ default: colors.muted, selected: colors.accentInk }}
        labelStyle={{ default: { color: colors.muted }, selected: { color: colors.accentInk, fontWeight: "600" } }}
      >
        <NativeTabs.Trigger name="(home)">
          <NativeTabs.Trigger.Label>홈</NativeTabs.Trigger.Label>
          {/* 홈 = 오늘의 경기·시즌 1위. 집 대신 야구공으로 이 앱다운 첫 탭 */}
          <NativeTabs.Trigger.Icon sf="baseball.fill" md="sports_baseball" />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="(players)">
          <NativeTabs.Trigger.Label>선수</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf="person.2.fill" md="group" />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="(my)">
          <NativeTabs.Trigger.Label>내 선수</NativeTabs.Trigger.Label>
          {/* 웹의 '내 선수' 별 버튼과 같은 모양 */}
          <NativeTabs.Trigger.Icon sf="star.fill" md="star" />
        </NativeTabs.Trigger>
      </NativeTabs>
    </>
  );
}
