// 웹(web/src/app/globals.css)과 같은 색. 웹이 그려지기 전·탭 막대·상태 막대 자리를 웹과 이어지게 칠한다.
import { useColorScheme } from "react-native";

const light = {
  /** 페이지 바탕(웹 --background). 웹뷰가 뜨기 전 자리 */
  background: "#eef0f3",
  /** 흰 카드·머리글(웹 --surface). 상태 막대 뒤 */
  surface: "#ffffff",
  foreground: "#111827",
  muted: "#5b6270",
  /** 강조 파랑(웹 --accent). 바깥 링크 창의 버튼 색 */
  accent: "#2563eb",
  /** 진한 파랑 글자(웹 --accent-ink). 고른 탭 = 웹의 '현재 메뉴' 글자색 */
  accentInk: "#1d4ed8",
  /** 연파랑(웹 --accent-soft). 안드로이드 선택 탭 알약 */
  accentSoft: "#e8efff",
  /** 채운 버튼 바탕(웹 --accent). 흰 글자를 올린다. 밝게·어둡게 같은 색 */
  accentFill: "#2563eb",
};

const dark: typeof light = {
  background: "#0e1116",
  surface: "#191d24",
  foreground: "#e8eaee",
  muted: "#9aa3b0",
  accent: "#8db1ff", // 어두운 바탕 위 글자·아이콘용 파랑(웹 --accent-ink)
  accentInk: "#8db1ff",
  accentSoft: "#1d2a47",
  accentFill: "#2563eb",
};

export type Colors = typeof light;

/** 기기 설정(밝게·어둡게)에 맞는 색 */
export function useColors(): Colors {
  return useColorScheme() === "dark" ? dark : light;
}
