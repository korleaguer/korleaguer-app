import WebScreen from "@/components/WebScreen";

/** 영상 탭 첫 화면: 웹의 /videos. 선수 하이라이트를 세로로 한 장씩 넘겨 본다 */
export default function VideosTab() {
  return <WebScreen tab="videos" path="/videos" isRoot />;
}
