// 한 탭에 쌓아 두는 화면 수 한도(korleaguer-app#96).
// 쌓인 화면 하나가 웹뷰 하나라 화면마다 메모리가 30~45MB쯤 든다(README). 한도가 없으면 선수 → 기사 → 선수 → …로 쌓을수록
// 아래에 깔린 화면의 웹뷰가 그대로 남아 메모리가 계속 는다. 아이폰은 모자라면 아래 화면의 웹을 내렸다가 다시 보일 때 새로 받지만,
// 안드로이드는 앱의 웹뷰들이 웹 화면 프로세스 하나를 함께 써서 그 프로세스가 죽으면 보고 있는 화면까지 모든 웹뷰가 한꺼번에 다시 받는다.
// 그래서 한도에 닿으면 새 화면을 쌓기 전에 가장 오래된 하위 화면을 뺀다. '뒤로'는 빠진 화면만 건너뛴다.
// node로 바로 테스트하려고(test/stackLimit.test.mjs) 다른 파일을 가져오지 않는다.

/** 한 탭에 쌓아 두는 화면 수(탭 첫 화면 포함). 위챗 미니 프로그램의 페이지 쌓기 한도(10층)와 같다 */
export const MAX_SCREENS_PER_TAB = 10;

/**
 * 새 화면을 하나 더 쌓기 전에 빼야 할 화면들(route key). 쌓은 뒤에도 max를 넘지 않게 가장 오래된 하위 화면부터 고른다.
 * routes는 아래부터 지금 보이는 화면까지의 쌓인 화면이다. 맨 아래 화면(보통 탭 첫 화면, 딥 링크로 열렸으면 첫 하위 화면),
 * 지금 보이는 맨 위 화면, 하위 화면이 아닌 것(subName이 아닌 탭 첫 화면)은 빼지 않는다. 뺄 것이 모자라면 뺄 수 있는 만큼만 고른다
 */
export function screensToDrop(
  routes: readonly { key: string; name: string }[],
  subName: string,
  max: number = MAX_SCREENS_PER_TAB,
): string[] {
  const excess = routes.length + 1 - max;
  if (excess <= 0) return [];
  return routes
    .slice(1, -1)
    .filter((route) => route.name === subName)
    .slice(0, excess)
    .map((route) => route.key);
}
