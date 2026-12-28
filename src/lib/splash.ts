// 시작 화면(아이폰은 로고와 'KOR Leaguer', 안드로이드는 로고만)은 첫 웹 화면의 글과 틀이 준비될 때까지 덮어 둔다. 하얀 빈 화면이 깜빡이지 않게.
import * as SplashScreen from "expo-splash-screen";

/** 웹이 아무리 늦어도 이 시간 뒤에는 시작 화면을 걷는다(그 뒤로는 회색 뼈대가 보인다) */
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
