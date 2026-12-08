import { useLocalSearchParams } from "expo-router";

import WebScreen from "@/components/WebScreen";

/** 이 탭에 쌓는 하위 화면(정보판의 '경기 기록 ›'로 여는 선수 화면 등). path = 웹 경로 */
export default function SubScreen() {
  const { path } = useLocalSearchParams<{ path?: string }>();
  return <WebScreen tab="videos" path={path ?? "/"} />;
}
