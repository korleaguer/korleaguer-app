// 기기가 앱에 넘기는 주소(korleaguer://…)를 화면 주소로 바꾸기 전에 거른다(expo-router native intent).
// 로그인 창이 끝날 때 오는 korleaguer://auth?code=… 는 화면 주소가 아니다. 안드로이드는 이 주소를 앱 전체에도 넘겨서,
// 거르지 않으면 없는 화면(/auth)이 열린다. 코드는 그 창을 연 쪽(lib/login.ts signIn)이 받으므로 여기서는 버린다(null = 지금 화면 그대로).
import { AUTH_RETURN } from "@/lib/login";

export function redirectSystemPath({ path }: { path: string; initial: boolean }): string | null {
  try {
    if (path.startsWith(AUTH_RETURN) || /^\/?auth([/?#]|$)/.test(path)) return null;
    return path;
  } catch {
    return path;
  }
}
