// 탭 하나의 화면 쌓기(네이티브 스택). 맨 아래 탭 첫 화면 위에 하위 화면이 오른쪽에서 밀려 들어오고,
// 왼쪽 끝에서 밀거나 웹의 '뒤로'를 누르면 닫힌다(iOS UINavigationController, 안드로이드 Fragment).
import { Stack } from "expo-router";

import { TABS, type TabId } from "@/lib/tabs";
import { useColors } from "@/lib/theme";

export default function TabStack({ tab }: { tab: TabId }) {
  const colors = useColors();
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
