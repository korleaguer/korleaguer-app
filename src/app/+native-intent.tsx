// 기기가 앱에 넘기는 주소(korleaguer://…)를 화면 주소로 바꾸기 전에 거른다(expo-router native intent).
// 앱이 꺼져 있다 켜질 때도, 켜져 있을 때도 바깥에서 온 주소 전체("korleaguer://home-sub?path=/players/1")가 여기로 온다.
// 앱 안 화면 이동(router.push)은 여기를 지나지 않는다.
// - 로그인 창이 끝날 때 오는 korleaguer://auth?code=… 는 화면 주소가 아니다. 안드로이드는 이 주소를 앱 전체에도 넘겨서,
//   거르지 않으면 없는 화면(/auth)이 열린다. 코드는 그 창을 연 쪽(lib/login.ts signIn)이 받으므로 여기서는 버린다(null = 지금 화면 그대로).
// - 웹뷰에 열 경로(?path=)가 웹의 로그인 경로(/auth/…)면 홈을 연다. 남이 만든 로그인 완료 주소(/auth/complete?code=…)를
//   앱 안에서 열게 해 다른 계정으로 로그인시키는 길을 막는다(korleaguer-app#84). 웹도 이 요청을 거절한다(korleaguer-web#508).
//   앱 안 로그인 버튼(/auth/login/…)은 웹뷰 안 링크라 여기를 지나지 않아 그대로 된다.
import { linksToAuthPath } from "@/lib/deepLink";
import { AUTH_RETURN } from "@/lib/login";

export function redirectSystemPath({ path }: { path: string; initial: boolean }): string | null {
  try {
    if (path.startsWith(AUTH_RETURN) || /^\/?auth([/?#]|$)/.test(path)) return null;
    if (linksToAuthPath(path)) return "/";
    return path;
  } catch {
    // 여기서 오류가 나면 앱이 멈출 수 있다. 무엇을 열지 모를 때는 홈으로
    return "/";
  }
}
