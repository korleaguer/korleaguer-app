import { useLocalSearchParams } from "expo-router";

import WebScreen from "@/components/WebScreen";

/** 이 탭에 쌓는 하위 화면(기사 한 건 등). path = 웹 경로 */
export default function SubScreen() {
  const { path } = useLocalSearchParams<{ path?: string }>();
  return <WebScreen tab="news" path={path ?? "/"} />;
}
