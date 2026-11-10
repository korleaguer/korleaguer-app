// 시작 화면(파란 K)은 첫 웹 화면이 다 뜰 때까지 덮어 둔다. 하얀 빈 화면이 깜빡이지 않게.
import * as SplashScreen from "expo-splash-screen";

/** 웹이 아무리 늦어도 이 시간 뒤에는 시작 화면을 걷는다(그 뒤로는 웹뷰의 로딩 표시가 보인다) */
const MAX_WAIT_MS = 4000;

let hidden = false;

export function keepSplash(): void {
  void SplashScreen.preventAutoHideAsync();
  setTimeout(hideSplash, MAX_WAIT_MS);
}

/** 여러 탭이 불러도 한 번만 걷는다 */
export function hideSplash(): void {
  if (hidden) return;
  hidden = true;
  SplashScreen.hide();
}
