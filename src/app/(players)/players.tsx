import WebScreen from "@/components/WebScreen";

/** 선수 탭 첫 화면: 웹의 /players */
export default function PlayersTab() {
  return <WebScreen tab="players" path="/players" isRoot />;
}
