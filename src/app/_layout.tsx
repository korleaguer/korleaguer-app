// 앱의 뼈대: 아래 네이티브 탭 4개(홈·선수·뉴스·영상). 탭마다 화면 쌓기(TabStack)가 있고, 화면 하나하나는 웹(WebScreen)이다.
import { DarkTheme, DefaultTheme, ThemeProvider } from "expo-router";
import { NativeTabs } from "expo-router/native-tabs";
import { StatusBar } from "expo-status-bar";
import * as SystemUI from "expo-system-ui";
import { useEffect, useMemo, type ComponentProps } from "react";
import { Platform, useColorScheme } from "react-native";

import { useModalLocked } from "@/lib/modalLock";
import { keepSplash } from "@/lib/splash";
import { useColors } from "@/lib/theme";
import { applySavedTheme } from "@/lib/themeChoice";

keepSplash();
applySavedTheme();

// 탭 아이콘: 안 고른 탭은 선, 고른 탭은 꽉 찬 모양(MingCute, assets/tab-icons/README.md).
// iOS·안드로이드가 같은 그림을 쓰고, 색은 탭 막대가 칠한다(그림은 모양만).
const TAB_ICONS = {
  home: { default: require("../../assets/tab-icons/home_4_line.png"), selected: require("../../assets/tab-icons/home_4_fill.png") },
  players: { default: require("../../assets/tab-icons/group_line.png"), selected: require("../../assets/tab-icons/group_fill.png") },
  news: { default: require("../../assets/tab-icons/news_line.png"), selected: require("../../assets/tab-icons/news_fill.png") },
  videos: {
    default: require("../../assets/tab-icons/play_circle_line.png"),
    selected: require("../../assets/tab-icons/play_circle_fill.png"),
  },
};

/**
 * 탭 화면을 언제나 누를 수 있게 둔다(korleaguer-app#94).
 * Expo Router 네이티브 탭은 고르지 않은 탭 화면에 pointerEvents "none"을 주는데, 어느 탭이 골라졌는지를 useDeferredValue로
 * 늦춰 읽는다(NativeTabsView.shared useSelectedScreenKey). 그래서 탭 막대를 누르면 기기는 새 탭을 바로 보여 주지만, JS가 한 번 더
 * 그릴 때까지 새 탭 화면은 "none"으로 남는다. 아이폰에서 "none"은 그 화면의 userInteractionEnabled를 꺼서 웹뷰가 누름·스크롤을
 * 받지 못했다. 이 값(nativeProps)은 라이브러리가 넣는 pointerEvents 뒤에 펼쳐져 그것을 덮는다(test/nativeTabs.test.mjs가 지킨다).
 * 고르지 않은 탭 화면은 기기가 화면에서 떼어 두므로(iOS UITabBarController, 안드로이드 Fragment detach) 이 값과 상관없이 눌리지 않는다.
 * 안드로이드 탭 화면(TabsScreen)은 RN 뷰가 아니라 pointerEvents를 쓰지 않으므로 아무 일도 없다
 */
// unstable_nativeProps의 형(TabsScreenProps)에는 pointerEvents가 없지만 라이브러리는 받은 값을 탭 화면에 그대로 펼친다.
// 그래서 형 검사로는 지킬 수 없고 test/nativeTabs.test.mjs가 펼치는 순서를 지킨다
const ALWAYS_TOUCHABLE = { pointerEvents: "box-none" } as ComponentProps<typeof NativeTabs.Trigger>["unstable_nativeProps"];

