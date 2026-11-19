// 탭 하나의 화면 쌓기(네이티브 스택). 맨 아래 탭 첫 화면 위에 하위 화면이 오른쪽에서 밀려 들어오고,
// 왼쪽 끝에서 밀거나 웹의 '뒤로'를 누르면 닫힌다(iOS UINavigationController, 안드로이드 Fragment).
// 웹 안 창(경기 상세 등)이 떠 있는 동안은 그 화면을 밀어 닫지 않는다(WebScreen이 gestureEnabled를 끈다).
import { Stack, useNavigation } from "expo-router";
import { useEffect } from "react";

import { haptic } from "@/lib/haptics";
import { isModalLocked } from "@/lib/modalLock";
import { TABS, type TabId } from "@/lib/tabs";
import { useColors } from "@/lib/theme";

export default function TabStack({ tab }: { tab: TabId }) {
  const colors = useColors();
  const navigation = useNavigation();

  // 아래 탭을 누르면(다른 탭으로 가든, 지금 탭을 다시 누르든) 고르기 진동 한 번(토스처럼 손끝에 알린다).
  // 탭 누름은 이 스택을 품은 탭 화면에 온다. 탭마다 하나씩이라 한 번 누르면 한 번만 울린다.
  // 웹 안 창이 떠 있어 탭이 막혔으면(modalLock) 울리지 않는다. 아무 일도 안 일어나는데 손끝만 울리지 않게
  useEffect(
    () =>
      navigation.addListener("tabPress" as "focus", () => {
        if (!isModalLocked()) haptic("select");
      }),
    [navigation],
  );

  return (
    <Stack
      screenOptions={{
        // 머리글(뒤로 화살표·로고)은 웹이 그린다. 네이티브 머리글을 두면 둘이 겹친다.
        headerShown: false,
        // 웹이 뜨기 전·밀어 넣는 동안 비치는 바탕을 웹 바탕색으로
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      {/* 같은 하위 화면을 여러 장 쌓을 수 있게 화면마다 다른 id를 쓴다(WebScreen이 열 때 붙인다). 없으면 이미 있는 화면으로 돌아간다 */}
      <Stack.Screen name={TABS[tab].sub.slice(1)} getId={({ params }) => (params as { id?: string } | undefined)?.id} />
    </Stack>
  );
}
