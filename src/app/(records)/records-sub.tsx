import { useLocalSearchParams } from "expo-router";

import WebScreen from "@/components/WebScreen";

/** 이 탭에 쌓는 하위 화면(선수 페이지 등). path = 웹 경로 */
export default function SubScreen() {
  const { path } = useLocalSearchParams<{ path?: string }>();
  return <WebScreen tab="records" path={path ?? "/"} />;
}