export default function RootLayout() {
  const colors = useColors();
  const dark = useColorScheme() === "dark";
  // 화면 뒤 바탕을 모두 웹 바탕색으로 칠한다. 세게 밀어 돌아가면 아래 화면이 살짝 지나쳤다가 돌아오는데,
  // 그 틈으로 뒤 바탕이 보인다. 그대로 두면 네이티브 탭이 칠하는 기본 테마 바탕(밝은 회색 rgb 242)이 어두운 모드에서도 보였다.
  const navigationTheme = useMemo(() => {
    const base = dark ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: { ...base.colors, background: colors.background, card: colors.surface, text: colors.foreground, primary: colors.accent },
    };
  }, [dark, colors]);
  // 앱 맨 뒤(창) 바탕도 같은 색으로
  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(colors.background).catch(() => {});
  }, [colors.background]);
  // 보이는 화면에 웹 안 창(경기 상세·거론 구단)이 떠 있는 동안 아래 탭을 누를 수 없게 한다(모양은 그대로, modalLock).
  // disabled는 다른 탭 고르기를 막는다(react-native-screens preventNativeSelection: 탭 그림은 바꾸지 않는다). 지금 탭 다시 누르기는
  // 막지 못해서 그때 하는 일(쌓인 화면을 첫 화면까지 닫기·맨 위로)을 끈다. 누름 알림(tabPress)은 그대로 오므로
  // 진동(TabStack)과 웹에 알리기(WebScreen)는 받는 쪽이 거른다
  const locked = useModalLocked();
  const lock = { disabled: locked, disablePopToTop: locked, disableScrollToTop: locked };
  return (
    <ThemeProvider value={navigationTheme}>
      <StatusBar style="auto" />
      {/*
        고른 탭은 웹의 '현재 메뉴'와 같은 색: 연파랑 알약(안드로이드 표시줄, iOS는 유리 알약) + 진한 파랑.
        아이콘은 안 고르면 선, 고르면 채운 모양 한 가지 방식만 쓴다(인스타그램·스레드처럼). 모두 채우면 유리 탭 막대에서 검정 덩어리처럼 무거웠다.
        안 고른 탭 색: iOS 26+ 유리 탭 막대는 시스템이 정하고(밝게 검정·어둡게 흰색), 그 밖에서는 iconColor.default(흐린 회색).
      */}
      <NativeTabs
        tintColor={colors.accentInk}
        // iOS는 기본 탭 막대(iOS 26부터 유리 효과)를 그대로 쓰고, 안드로이드만 웹 카드 색에 맞춘다.
        backgroundColor={Platform.OS === "android" ? colors.surface : undefined}
        indicatorColor={colors.accentSoft}
        iconColor={{ default: colors.muted, selected: colors.accentInk }}
        labelStyle={{ default: { color: colors.muted }, selected: { color: colors.accentInk, fontWeight: "600" } }}
        // 안드로이드 탭 막대(Material 3)는 칸이 넷 이상이면 기본값으로 고른 칸 이름만 보인다. 아이폰처럼 네 칸 모두 이름을 둔다(#104).
        // 안드로이드에서만 쓰는 값이라 아이폰은 그대로다
        labelVisibilityMode="labeled"
      >
        <NativeTabs.Trigger name="(home)" {...lock} unstable_nativeProps={ALWAYS_TOUCHABLE}>
          <NativeTabs.Trigger.Label>홈</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon src={TAB_ICONS.home} renderingMode="template" />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="(players)" {...lock} unstable_nativeProps={ALWAYS_TOUCHABLE}>
          <NativeTabs.Trigger.Label>선수</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon src={TAB_ICONS.players} renderingMode="template" />
        </NativeTabs.Trigger>
        {/* 세 번째 칸은 '소식' 자리로 비워 두었던 곳(11-12 결정). 기사를 선수별로 걸러 보는 웹 /news */}
        <NativeTabs.Trigger name="(news)" {...lock} unstable_nativeProps={ALWAYS_TOUCHABLE}>
          <NativeTabs.Trigger.Label>뉴스</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon src={TAB_ICONS.news} renderingMode="template" />
        </NativeTabs.Trigger>
        {/* 네 번째 칸: 선수 하이라이트를 세로로 넘겨 보는 웹 /videos(사용자 2026-12-08 '메뉴 4칸' 결정) */}
        <NativeTabs.Trigger name="(videos)" {...lock} unstable_nativeProps={ALWAYS_TOUCHABLE}>
          <NativeTabs.Trigger.Label>영상</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon src={TAB_ICONS.videos} renderingMode="template" />
        </NativeTabs.Trigger>
      </NativeTabs>
    </ThemeProvider>
  );
}
