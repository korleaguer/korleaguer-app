// 화면 낭독기(iOS VoiceOver, 안드로이드 TalkBack)와 '동작 줄이기' 도우미.
import { useEffect, useState, type RefObject } from "react";
import { AccessibilityInfo, type HostInstance } from "react-native";

/**
 * 막 나타난 요소로 초점을 옮기기 전에 기다리는 시간. 바로 옮기면 아직 화면에 붙기 전이라 무시되고,
 * 화면이 밀려 들어오는 중(약 0.35초)이면 끝난 뒤 시스템이 초점을 첫 요소로 다시 가져간다
 */
const FOCUS_DELAY_MS = 500;

/**
 * 조금 뒤에 낭독기 초점을 ref 요소로 옮긴다. 옮겨 간 요소를 바로 읽어 준다. 돌려주는 함수를 부르면 취소한다.
 * stillWanted가 있으면 옮기기 직전에 한 번 더 묻는다(그사이 다른 화면으로 갔으면 옮기지 않게).
 * setAccessibilityFocus는 RN 0.88에서 사용 중단이라 sendAccessibilityEvent의 "focus"를 쓴다.
 */
export function focusLater(ref: RefObject<HostInstance | null>, stillWanted?: () => boolean): () => void {
  const timer = setTimeout(() => {
    if (ref.current && (stillWanted?.() ?? true)) AccessibilityInfo.sendAccessibilityEvent(ref.current, "focus");
  }, FOCUS_DELAY_MS);
  return () => clearTimeout(timer);
}

/**
 * when이 true가 되면 한 번, 조금 뒤에 낭독기 초점을 ref 요소로 옮긴다.
 * 오류·안내처럼 저절로 나타나 화면을 못 보는 사람은 모르고 지나칠 수 있는 것에 쓴다(WCAG 4.1.3).
 * 다시 그려져도 when이 그대로면 다시 옮기지 않는다(초점이 되풀이해 튀지 않게).
 */
export function useAccessibilityFocus(ref: RefObject<HostInstance | null>, when = true): void {
  useEffect(() => (when ? focusLater(ref) : undefined), [ref, when]);
}

/** 마지막으로 안 '동작 줄이기' 값. 탭마다 훅을 새로 부를 때 기기에 다시 묻는 동안 이 값으로 시작한다 */
let lastReduceMotion = false;

/**
 * 기기의 '동작 줄이기'(아이폰)·'애니메이션 삭제'(안드로이드)가 켜져 있나. 앱이 켜져 있는 동안 바꿔도 따라간다.
 * 처음 값을 기기에 묻는 동안은 마지막으로 안 값이다(앱을 켠 뒤 처음 한 번은 false)
 */
export function useReduceMotion(): boolean {
  const [reduce, setReduce] = useState(lastReduceMotion);
  useEffect(() => {
    let alive = true;
    const remember = (value: boolean) => {
      lastReduceMotion = value;
      if (alive) setReduce(value);
    };
    void AccessibilityInfo.isReduceMotionEnabled().then(remember);
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", remember);
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);
  return reduce;
}
