import { useLocalSearchParams } from "expo-router";

import WebScreen from "@/components/WebScreen";

/**
 * 뉴스 탭 첫 화면: 웹의 /news. 다른 탭의 '전체 기사 보기'(/news?player=이정후)로 오면 path에 그 주소가 오고,
 * at은 누를 때마다 바뀌는 값이라 같은 주소를 다시 눌러도 그 주소로 다시 간다(WebScreen의 rootPath).
 */
export default function NewsTab() {
  const { path, at } = useLocalSearchParams<{ path?: string; at?: string }>();
  return <WebScreen tab="news" path="/news" isRoot rootPath={path} rootPathKey={at} />;
}
