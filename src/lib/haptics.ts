// 손끝 진동(햅틱). 토스처럼 누른 결과를 짧은 진동으로 알린다(앱인토스 Device.triggerHaptic의 tap·tick·success·error).
// 웹은 {type:"haptic", style}로 요청하고(site.ts WebMessage), 앱은 아래 탭을 누를 때 스스로 울린다.
// 기기 설정에서 진동(시스템 햅틱)을 끄면 iOS가 알아서 울리지 않는다.
import * as Haptics from "expo-haptics";

/** 진동 종류. 웹과의 약속이라 이름을 바꾸면 웹(korleaguer-web src/lib/app.ts)도 함께 바꾼다 */
export const HAPTIC_STYLES = ["tap", "select", "success", "error"] as const;
export type HapticStyle = (typeof HAPTIC_STYLES)[number];

export function isHapticStyle(value: unknown): value is HapticStyle {
  return typeof value === "string" && (HAPTIC_STYLES as readonly string[]).includes(value);
}

/**
 * - tap: 가벼운 톡(빼기, 잡기)
 * - select: 고르기 틱(탭 바꾸기, 칸 옮기기, 사진·막대 고르기)
 * - success / error: 성공·실패(내 선수 넣기 / 꽉 차서 못 넣음)
 */
export function haptic(style: HapticStyle): void {
  const done =
    style === "select"
      ? Haptics.selectionAsync()
      : style === "success"
        ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
        : style === "error"
          ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)
          : Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  // 진동이 없는 기기(시뮬레이터, 일부 안드로이드)에서 실패해도 조용히 넘어간다
  done.catch(() => {});
}
