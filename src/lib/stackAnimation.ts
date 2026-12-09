// 화면 쌓기 움직임 고르기(TabStack, korleaguer-app#97).
// node로 바로 테스트하려고(test/stackAnimation.test.mjs) 다른 파일을 가져오지 않는다.

/** 앱이 쓰는 react-native-screens 쌓기 움직임 이름. undefined = 라이브러리 기본(아이폰 시스템 밀기) */
export type StackAnimationName = "ios_from_right" | "none" | undefined;

/**
 * 안드로이드는 오른쪽에서 밀려 들어오는 200ms(ios_from_right), 기기의 '애니메이션 삭제'가 켜져 있으면 움직이지 않음(none).
 * 아이폰은 시스템 밀기를 그대로 둔다(왼쪽 끝에서 밀어 닫는 손짓이 같은 움직임을 따라간다)
 */
export function stackAnimationFor(os: string, reduceMotion: boolean): StackAnimationName {
  if (os !== "android") return undefined;
  return reduceMotion ? "none" : "ios_from_right";
}
