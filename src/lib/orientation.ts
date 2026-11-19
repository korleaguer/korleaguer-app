// 앱은 세로 고정이고, 웹 속 영상이 전체 화면에 들어가 있는 동안만 가로를 허용한다(#57, WCAG 1.3.4).
// 화면마다 웹뷰가 따로라 전체 화면 신호도 웹뷰마다 오지만, 영상을 전체 화면으로 볼 수 있는 화면은 보이는 하나뿐이다.
import * as ScreenOrientation from "expo-screen-orientation";

const { OrientationLock } = ScreenOrientation;

function lock(orientationLock: ScreenOrientation.OrientationLock): void {
  ScreenOrientation.lockAsync(orientationLock).catch(() => {
    // 시스템이 방향 잠금을 거절해도(iOS 27 이상 크기 조절 창 등) 앱은 그대로 쓸 수 있다
  });
}

/** 영상이 전체 화면에 들어가면 가로를 허용(아이폰은 거꾸로만 뺀 모든 방향)하고, 나오면 세로로 되돌린다 */
export function setVideoFullscreen(active: boolean): void {
  lock(active ? OrientationLock.DEFAULT : OrientationLock.PORTRAIT_UP);
}
