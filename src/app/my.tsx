import WebTab from "@/components/WebTab";

/** 내 선수 탭: 웹의 /my (고른 선수는 웹이 이 기기 쿠키에 저장한다) */
export default function MyPlayersTab() {
  return <WebTab path="/my" />;
}
