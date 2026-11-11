import WebScreen from "@/components/WebScreen";

/** 내 선수 탭 첫 화면: 웹의 /my (고른 선수는 웹이 이 기기 쿠키에 저장한다) */
export default function MyPlayersTab() {
  return <WebScreen tab="my" path="/my" isRoot />;
}
